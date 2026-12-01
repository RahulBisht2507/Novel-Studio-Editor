import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getOfflineDraft,
  getUnsyncedDrafts,
  saveOfflineDraft,
  type OfflineDraft,
} from "@/lib/offline-cache";

describe("offline-cache", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("degrades gracefully when indexedDB is unavailable", async () => {
    vi.stubGlobal("indexedDB", undefined);

    await expect(
      saveOfflineDraft({
        chapterId: "c1",
        title: "Ch 1",
        content: "Body",
        updatedAt: Date.now(),
        synced: false,
      })
    ).resolves.toBeUndefined();

    expect(await getOfflineDraft("c1")).toBeNull();
    expect(await getUnsyncedDrafts()).toEqual([]);
  });

  it("saves, reads, and filters unsynced drafts when indexedDB is available", async () => {
    const store = new Map<string, OfflineDraft>();

    const mockDb = {
      objectStoreNames: { contains: () => true },
      createObjectStore: vi.fn(),
      close: vi.fn(),
      transaction: () => {
        const tx: Record<string, unknown> = {
          oncomplete: null as (() => void) | null,
          onerror: null,
          objectStore: () => ({
            put: (draft: OfflineDraft) => {
              store.set(draft.chapterId, draft);
              queueMicrotask(() => (tx.oncomplete as (() => void) | null)?.());
            },
            get: (id: string) => {
              const req: Record<string, unknown> = { result: store.get(id), onsuccess: null, onerror: null };
              queueMicrotask(() => (req.onsuccess as (() => void) | null)?.());
              return req;
            },
            getAll: () => {
              const req: Record<string, unknown> = {
                result: Array.from(store.values()),
                onsuccess: null,
                onerror: null,
              };
              queueMicrotask(() => (req.onsuccess as (() => void) | null)?.());
              return req;
            },
          }),
        };
        return tx;
      },
    };

    vi.stubGlobal("indexedDB", {
      open: () => {
        const req: Record<string, unknown> = {
          result: mockDb,
          onupgradeneeded: null,
          onsuccess: null,
          onerror: null,
        };
        queueMicrotask(() => (req.onsuccess as (() => void) | null)?.());
        return req;
      },
    });

    await saveOfflineDraft({ chapterId: "c1", title: "Ch 1", content: "A", updatedAt: 1, synced: false });
    await saveOfflineDraft({ chapterId: "c2", title: "Ch 2", content: "B", updatedAt: 2, synced: true });

    expect(await getOfflineDraft("c1")).toMatchObject({ chapterId: "c1", title: "Ch 1" });
    expect(await getOfflineDraft("missing")).toBeNull();
    expect(await getUnsyncedDrafts()).toEqual([
      { chapterId: "c1", title: "Ch 1", content: "A", updatedAt: 1, synced: false },
    ]);
  });
});
