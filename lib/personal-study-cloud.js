import { initializeApp } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js";
import {
  connectAuthEmulator, getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut,
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-auth.js";
import {
  Bytes, collection, connectFirestoreEmulator, deleteDoc, doc, getDocsFromServer, getFirestore,
  limit, onSnapshot, orderBy, query, runTransaction, serverTimestamp, startAfter,
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js";
import { personalStudyCloud, personalStudyEmulators } from "./personal-study-config.js";

const app = initializeApp(personalStudyCloud, "personal-study");
const auth = getAuth(app);
const db = getFirestore(app);
if (personalStudyEmulators && ["localhost", "127.0.0.1"].includes(location.hostname)) {
  const { authUrl, firestorePort } = personalStudyEmulators;
  connectAuthEmulator(auth, authUrl, { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", firestorePort);
}

const encoder = new TextEncoder();
const pageSize = 12;

async function sha256(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const scopeHash = (scope) => sha256(encoder.encode(scope));
export const watchAccount = (callback) => onAuthStateChanged(auth, callback);
export const connectAccount = () => signInWithPopup(auth, new GoogleAuthProvider());
export const disconnectAccount = () => signOut(auth);

function items(owner, scope) {
  return collection(db, "krvPersonalStudyOwners", owner, "scopes", scope, "personalItems");
}

export function watchStudy(owner, scope, receive, fail) {
  const latest = query(items(owner, scope), orderBy("createdAt", "desc"), limit(pageSize));
  return onSnapshot(latest, { includeMetadataChanges: true }, (snapshot) => {
    receive(studyPage(snapshot), snapshot.metadata.fromCache);
  }, fail);
}

export async function readOlderStudy(owner, scope, cursor) {
  const older = query(items(owner, scope), orderBy("createdAt", "desc"), startAfter(cursor), limit(pageSize));
  return studyPage(await getDocsFromServer(older));
}

function studyPage(snapshot) {
  return {
    entries: snapshot.docs.filter((entry) => !entry.metadata.hasPendingWrites).map((entry) => {
      const { kind, value } = entry.data();
      return {
        id: entry.id,
        kind,
        value: kind === "image" ? new Blob([value.toUint8Array()], { type: "image/jpeg" }) : value,
      };
    }),
    cursor: snapshot.size === pageSize ? snapshot.docs.at(-1) : null,
  };
}

export async function saveAccountStudy(owner, scope, { kind, value }) {
  const bytes = kind === "image" ? new Uint8Array(await value.arrayBuffer()) : encoder.encode(value);
  const id = `${kind}-${await sha256(bytes)}`;
  const target = doc(items(owner, scope), id);
  await runTransaction(db, async (transaction) => {
    const existing = await transaction.get(target);
    if (!existing.exists()) {
      transaction.set(target, {
        kind,
        value: kind === "image" ? Bytes.fromUint8Array(bytes) : value,
        createdAt: serverTimestamp(),
      });
    }
  });
}

export const removeAccountStudy = (owner, scope, id) => deleteDoc(doc(items(owner, scope), id));
