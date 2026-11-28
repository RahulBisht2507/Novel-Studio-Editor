const DB_NAME = "novel_studio_offline";
const STORE_NAME = "drafts";

export interface OfflineDraft {
  chapterId: string;
  title: string;
  content: string;
  updatedAt: number;
  synced: boolean;
}

function openDraftDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB unavailable"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "chapterId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOfflineDraft(draft: OfflineDraft): Promise<void> {
  try {
    const db = await openDraftDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(draft);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore when IndexedDB is unavailable (e.g. SSR or private browsing restrictions)
  }
}

export async function getOfflineDraft(chapterId: string): Promise<OfflineDraft | null> {
  try {
    const db = await openDraftDb();
    const result = await new Promise<OfflineDraft | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(chapterId);
      req.onsuccess = () => resolve((req.result as OfflineDraft | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function getUnsyncedDrafts(): Promise<OfflineDraft[]> {
  try {
    const db = await openDraftDb();
    const all = await new Promise<OfflineDraft[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as OfflineDraft[]) ?? []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return all.filter((d) => !d.synced);
  } catch {
    return [];
  }
}
