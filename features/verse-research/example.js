import { mountVerseResearch, readingHref } from "./index.js";

const root = document.querySelector("#research");
const chapterLink = (passage) => new URL(`../../index.html${readingHref(passage)}`, import.meta.url).href;
const studyLink = ({ book, chapter, first, last }) => `?passage=${[book, chapter, first, last].join(",")}`;

function selectionFromURL() {
  const query = new URLSearchParams(location.search);
  const value = query.get("passage") ?? "42,20,11,18";
  if (!/^\d+,\d+,\d+(?:,\d+)?$/.test(value)) return null;
  const [book, chapter, first, last] = value.split(",").map(Number);
  return { book, chapter, first, last };
}

const research = mountVerseResearch(root, {
  passage: selectionFromURL(),
  readingLink: chapterLink,
  relatedLink: studyLink,
  onRelatedPassage(passage) {
    history.pushState(null, "", studyLink(passage));
    research.open(passage, { focus: true });
  },
});

window.addEventListener("popstate", () => research.open(selectionFromURL(), { focus: true }));
