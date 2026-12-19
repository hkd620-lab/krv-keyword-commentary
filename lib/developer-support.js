// 하루랩 공통 '개발자 후원' 안내: 계좌번호를 하이픈 없이 숫자만 복사합니다.
export const supportAccountDigits = (text) => String(text).replace(/\D/g, "");

async function copyText(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* Fall back to a temporary text field below. */
  }
  const field = document.createElement("textarea");
  field.value = text;
  field.setAttribute("readonly", "");
  field.style.position = "fixed";
  field.style.opacity = "0";
  document.body.append(field);
  field.select();
  let copied = false;
  try {
    copied = document.execCommand("copy");
  } catch {
    copied = false;
  }
  field.remove();
  return copied;
}

export function initDeveloperSupport(root = document) {
  const button = root.querySelector("#copy-support-account");
  const number = root.querySelector("#support-account-number");
  const status = root.querySelector("#copy-support-status");
  if (!button || !number || !status) return;
  let timer;
  button.addEventListener("click", async () => {
    const digits = supportAccountDigits(number.textContent);
    const copied = await copyText(digits);
    status.textContent = copied
      ? "복사했습니다."
      : `복사하지 못했습니다. ${digits}를 직접 입력해 주세요.`;
    clearTimeout(timer);
    timer = setTimeout(() => (status.textContent = ""), 4000);
  });
}
