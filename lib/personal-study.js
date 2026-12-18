import { prepareStudyImage } from "./personal-study-image.js";
import { readStudy, removeStudy, saveStudy, studyScope } from "./personal-study-storage.js";
import { personalStudyCloud } from "./personal-study-config.js";
import { clearSharedImage, readSharedImage } from "./study-share.js";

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
    <section class="study-shared-image" id="study-shared-image" aria-labelledby="study-shared-title" hidden>
      <h3 id="study-shared-title">공유한 그림</h3>
      <img id="study-shared-preview" alt="공유한 그림 미리보기">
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
      <p class="personal-study-hint">앱을 설치한 뒤 AI 앱에서 그림을 공유하면 이 위치에 가져올 수 있습니다.</p>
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
  const sharedSection = dialog.querySelector("#study-shared-image");
  const sharedPreview = dialog.querySelector("#study-shared-preview");
  const sharedSave = dialog.querySelector("#study-shared-save");
  const sharedMove = dialog.querySelector("#study-shared-move");
  const sharedCancel = dialog.querySelector("#study-shared-cancel");
  let active;
  let refreshing = 0;
  let cloud, account, connecting, unwatchAccount, unwatchStudy;
  let disposed = false;
  let shared, imageBusy = false, accountResolved = !personalStudyCloud;

  function clearPreview() {
    shared = undefined;
    if (sharedPreview.hasAttribute("src")) URL.revokeObjectURL(sharedPreview.src);
    sharedPreview.removeAttribute("src");
    sharedSection.hidden = true;
  }

  async function showPreview(current) {
    try {
      const incoming = await readSharedImage();
      if (active !== current || !incoming) return;
      shared = incoming;
      sharedPreview.src = URL.createObjectURL(incoming.file);
      sharedSave.disabled = imageBusy || !accountResolved;
      sharedSection.hidden = false;
    } catch {
      if (active === current) message.textContent = "공유한 그림을 열 수 없습니다. 다시 공유해 주세요.";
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
        account = user;
        accountResolved = true;
        sharedSave.disabled = imageBusy;
        signIn.hidden = Boolean(user);
        signOut.hidden = !user;
        copyDevice.hidden = true;
        hint.textContent = user
          ? "이 Google 계정으로 연결한 기기에서 볼 수 있습니다."
          : "이 브라우저에 저장됩니다.";
        if (!user) syncStatus.textContent = "";
        if (active) refresh(active);
      });
    }).catch(() => {
      connecting = undefined;
      accountResolved = true;
      sharedSave.disabled = imageBusy;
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
  async function storeImage(selected, shareId) {
    const current = active;
    const owner = account?.uid;
    if (!selected || !current || imageBusy || (shareId && !accountResolved)) return;
    imageBusy = pickImage.disabled = sharedSave.disabled = sharedCancel.disabled = true;
    message.textContent = "그림을 저장하는 중입니다.";
    try {
      const value = await prepareStudyImage(selected).catch((error) => {
        if (active === current) message.textContent = error.message;
        return null;
      });
      if (!value) return;
      await saveAt(current, owner, "image", value, shareId);
      if (shareId) {
        await clearSharedImage(shareId);
        if (shared?.id === shareId) clearPreview();
        document.querySelector("#study-incoming")?.toggleAttribute("hidden", true);
      }
      if (active === current && owner === account?.uid) {
        if (!unwatchStudy) await refresh(current);
        message.textContent = "그림을 저장했습니다.";
      }
    } catch {
      if (active === current) message.textContent = owner
        ? "계정에 그림을 저장하지 못했습니다. 인터넷 연결을 확인해 주세요."
        : "그림을 저장하지 못했습니다. 브라우저의 저장 공간을 확인해 주세요.";
    } finally {
      imageBusy = pickImage.disabled = sharedCancel.disabled = false;
      sharedSave.disabled = !accountResolved;
    }
  }
  file.onchange = () => {
    const selected = file.files[0];
    file.value = "";
    return storeImage(selected);
  };
  sharedSave.onclick = () => storeImage(shared?.file, shared?.id);
  sharedMove.onclick = () => dialog.close();
  sharedCancel.onclick = async () => {
    if (!shared || imageBusy) return;
    const { id } = shared;
    clearPreview();
    await clearSharedImage(id);
    document.querySelector("#study-incoming")?.toggleAttribute("hidden", true);
  };

  form.onsubmit = async (event) => {
    event.preventDefault();
    const current = active;
    const owner = account?.uid;
    const value = answer.value.trim();
    if (!current) return;
    if (!value) {
      message.textContent = "AI 답변을 붙여넣어 주세요.";
      return;
    }
    const submit = form.querySelector("button");
    submit.disabled = true;
    try {
      await saveAt(current, owner, "answer", value);
      if (active === current && owner === account?.uid) {
        if (answer.value.trim() === value) answer.value = "";
        showAnswer(false);
        pickAnswer.focus();
        if (!unwatchStudy) await refresh(current);
        message.textContent = "답변을 저장했습니다.";
      }
    } catch {
      if (active === current) message.textContent = owner
        ? "계정에 답변을 저장하지 못했습니다. 인터넷 연결을 확인해 주세요."
        : "답변을 저장하지 못했습니다. 브라우저의 저장 공간을 확인해 주세요.";
    } finally {
      submit.disabled = false;
    }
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
