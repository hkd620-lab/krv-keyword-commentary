let database;

function openStudy() {
  database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("krv-personal-study", 1);
    request.onupgradeneeded = () => {
      const items = request.result.createObjectStore("items", { keyPath: "id", autoIncrement: true });
      items.createIndex("scope", "scope");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    database = undefined;
    throw error;
  });
  return database;
}

async function accessStudy(mode, action) {
  const db = await openStudy();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("items", mode);
    const request = action(transaction.objectStore("items"));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}

export function studyScope({ book, chapter, verse, word = "" }) {
  return JSON.stringify(["krv", book, chapter, verse, word.normalize("NFC")]);
}

export async function readStudy(scope) {
  const items = await accessStudy("readonly", (store) => store.index("scope").getAll(scope));
  return items.reverse();
}

export const saveStudy = (item) => accessStudy("readwrite", (store) => {
  if (!item.shareId) return store.add(item);
  const request = store.index("scope").getAll(item.scope);
  request.onsuccess = () => {
    if (!request.result.some((saved) => saved.shareId === item.shareId)) store.add(item);
  };
  return request;
});
export const removeStudy = (id) => accessStudy("readwrite", (store) => store.delete(id));
