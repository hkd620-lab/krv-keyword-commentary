import {
  createSermonNoteId, decodeSermonBackup, encodeSermonBackup, mergeSermonBackups,
  sermonNoteFields, sermonSeasons, sermonStorageKey,
} from "./sermon-storage.js";
import {
  listSermonDrafts, readSermonDraft, removeSermonDraft, writeSermonDraft,
} from "./sermon-drafts.js";

const scriptureCredit = "성경전서 개역한글판 © 대한성서공회 1961";
const emptyNote = Object.fromEntries(Object.keys(sermonNoteFields).map((key) => [key, ""]));

function readNotes() {
  const saved = localStorage.getItem(sermonStorageKey);
  return saved ? decodeSermonBackup(saved) : [];
}

function downloadBackup(notes) {
  const file = new Blob([encodeSermonBackup(notes)], { type: "application/json" });
  const href = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = href;
  link.download = "성경주석-설교노트-백업.json";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}

function findPassage(label, books) {
  const match = /^(.*?)\s*(\d+)\s*(?:장\s*)?(?::\s*(\d+)\s*(?:[–-]\s*(\d+))?)?$/.exec(label.trim());
  if (!match) return null;
  const [, name, c, v, end] = match;
  const book = books.findIndex((candidate) =>
    candidate.name.replace(/\s/g, "") === name.replace(/\s/g, ""));
  const chapter = Number(c);
  const first = Number(v ?? 1);
  const last = end ? Number(end) : first;
  if (book < 0 || chapter < 1 || chapter > books[book].chapters ||
      first < 1 || last < first || last > 176) return null;
  const range = last === first ? "" : "-" + last;
  return { book, chapter, first, last, wholeChapter: !v,
    href: "#b-" + book + "-" + chapter + (v ? "-v" + first + range : "") };
}

function makePulpitParagraphs(container, note) {
  container.replaceChildren();
  for (const [label, text] of [
    ["중심 메시지", note.message], ["설교 개요와 적용", note.outline], ["기도문", note.prayer],
  ]) {
    if (!text.trim()) continue;
    const section = document.createElement("section");
    const heading = document.createElement("h2");
    const body = document.createElement("p");
    heading.textContent = label;
    body.textContent = text;
    section.append(heading, body);
    container.append(section);
  }
}

export function showSermonNotebook(root, { books, reference, loadBook }) {
  const options = sermonSeasons.map((season) => "<option>" + season + "</option>").join("");
  root.innerHTML = `
    <div id="sermon-workspace">
      <a class="back" href="#home">‹ 오늘의 학습</a>
      <div class="section-head"><h1>설교 노트</h1><button id="sermon-new" class="secondary" type="button">새 노트</button></div>
      <div class="sermon-layout">
        <section class="sermon-agenda" aria-labelledby="sermon-agenda-title">
          <h2 id="sermon-agenda-title">설교 일정과 이력</h2>
          <label for="sermon-filter">날짜·절기·본문으로 찾기</label>
          <input type="search" id="sermon-filter">
          <ul id="sermon-list"></ul>
          <details class="sermon-backup">
            <summary>백업과 복원</summary>
            <button id="sermon-export" class="secondary" type="button">백업 파일 받기</button>
            <label for="sermon-import">백업 파일 가져오기</label>
            <input id="sermon-import" type="file" accept=".json,application/json">
          </details>
        </section>
        <form class="sermon-editor" id="sermon-editor">
          <label>설교 제목<input name="title" required maxlength="120"></label>
          <div class="sermon-meta-fields">
            <label>설교 날짜<input name="date" type="date"></label>
            <div>
              <label for="sermon-season">절기</label>
              <select id="sermon-season" name="season"><option value="">선택</option>${options}</select>
            </div>
          </div>
          <label>설교 본문<input name="passage" maxlength="100" placeholder="룻기 1:1–5"></label>
          <a id="sermon-open-passage" class="back" hidden>본문 열기</a>
          <div class="sermon-writing">
            <label>중심 메시지<textarea name="message" rows="2" maxlength="2000"></textarea></label>
            <label>설교 개요와 적용<textarea name="outline" rows="8" maxlength="16000"></textarea></label>
            <label>기도문<textarea name="prayer" rows="4" maxlength="8000"></textarea></label>
          </div>
          <p id="sermon-draft-status" role="status" class="muted"></p>
          <div class="sermon-actions">
            <button class="primary" type="submit">노트 저장</button>
            <button id="sermon-pulpit-toggle" class="secondary" type="button">강단 보기</button>
          </div>
        </form>
      </div>
      <p id="sermon-status" role="status"></p>
    </div>
    <section id="sermon-pulpit" hidden>
      <div class="sermon-actions sermon-pulpit-actions">
        <button id="sermon-back-editor" class="secondary" type="button">노트로 돌아가기</button>
        <button id="sermon-print" class="secondary" type="button">인쇄</button>
      </div>
      <article class="sermon-pulpit-paper">
        <p id="sermon-pulpit-meta"></p>
        <h1 id="sermon-pulpit-title" tabindex="-1"></h1>
        <section id="sermon-pulpit-passage" aria-live="polite"></section>
        <div id="sermon-pulpit-notes"></div>
      </article>
    </section>`;

  const select = (css) => root.querySelector(css);
  const workspace = select("#sermon-workspace");
  const form = select("#sermon-editor");
  const status = select("#sermon-status");
  const draftStatus = select("#sermon-draft-status");
  const search = select("#sermon-filter");
  const list = select("#sermon-list");
  const passageLink = select("#sermon-open-passage");
  const pulpit = select("#sermon-pulpit");
  const passagePanel = select("#sermon-pulpit-passage");
  const formValues = () => Object.fromEntries(new FormData(form));
  let notes = [];
  let currentId;
  let openedNote;
  let baseline;
  let activeDraft;
  let currentPreview = 0;

  function setNotice(message) {
    status.textContent = message;
  }

  function updatePassageLink() {
    const passage = findPassage(form.elements.passage.value, books);
    passageLink.hidden = !passage;
    if (passage) passageLink.href = passage.href;
  }

  function appendListItem(note, draftId) {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    if (draftId) button.dataset.sermonDraftId = draftId;
    else button.dataset.sermonId = note.id;
    const active = draftId ? draftId === activeDraft?.id : !activeDraft && note.id === currentId;
    button.setAttribute("aria-pressed", String(active));
    const title = document.createElement("strong");
    title.textContent = draftId
      ? "임시 원고 · " + (note.title.trim() || "제목 없는 설교")
      : note.title;
    const details = document.createElement("small");
    details.textContent = [note.date || "날짜 미정", note.season, note.passage].filter(Boolean).join(" · ");
    button.append(title, details);
    item.append(button);
    list.append(item);
  }

  function showList() {
    const term = search.value.toLowerCase().trim();
    const matches = (note) =>
      [note.title, note.date, note.season, note.passage].join(" ").toLowerCase().includes(term);
    const matching = notes.filter(matches)
      .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
    list.replaceChildren();
    for (const draft of listSermonDrafts())
      if (matches(draft.values)) appendListItem(draft.values, draft.id);
    for (const note of matching) appendListItem(note);
    if (!list.children.length) {
      const item = document.createElement("li");
      item.textContent = term ? "찾는 노트가 없습니다." : "저장한 노트가 여기에 표시됩니다.";
      list.append(item);
    }
  }

  function rememberEditor() {
    const state = history.state;
    const noteId = currentId ?? null;
    const draftId = activeDraft?.id ?? null;
    if (state?.sermonEditor?.noteId === noteId && state.sermonEditor.draftId === draftId) return;
    history.replaceState({ ...state, sermonEditor: { noteId, draftId } }, "");
  }

  function setDraftNotice(message) {
    if (draftStatus.textContent !== message) draftStatus.textContent = message;
  }

  function showNote(note, passage = "", draft = null) {
    const values = draft?.values ?? note ?? { ...emptyNote, passage };
    for (const key of Object.keys(sermonNoteFields)) form.elements[key].value = values[key];
    activeDraft = draft;
    openedNote = draft ? draft.original : note;
    currentId = openedNote?.id;
    baseline = draft?.baseline ?? formValues();
    rememberEditor();
    updatePassageLink();
    showList();
    setDraftNotice(draft ? "임시 원고를 복원했습니다. 완료한 원고는 노트 저장을 눌러 주세요." : "");
  }

  function saveDraft() {
    if (!root.isConnected) return;
    const values = formValues();
    if (JSON.stringify(values) === JSON.stringify(baseline)) {
      if (activeDraft) {
        removeSermonDraft(activeDraft);
        activeDraft = null;
        rememberEditor();
        showList();
      }
      setDraftNotice("");
      return;
    }
    if (activeDraft && JSON.stringify(values) === JSON.stringify(activeDraft.values)) return;
    const latestDraft = readSermonDraft(activeDraft?.id);
    const useSameDraft = activeDraft && JSON.stringify(latestDraft) === JSON.stringify(activeDraft);
    activeDraft = {
      id: useSameDraft ? activeDraft.id : createSermonNoteId(),
      original: openedNote ?? null,
      baseline,
      values,
      updatedAt: Math.max(Date.now(), (latestDraft?.updatedAt ?? 0) + 1),
    };
    const savedTo = writeSermonDraft(activeDraft);
    rememberEditor();
    if (!useSameDraft) showList();
    if (savedTo === "memory") {
      setDraftNotice("기기에 임시 저장할 수 없습니다. 이 탭을 닫기 전에 원고를 복사해 주세요.");
    } else if (savedTo === "sessionStorage") {
      setDraftNotice("이 탭에 임시 저장했습니다. 탭을 닫기 전에 노트 저장을 눌러 주세요.");
    } else {
      setDraftNotice("이 기기에 임시 저장했습니다.");
    }
  }

  function saveNotes(nextNotes) {
    const backup = encodeSermonBackup(nextNotes);
    decodeSermonBackup(backup);
    localStorage.setItem(sermonStorageKey, backup);
    notes = nextNotes;
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = formValues();
    const title = values.title.trim();
    if (!title) {
      setNotice("설교 제목을 입력해 주세요.");
      form.elements.title.focus();
      return;
    }
    try {
      const latest = readNotes();
      const latestVersion = latest.find((item) => item.id === currentId);
      const changedInAnotherTab = latestVersion &&
        JSON.stringify(openedNote) !== JSON.stringify(latestVersion);
      const id = currentId && !changedInAnotherTab ? currentId : createSermonNoteId();
      const note = { id, ...values, title, passage: values.passage.trim() };
      saveNotes([...latest.filter((item) => item.id !== id), note]);
      if (activeDraft) removeSermonDraft(activeDraft);
      showNote(note);
      setNotice(changedInAnotherTab
        ? "다른 창에서 수정한 노트가 있어 현재 원고를 별도 노트로 저장했습니다."
        : "설교 노트를 저장했습니다.");
    } catch {
      setNotice("기기에 저장하지 못했습니다. 작성한 내용을 복사해 보관해 주세요.");
    }
  });
  form.addEventListener("input", saveDraft);
  form.addEventListener("change", saveDraft);
  form.elements.passage.addEventListener("input", updatePassageLink);
  search.addEventListener("input", showList);
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-sermon-id], [data-sermon-draft-id]");
    if (!button || button.getAttribute("aria-pressed") === "true") return;
    saveDraft();
    const draft = readSermonDraft(button.dataset.sermonDraftId);
    const note = notes.find((item) => item.id === button.dataset.sermonId);
    if (!draft && !note) {
      showList();
      return;
    }
    showNote(note, "", draft);
    form.elements.title.focus();
    setNotice("");
  });
  select("#sermon-new").addEventListener("click", () => {
    saveDraft();
    showNote();
    form.elements.title.focus();
    setNotice("");
  });
  select("#sermon-export").addEventListener("click", () => {
    try {
      notes = readNotes();
      downloadBackup(notes);
      setNotice("저장된 노트 " + notes.length + "개를 백업했습니다.");
    } catch {
      setNotice("저장된 노트를 읽지 못했습니다.");
    }
  });
  select("#sermon-import").addEventListener("change", async (event) => {
    const input = event.currentTarget;
    const [file] = input.files;
    input.value = "";
    if (!file) return;
    const maxFileBytes = 16 * 1024 * 1024;
    if (file.size > maxFileBytes) {
      setNotice("16MB 이하의 설교 노트 백업 파일을 선택해 주세요.");
      return;
    }
    try {
      const incoming = decodeSermonBackup(await file.text());
      const latest = readNotes();
      const merged = mergeSermonBackups(latest, incoming);
      saveNotes(merged.notes);
      showList();
      const copied = merged.conflicts ? " 수정본 " + merged.conflicts + "개는 별도 노트로 보관했습니다." : "";
      setNotice("백업에서 노트 " + merged.added + "개를 추가했습니다." + copied);
    } catch {
      setNotice("가져오지 못했습니다. 성경주석에서 내려받은 백업 파일과 기기 저장 공간을 확인해 주세요.");
    }
  });
  select("#sermon-pulpit-toggle").addEventListener("click", async () => {
    const note = formValues();
    const token = ++currentPreview;
    const title = select("#sermon-pulpit-title");
    const print = select("#sermon-print");
    const passage = findPassage(note.passage, books);
    title.textContent = note.title.trim() || "제목 없는 설교";
    select("#sermon-pulpit-meta").textContent = [note.date, note.season, note.passage].filter(Boolean).join(" · ");
    makePulpitParagraphs(select("#sermon-pulpit-notes"), note);
    passagePanel.replaceChildren();
    workspace.hidden = true;
    pulpit.hidden = false;
    print.disabled = Boolean(passage);
    title.focus();
    if (!passage) return;
    passagePanel.textContent = "성경 본문을 불러오는 중입니다…";
    try {
      const bible = await loadBook(passage.book);
      const verses = bible.chapters[passage.chapter - 1];
      if (passage.last > verses.length) throw Error();
      if (token !== currentPreview || !root.isConnected) return;
      const lines = passage.wholeChapter ? verses : verses.slice(passage.first - 1, passage.last);
      const heading = document.createElement("h2");
      const text = document.createElement("p");
      const credit = document.createElement("small");
      heading.textContent = "설교 본문";
      text.textContent = lines.join("\n");
      credit.textContent = scriptureCredit;
      passagePanel.replaceChildren(heading, text, credit);
    } catch {
      if (token === currentPreview && root.isConnected)
        passagePanel.textContent = "본문을 열지 못했습니다. 장절과 오프라인 저장 상태를 확인해 주세요.";
    } finally {
      if (token === currentPreview && root.isConnected) print.disabled = false;
    }
  });
  select("#sermon-back-editor").addEventListener("click", () => {
    currentPreview++;
    pulpit.hidden = true;
    workspace.hidden = false;
    select("#sermon-pulpit-toggle").focus();
  });
  select("#sermon-print").addEventListener("click", () => window.print());

  try {
    notes = readNotes();
  } catch {
    setNotice("이 기기에 저장된 노트를 읽지 못했습니다. 백업 파일을 확인해 주세요.");
  }
  const previousEditor = history.state?.sermonEditor;
  const draft = readSermonDraft(previousEditor?.draftId);
  const note = notes.find((item) => item.id === previousEditor?.noteId);
  showNote(note, findPassage(reference, books) ? reference : "", draft);
}
