import os
from collections import deque
from threading import BoundedSemaphore, Lock
from time import monotonic

import firebase_admin
from firebase_admin import auth, exceptions
from flask import Flask, jsonify, request
from playwright.sync_api import Error as BrowserError

from reader import read_answers, valid_share_url


app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 512
allowed_origin = os.environ["PAGES_ORIGIN"]
firebase_app = firebase_admin.initialize_app(options={
    "projectId": os.environ["STUDY_FIREBASE_PROJECT"],
    "httpTimeout": 5,
})
reader_slot = BoundedSemaphore()
rate_lock = Lock()
recent_requests = {}


@app.after_request
def response_headers(response):
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.vary.add("Origin")
    if request.headers.get("Origin") == allowed_origin:
        response.headers["Access-Control-Allow-Origin"] = allowed_origin
    return response


def within_rate_limit(uid):
    now = monotonic()
    with rate_lock:
        for account, times in list(recent_requests.items()):
            while times and now - times[0] >= 60:
                times.popleft()
            if not times:
                del recent_requests[account]
        times = recent_requests.setdefault(uid, deque())
        if len(times) >= 6:
            return False
        times.append(now)
        return True


# Cloud Run reserves /healthz at its public ingress.
@app.get("/api/health")
def health():
    return jsonify(status="ok")


@app.route("/api/gemini-share", methods=["POST", "OPTIONS"])
def import_gemini_answer():
    if request.headers.get("Origin") != allowed_origin:
        return jsonify(error="origin"), 403
    if request.method == "OPTIONS":
        return "", 204, {
            "Access-Control-Allow-Methods": "POST",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
            "Access-Control-Max-Age": "300",
        }
    authorization = request.headers.get("Authorization", "")
    if not authorization.startswith("Bearer "):
        return jsonify(error="auth"), 401
    token = authorization.removeprefix("Bearer ")
    if not token or len(token) > 8192 or token.count(".") != 2:
        return jsonify(error="auth"), 401
    try:
        identity = auth.verify_id_token(token, app=firebase_app)
    except auth.CertificateFetchError:
        return jsonify(error="auth_unavailable"), 503
    except (ValueError, exceptions.FirebaseError):
        return jsonify(error="auth"), 401
    uid = identity.get("uid")
    if not uid or identity.get("firebase", {}).get("sign_in_provider") != "google.com":
        return jsonify(error="auth"), 401
    payload = request.get_json(silent=True)
    url = payload.get("url") if isinstance(payload, dict) else None
    if not valid_share_url(url):
        return jsonify(error="share"), 400
    if not reader_slot.acquire(blocking=False):
        return jsonify(error="busy"), 429, {"Retry-After": "5"}
    try:
        if not within_rate_limit(uid):
            return jsonify(error="rate"), 429, {"Retry-After": "60"}
        return jsonify(answers=read_answers(url))
    except (BrowserError, ValueError) as error:
        app.logger.warning("Gemini share import failed: %s", type(error).__name__)
        return jsonify(error="gemini"), 502
    finally:
        reader_slot.release()
