export function initPwa() {
  const status = document.querySelector("#connection-status"),
    tools = document.querySelector("#offline-tools");
  const connection = () => {
    status.textContent = navigator.onLine ? "" : "오프라인";
  };
  connection();
  addEventListener("online", connection);
  addEventListener("offline", connection);
  if (!("serviceWorker" in navigator)) {
    tools.textContent = "이 브라우저에서는 오프라인 저장을 지원하지 않습니다.";
    return;
  }
  let registration,
    installPrompt,
    applyUpdate = false,
    openedReading = false;
  const install = document.querySelector("#install-banner");
  const showInstall = () => {
    if (matchMedia("(display-mode: standalone)").matches) return;
    const ios =
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    if (!installPrompt && !ios) return;
    install.hidden = false;
    document.querySelector("#install-help").textContent = ios
      ? "Safari 공유 메뉴에서 ‘홈 화면에 추가’를 선택하세요."
      : "홈 화면에 설치해 더 편하게 읽어 보세요.";
    document.querySelector("#install-app").hidden = !installPrompt;
  };
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e;
    if (openedReading) showInstall();
  });
  addEventListener("bible-reading-opened", () => {
    openedReading = true;
    showInstall();
  }, { once: true });
  document.querySelector("#install-dismiss").onclick = () =>
    (install.hidden = true);
  document.querySelector("#install-app").onclick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    await installPrompt.userChoice;
    installPrompt = null;
    install.hidden = true;
  };
  const download = document.querySelector("#download-bible"),
    message = document.querySelector("#offline-message");
  const worker = () =>
    navigator.serviceWorker.controller || registration?.active;
  const refreshStatus = () => {
    if (!worker()) return;
    const channel = new MessageChannel();
    channel.port1.onmessage = (e) => {
      message.textContent = `본문 ${e.data.saved} / 66권 저장됨`;
      channel.port1.close();
    };
    worker().postMessage({ type: "OFFLINE_STATUS" }, [channel.port2]);
  };
  navigator.serviceWorker
    .register(new URL("../sw.js", import.meta.url), { updateViaCache: "none" })
    .then(async (r) => {
      registration = r;
      await navigator.serviceWorker.ready;
      download.disabled = false;
      refreshStatus();
      const update = () => {
        if (!r.waiting) return;
        const b = document.querySelector("#update-app");
        b.hidden = false;
        b.onclick = () => {
          applyUpdate = true;
          r.waiting?.postMessage({ type: "ACTIVATE_UPDATE" });
        };
      };
      update();
      r.addEventListener("updatefound", () =>
        r.installing?.addEventListener("statechange", update),
      );
    })
    .catch(
      () =>
        (message.textContent =
          "오프라인 준비에 실패했습니다. 새로고침해 다시 시도해 주세요."),
    );
  let reloading = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (applyUpdate && !reloading) {
      reloading = true;
      location.reload();
    }
    refreshStatus();
  });
  download.onclick = () => {
    if (!worker()) return;
    download.disabled = true;
    message.textContent = "전체 본문 저장 중…";
    const channel = new MessageChannel();
    channel.port1.onmessage = (e) => {
      const d = e.data;
      if (d.progress) message.textContent = `${d.progress} / 66권 저장 중`;
      if (d.done || d.error) {
        message.textContent =
          d.error ||
          "전체 본문 66권 저장 완료 · 오프라인에서 읽을 수 있습니다.";
        download.disabled = false;
        channel.port1.close();
      }
    };
    worker().postMessage({ type: "DOWNLOAD_BIBLE" }, [channel.port2]);
  };
  document
    .querySelector("#offline-controls")
    .addEventListener("toggle", (e) => {
      if (!e.currentTarget.open) return;
      refreshStatus();
      download.scrollIntoView({ block: "nearest" });
    });
}
