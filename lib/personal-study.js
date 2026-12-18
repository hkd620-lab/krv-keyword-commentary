import { prepareStudyImage } from "./personal-study-image.js";
import { readStudy, removeStudy, saveStudy, studyScope } from "./personal-study-storage.js";

export const personalStudyMarkup = `
  <section class="personal-study" aria-labelledby="personal-study-title">
    <h3 id="personal-study-title">내 AI 자료</h3>
    <p class="personal-study-hint">이 브라우저에 저장됩니다.</p>
    <details class="study-ai-helper">
      <summary>내 AI에서 만들기</summary>
      <div class="study-ai-actions">
        <button type="button" class="secondary" data-copy-prompt="image">그림 요청문 복사</button>
        <button type="button" class="secondary" data-copy-prompt="answer">답변 요청문 복사</button>
        <a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">ChatGPT 열기</a>
        <a href="https://gemini.google.com/" target="_blank" rel="noopener noreferrer">Gemini 열기</a>
      </div>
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
  let active;
  let refreshing = 0;

  function clearSaved() {
    for (const img of saved.querySelectorAll("img")) URL.revokeObjectURL(img.src);
    saved.replaceChildren();
  }

  async function refresh(current) {
    const request = ++refreshing;
    try {
      const items = await readStudy(current.scope);
      if (active !== current || refreshing !== request) return;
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
            await removeStudy(item.id);
            if (active === current) {
              await refresh(current);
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
    } catch {
      if (active === current && refreshing === request) {
        message.textContent = "저장한 자료를 열 수 없습니다. 브라우저의 저장 공간을 확인해 주세요.";
      }
    }
  }

  function showAnswer(open) {
    form.hidden = !open;
    pickAnswer.setAttribute("aria-expanded", String(open));
    if (open) answer.focus();
  }

  pickAnswer.onclick = () => showAnswer(form.hidden);
  pickImage.onclick = () => file.click();
  file.onchange = async () => {
    const selected = file.files[0];
    const current = active;
    file.value = "";
    if (!selected || !current) return;
    pickImage.disabled = true;
    message.textContent = "그림을 저장하는 중입니다.";
    try {
      const value = await prepareStudyImage(selected).catch((error) => {
        if (active === current) message.textContent = error.message;
        return null;
      });
      if (!value) return;
      await saveStudy({ scope: current.scope, kind: "image", value });
      if (active === current) {
        await refresh(current);
        message.textContent = "그림을 저장했습니다.";
      }
    } catch {
      if (active === current) message.textContent = "그림을 저장하지 못했습니다. 저장 공간을 확인해 주세요.";
    } finally {
      pickImage.disabled = false;
    }
  };

  form.onsubmit = async (event) => {
    event.preventDefault();
    const current = active;
    const value = answer.value.trim();
    if (!current) return;
    if (!value) {
      message.textContent = "AI 답변을 붙여넣어 주세요.";
      return;
    }
    const submit = form.querySelector("button");
    submit.disabled = true;
    try {
      await saveStudy({ scope: current.scope, kind: "answer", value });
      if (active === current) {
        if (answer.value.trim() === value) answer.value = "";
        showAnswer(false);
        pickAnswer.focus();
        await refresh(current);
        message.textContent = "답변을 저장했습니다.";
      }
    } catch {
      if (active === current) message.textContent = "답변을 저장하지 못했습니다. 저장 공간을 확인해 주세요.";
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
    },
    dispose: close,
  };
}
