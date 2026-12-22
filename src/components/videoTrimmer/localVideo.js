// Guarda el video en edición en IndexedDB de este navegador, para que siga
// ahí al recargar. No se sube a ningún servidor.
const DB = "ft-video-trimmer";
const STORE = "files";
const KEY = "current";

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      const req = fn(t.objectStore(STORE));
      t.oncomplete = () => resolve(req?.result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}

/** @returns {Promise<{blob: Blob, name: string} | undefined>} */
export const loadVideo = () => tx("readonly", (s) => s.get(KEY)).catch(() => undefined);
export const saveVideo = (blob, name) => tx("readwrite", (s) => s.put({ blob, name, savedAt: Date.now() }, KEY));
export const clearVideo = () => tx("readwrite", (s) => s.delete(KEY)).catch(() => {});
