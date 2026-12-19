import { prepareStudyImage } from "./personal-study-image.js";
import { readStudy, removeStudy, saveStudy, studyScope } from "./personal-study-storage.js";
import { personalStudyCloud } from "./personal-study-config.js";
import { clearStudyShare, hasStudyShare, readStudyShare } from "./study-share.js";
import { geminiShareEndpoint } from "./gemini-share-config.js";

export const personalStudyMarkup = `
  <section class="personal-study" aria-labelledby="personal-study-title">
    <h3 id="personal-study-title">내 AI 자료</h3>
    <p class="personal-study-hint" id="study-storage-hint">이 브라우저에 저장됩니다.</p>
    ${personalStudyCloud ? `
      <div class="study-account-actions" aria-label="계정 동기화">
        <button type="button" class="secondary" id="study-sign-in" hidden>Google 계정 연결</button>
        <button type="button" class="secondary" id="study-copy-device" hidden>이 위치의 기기 자료 동기화</button>
        <button type="button" class="secondary" id="study-sign-out" hidden>계정 연결 해제</button>
      </div>
      <p class="personal-study-hint" id="study-sync-status" role="status"></p>
    ` : ""}
    <section class="study-shared" id="study-shared" aria-labelledby="study-shared-title" hidden>
      <h3 id="study-shared-title">공유한 그림</h3>
      <img id="study-shared-preview" alt="공유한 그림 미리보기" hidden>
      <p id="study-shared-answer" tabindex="0" hidden></p>
      <p class="personal-study-hint" id="study-shared-status" role="status" hidden></p>
      <label id="study-gemini-choice" hidden>저장할 답변
        <select id="study-gemini-answers"></select>
      </label>
      <button class="primary" type="button" id="study-shared-save">이 위치에 저장</button>
      <button class="secondary" type="button" id="study-shared-move">다른 위치 선택</button>
      <button class="secondary" type="button" id="study-shared-cancel">공유 취소</button>
    </section>
    <details class="study-ai-helper">
      <summary>내 AI에서 만들기</summary>
      <div class="study-ai-actions">
        <button type="button" class="secondary" data-copy-prompt="image">그림 요청문 복사</button>
        <button type="button" class="secondary" data-copy-prompt="answer">답변 요청문 복사</button>
        <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT 열기</a>
        <a href="https://gemini.google.com/" target="_blank" rel="noopener noreferrer">Gemini 열기</a>
      </div>
      <p class="personal-study-hint">성경주석을 설치하면 AI 앱에서 그림이나 선택한 답변 글을 공유해 가져올 수 있습니다.</p>
      <textarea id="study-prompt-fallback" aria-label="복사할 요청문" rows="3" readonly hidden></textarea>
    </details>
    <div class="study-editor">
      <button class="secondary" type="button" id="study-pick-image">그림 가져오기</button>
      <button class="secondary" type="button" id="study-pick-answer" aria-controls="study-answer-form" aria-expanded="false">답변 붙여넣기</button>
      <input type="file" id="study-image-file" aria-label="그림 파일" accept="image/jpeg,image/png,image/webp" hidden>
    </div>
    <form id="study-answer-form" hidden>
      <label for="study-answer">내 AI 답변</label>
      <textarea id="study-answer" rows="4" maxlength="16000" placeholder="복사한 답변을 여기에 붙여넣으세요." required></textarea>
      <button class="primary" type="submit">답변 저장</button>
    </form>
    <p class="personal-study-hint" role="status" id="study-message"></p>
    <div id="study-saved" aria-label="저장한 자료"></div>
    ${personalStudyCloud ? '<button type="button" class="secondary" id="study-older" hidden>이전 자료 더 보기</button>' : ""}
  </section>`;

export function mountPersonalStudy(dialog) {
  const pickImage = dialog.querySelector("#study-pick-image");
  const pickAnswer = dialog.querySelector("#study-pick-answer");
  const file = dialog.querySelector("#study-image-file");
  const form = dialog.querySelector("#study-answer-form");
  const answer = dialog.querySelector("#study-answer");
  const message = dialog.querySelector("#study-message");
  const saved = dialog.querySelector("#study-saved");
  const helper = dialog.querySelector(".study-ai-helper");
  const fallback = dialog.querySelector("#study-prompt-fallback");
  const hint = dialog.querySelector("#study-storage-hint");
  const syncStatus = dialog.querySelector("#study-sync-status");
  const signIn = dialog.querySelector("#study-sign-in");
  const signOut = dialog.querySelector("#study-sign-out");
  const copyDevice = dialog.querySelector("#study-copy-device");
  const older = dialog.querySelector("#study-older");
  const sharedSection = dialog.querySelector("#study-shared");
  const sharedTitle = dialog.querySelector("#study-shared-title");
  const sharedPreview = dialog.querySelector("#study-shared-preview");
  const sharedAnswer = dialog.querySelector("#study-shared-answer");
  const sharedStatus = dialog.querySelector("#study-shared-status");
  const geminiChoice = dialog.querySelector("#study-gemini-choice");
  const geminiAnswers = dialog.querySelector("#study-gemini-answers");
  const sharedSave = dialog.querySelector("#study-shared-save");
  const sharedMove = dialog.querySelector("#study-shared-move");
  const sharedCancel = dialog.querySelector("#study-shared-cancel");
  const submitAnswer = form.querySelector("button");
  let active;
  let refreshing = 0;
  let cloud, account, connecting, unwatchAccount, unwatchStudy;
  let disposed = false;
  let shared, saving = false, accountResolved = !personalStudyCloud;

  function updateSaveButtons() {
    pickImage.disabled = submitAnswer.disabled = sharedMove.disabled = sharedCancel.disabled = saving;
    sharedSave.disabled = saving || !accountResolved || (shared?.kind === "gemini" && !shared.answer);
  }

  function clearPreview() {
    shared = undefined;
    if (sharedPreview.hasAttribute("src")) URL.revokeObjectURL(sharedPreview.src);
    sharedPreview.removeAttribute("src");
    sharedPreview.hidden = sharedAnswer.hidden = true;
    sharedAnswer.textContent = "";
    sharedStatus.hidden = geminiChoice.hidden = true;
    sharedStatus.textContent = "";
    geminiAnswers.replaceChildren();
    sharedSection.hidden = true;
  }

  async function showGeminiAnswer(current, incoming) {
    const requester = account;
    const request = Symbol();
    incoming.request = request;
    incoming.answer = undefined;
    sharedAnswer.hidden = geminiChoice.hidden = true;
    sharedAnswer.textContent = "";
    geminiAnswers.replaceChildren();
    updateSaveButtons();
    sharedTitle.textContent = "공유한 Gemini 답변";
    sharedStatus.hidden = false;
    if (!geminiShareEndpoint) {
      sharedStatus.textContent = "이 성경주석 주소에는 Gemini 링크 가져오기가 연결되어 있지 않습니다.";
      return;
    }
    if (personalStudyCloud && !accountResolved) {
      sharedStatus.textContent = "Google 계정 연결을 확인하는 중입니다.";
      return;
    }
    if (personalStudyCloud && !requester) {
      sharedStatus.textContent = "Google 계정을 연결하면 Gemini 답변을 가져올 수 있습니다.";
      return;
    }
    const isCurrent = () => active === current && shared === incoming && incoming.request === request;
    sharedStatus.textContent = "공개 링크에서 답변을 읽는 중입니다.";
    try {
      const headers = { "Content-Type": "application/json" };
      if (requester) headers.Authorization = `Bearer ${await requester.getIdToken()}`;
      if (!isCurrent()) return;
      const response = await fetch(geminiShareEndpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({ url: incoming.value }),
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.timeout(38000),
      });
      if (!response.ok) throw new Error("Gemini 답변 조회 실패");
      const { answers } = await response.json();
      if (!Array.isArray(answers) || !answers.length || answers.length > 20 ||
          answers.some((value) => typeof value !== "string" || !value.trim() || value.length > 16000)) {
        throw new Error("Gemini 답변 형식 오류");
      }
      if (!isCurrent()) return;
      sharedStatus.hidden = true;
      if (answers.length === 1) selectAnswer(answers[0]);
      else {
        geminiAnswers.replaceChildren(new Option("답변을 선택해 주세요", ""));
        for (const [index, value] of answers.entries()) {
          const label = value.trim().replace(/\s+/g, " ");
          geminiAnswers.add(new Option(label.length > 56 ? label.slice(0, 56) + "…" : label, String(index)));
        }
        geminiAnswers.onchange = () => selectAnswer(
          geminiAnswers.value === "" ? "" : answers[Number(geminiAnswers.value)],
        );
        geminiChoice.hidden = false;
      }
    } catch {
      if (isCurrent()) {
        sharedStatus.textContent = "Gemini 답변을 열지 못했습니다. 공개 링크가 열리는지 확인해 주세요.";
      }
    }

    function selectAnswer(value) {
      incoming.answer = value;
      sharedAnswer.textContent = value;
      sharedAnswer.hidden = !value;
      updateSaveButtons();
    }
  }

  async function showPreview(current) {
    try {
      const incoming = await readStudyShare();
      if (active !== current || !incoming) return;
      shared = incoming;
      if (incoming.kind === "gemini") {
        updateSaveButtons();
        sharedSection.hidden = false;
        return showGeminiAnswer(current, incoming);
      }
      const isImage = incoming.kind === "image";
      sharedTitle.textContent = isImage ? "공유한 그림" : "공유한 답변";
      if (isImage) {
        sharedPreview.src = URL.createObjectURL(incoming.value);
        sharedPreview.hidden = false;
      } else {
        sharedAnswer.textContent = incoming.value;
        sharedAnswer.hidden = false;
      }
      updateSaveButtons();
      sharedSection.hidden = false;
    } catch {
      if (active === current) message.textContent = "공유한 자료를 열 수 없습니다. 다시 공유해 주세요.";
    }
  }

  function clearSaved() {
    for (const img of saved.querySelectorAll("img")) URL.revokeObjectURL(img.src);
    saved.replaceChildren();
  }

  function renderSaved(current, items, removeItem) {
    clearSaved();
    for (const item of items) {
      const card = document.createElement("article");
      card.className = "study-saved-card";
      const content = document.createElement(item.kind === "image" ? "img" : "p");
      if (item.kind === "image") {
        content.alt = `${current.reference}${current.word ? " " + current.word : ""}에 저장한 그림`;
        content.src = URL.createObjectURL(item.value);
      } else {
        content.textContent = item.value;
      }
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "secondary";
      remove.textContent = item.kind === "image" ? "그림 삭제" : "답변 삭제";
      remove.onclick = async () => {
        if (active !== current || !window.confirm("이 자료를 삭제할까요?")) return;
        remove.disabled = true;
        try {
          await removeItem(item.id);
          if (active === current) {
            if (!account) await refresh(current);
            message.textContent = "자료를 삭제했습니다.";
          }
        } catch {
          if (active === current) message.textContent = "자료를 삭제하지 못했습니다.";
          remove.disabled = false;
        }
      };
      card.append(content, remove);
      saved.append(card);
    }
  }

  async function refresh(current) {
    const request = ++refreshing;
    const owner = account?.uid;
    const currentRequest = () => active === current && refreshing === request;
    unwatchStudy?.();
    unwatchStudy = undefined;
    clearSaved();
    if (copyDevice) {
      copyDevice.hidden = true;
      older.hidden = true;
      older.onclick = null;
    }
    try {
      if (!owner) {
        const local = await readStudy(current.scope);
        if (currentRequest()) renderSaved(current, local, removeStudy);
        return;
      }
      syncStatus.textContent = "계정의 자료를 불러오는 중입니다.";
      readStudy(current.scope).then((local) => {
        if (currentRequest()) copyDevice.hidden = local.length === 0;
      }).catch(() => {});
      const key = await cloud.scopeHash(current.scope);
      if (!currentRequest()) return;
      let entries = [];
      let cursor;
      function draw(cached = false) {
        renderSaved(current, entries, async (id) => {
          await cloud.removeAccountStudy(owner, key, id);
          if (currentRequest() && !unwatchStudy) {
            entries = entries.filter((entry) => entry.id !== id);
            draw();
          }
        });
        older.hidden = !cursor;
        syncStatus.textContent = cached
          ? "서버와 다시 연결하는 중입니다."
          : entries.length ? `계정에 저장한 자료 ${entries.length}개 표시 중` : "이 위치에 저장한 계정 자료가 없습니다.";
      }
      unwatchStudy = cloud.watchStudy(owner, key, (page, cached) => {
        if (!currentRequest()) return;
        entries = page.entries;
        cursor = cached ? null : page.cursor;
        draw(cached);
      }, () => {
        if (currentRequest()) syncStatus.textContent = "계정 자료를 불러오지 못했습니다.";
      });
      older.onclick = async () => {
        if (!currentRequest() || !cursor) return;
        older.disabled = true;
        // Keep the page boundary fixed while the reader is browsing older entries.
        unwatchStudy?.();
        unwatchStudy = undefined;
        try {
          const page = await cloud.readOlderStudy(owner, key, cursor);
          if (!currentRequest()) return;
          const known = new Set(entries.map((entry) => entry.id));
          entries.push(...page.entries.filter((entry) => !known.has(entry.id)));
          cursor = page.cursor;
          draw();
        } catch {
          if (currentRequest()) syncStatus.textContent = "이전 자료를 불러오지 못했습니다. 다시 눌러 주세요.";
        } finally {
          older.disabled = false;
        }
      };
    } catch {
      if (currentRequest()) message.textContent = "저장한 자료를 열 수 없습니다.";
    }
  }

  async function saveAt(current, owner, kind, value, shareId) {
    if (!owner) return saveStudy({ scope: current.scope, kind, value, shareId });
    const key = await cloud.scopeHash(current.scope);
    return cloud.saveAccountStudy(owner, key, { kind, value });
  }

  function connectCloud() {
    if (!personalStudyCloud || connecting) return;
    connecting = import("./personal-study-cloud.js").then((adapter) => {
      if (disposed) return;
      cloud = adapter;
      unwatchAccount = cloud.watchAccount((user) => {
        const accountChanged = !accountResolved || account?.uid !== user?.uid;
        account = user;
        accountResolved = true;
        updateSaveButtons();
        signIn.hidden = Boolean(user);
        signOut.hidden = !user;
        copyDevice.hidden = true;
        hint.textContent = user
          ? "이 Google 계정으로 연결한 기기에서 볼 수 있습니다."
          : "이 브라우저에 저장됩니다.";
        if (!user) syncStatus.textContent = "";
        if (active) refresh(active);
        if (active && shared?.kind === "gemini" && accountChanged) {
          showGeminiAnswer(active, shared);
        }
      });
    }).catch(() => {
      connecting = undefined;
      accountResolved = true;
      updateSaveButtons();
      if (active) syncStatus.textContent = "동기화에 연결하지 못했습니다. 팝업을 다시 열어 주세요.";
    });
  }

  if (personalStudyCloud) {
    signIn.onclick = async () => {
      signIn.disabled = true;
      try {
        await cloud.connectAccount();
      } catch (error) {
        syncStatus.textContent = error.code === "auth/popup-closed-by-user"
          ? "Google 계정 연결이 취소됐습니다." : "Google 계정에 연결하지 못했습니다. 다시 시도해 주세요.";
      } finally {
        signIn.disabled = false;
      }
    };
    signOut.onclick = async () => {
      try { await cloud.disconnectAccount(); }
      catch { syncStatus.textContent = "계정 연결을 해제하지 못했습니다."; }
    };
    copyDevice.onclick = async () => {
      const current = active;
      const owner = account?.uid;
      if (!current || !owner) return;
      copyDevice.disabled = true;
      message.textContent = "이 기기의 자료를 계정에 복사하는 중입니다.";
      try {
        const key = await cloud.scopeHash(current.scope);
        const local = await readStudy(current.scope);
        for (const item of local.reverse()) {
          if (active !== current || account?.uid !== owner) return;
          await cloud.saveAccountStudy(owner, key, item);
        }
        if (active === current && account?.uid === owner) {
          if (!unwatchStudy) await refresh(current);
          message.textContent = `기기 자료 ${local.length}개를 계정에 저장했습니다.`;
        }
      } catch {
        if (active === current && account?.uid === owner)
          message.textContent = "동기화를 완료하지 못했습니다. 연결을 확인하고 다시 눌러 주세요.";
      } finally {
        copyDevice.disabled = false;
      }
    };
  }

  function showAnswer(open) {
    form.hidden = !open;
    pickAnswer.setAttribute("aria-expanded", String(open));
    if (open) answer.focus();
  }

  pickAnswer.onclick = () => showAnswer(form.hidden);
  pickImage.onclick = () => file.click();
  async function store(kind, value, incoming) {
    const current = active;
    const owner = account?.uid;
    if (!value || !current || saving || (incoming && !accountResolved)) return;
    const subject = kind === "image" ? "그림을" : "답변을";
    saving = true;
    updateSaveButtons();
    message.textContent = `${subject} 저장하는 중입니다.`;
    try {
      let itemValue = value;
      if (kind === "image") {
        itemValue = await prepareStudyImage(value).catch((error) => {
          if (active === current) message.textContent = error.message;
          return null;
        });
        if (!itemValue) return;
      }
      await saveAt(current, owner, kind, itemValue, incoming?.id);
      if (incoming) {
        await clearStudyShare(incoming);
        if (shared?.id === incoming.id) clearPreview();
        document.querySelector("#study-incoming")?.toggleAttribute("hidden", !hasStudyShare());
      }
      if (active === current && owner === account?.uid) {
        if (!incoming && kind === "answer") {
          if (answer.value.trim() === value) answer.value = "";
          showAnswer(false);
          pickAnswer.focus();
        }
        if (!unwatchStudy) await refresh(current);
        message.textContent = `${subject} 저장했습니다.`;
      }
    } catch {
      if (active === current) message.textContent = owner
        ? `계정에 ${subject} 저장하지 못했습니다. 인터넷 연결을 확인해 주세요.`
        : `${subject} 저장하지 못했습니다. 브라우저의 저장 공간을 확인해 주세요.`;
    } finally {
      saving = false;
      updateSaveButtons();
    }
  }
  file.onchange = () => {
    const selected = file.files[0];
    file.value = "";
    return store("image", selected);
  };
  sharedSave.onclick = () => {
    if (!shared) return;
    if (shared.kind === "gemini") return store("answer", shared.answer, shared);
    return store(shared.kind, shared.value, shared);
  };
  sharedMove.onclick = () => dialog.close();
  sharedCancel.onclick = async () => {
    if (!shared || saving) return;
    const incoming = shared;
    clearPreview();
    await clearStudyShare(incoming);
    document.querySelector("#study-incoming")?.toggleAttribute("hidden", !hasStudyShare());
  };

  form.onsubmit = (event) => {
    event.preventDefault();
    const value = answer.value.trim();
    if (!value) {
      message.textContent = "AI 답변을 붙여넣어 주세요.";
      return;
    }
    return store("answer", value);
  };

  for (const button of helper.querySelectorAll("[data-copy-prompt]")) {
    button.onclick = async () => {
      const current = active;
      if (!current) return;
      const subject = current.word ? `‘${current.word}’가 등장하는 장면` : "이 절의 내용";
      const request = button.dataset.copyPrompt === "image"
        ? `${subject}을 이해하는 데 도움이 되는 삽화 한 장을 만들어 주세요. 본문에 적힌 내용과 재현을 위해 덧붙인 부분을 구분해 설명해 주세요.`
        : `${current.word ? `‘${current.word}’가 이 본문에서 어떤 뜻으로 쓰였는지` : "이 절의 뜻과 앞뒤 문맥을"} 한국어로 설명해 주세요. 확인할 성경 구절을 함께 알려 주세요.`;
      const prompt = `${current.reference} (개역한글)\n${current.text}\n\n${request}`;
      try {
        await navigator.clipboard.writeText(prompt);
        if (active === current) message.textContent = "요청문을 복사했습니다. 쓰시는 AI에 붙여넣으세요.";
      } catch {
        if (active !== current) return;
        fallback.value = prompt;
        fallback.hidden = false;
        fallback.focus();
        fallback.select();
      }
    };
  }

  function close() {
    active = undefined;
    clearPreview();
    unwatchStudy?.();
    unwatchStudy = undefined;
    clearSaved();
    answer.value = "";
    fallback.value = "";
    fallback.hidden = true;
    helper.open = false;
    showAnswer(false);
    message.textContent = "";
  }
  dialog.addEventListener("close", () => {
    if (!dialog.open) close();
  });
  return {
    open(position) {
      close();
      active = { ...position, scope: studyScope(position) };
      refresh(active);
      connectCloud();
      showPreview(active);
    },
    dispose() {
      disposed = true;
      close();
      unwatchAccount?.();
    },
  };
}
