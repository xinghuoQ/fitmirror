import type { GarmentItem, SavedLook } from '@/types/wardrobe';

export interface WardrobeStorage {
  loadCustomItems(): Promise<GarmentItem[]>;
  saveCustomItem(item: GarmentItem): Promise<void>;
  deleteCustomItem(id: string): Promise<void>;
  loadSavedLooks(): Promise<SavedLook[]>;
  saveLook(look: SavedLook): Promise<void>;
  deleteLook(id: string): Promise<void>;
  loadMeta<T>(key: string): Promise<T | null>;
  saveMeta<T>(key: string, value: T): Promise<void>;
}

const DB_NAME = 'fitmirror_atelier_v3';
const DB_VERSION = 1;
const STORE_ITEMS = 'customItems';
const STORE_LOOKS = 'savedLooks';
const STORE_META = 'meta';

export function createMemoryStorage(): WardrobeStorage {
  const items = new Map<string, GarmentItem>();
  const looks = new Map<string, SavedLook>();
  const meta = new Map<string, unknown>();

  return {
    async loadCustomItems() {
      return [...items.values()].sort((a, b) => b.createdAt - a.createdAt);
    },
    async saveCustomItem(item) {
      items.set(item.id, item);
    },
    async deleteCustomItem(id) {
      items.delete(id);
    },
    async loadSavedLooks() {
      return [...looks.values()].sort((a, b) => b.createdAt - a.createdAt);
    },
    async saveLook(look) {
      looks.set(look.id, look);
    },
    async deleteLook(id) {
      looks.delete(id);
    },
    async loadMeta<T>(key: string) {
      return (meta.get(key) as T | undefined) ?? null;
    },
    async saveMeta<T>(key: string, value: T) {
      meta.set(key, value);
    },
  };
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_ITEMS)) {
        db.createObjectStore(STORE_ITEMS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_LOOKS)) {
        db.createObjectStore(STORE_LOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

function runTx<T>(
  dbPromise: Promise<IDBDatabase>,
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  return dbPromise.then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = executor(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
      })
  );
}

export function createWardrobeStorage(): WardrobeStorage {
  if (typeof indexedDB === 'undefined') {
    return createMemoryStorage();
  }

  let dbPromise: Promise<IDBDatabase> | null = null;
  const fallback = createMemoryStorage();

  const getDb = () => {
    if (!dbPromise) {
      dbPromise = openDatabase();
    }
    return dbPromise;
  };

  return {
    async loadCustomItems() {
      try {
        const list = await runTx<GarmentItem[]>(
          getDb(),
          STORE_ITEMS,
          'readonly',
          (s) => s.getAll()
        );
        return list.sort((a, b) => b.createdAt - a.createdAt);
      } catch {
        return fallback.loadCustomItems();
      }
    },
    async saveCustomItem(item) {
      try {
        await runTx(getDb(), STORE_ITEMS, 'readwrite', (s) => s.put(item));
      } catch {
        await fallback.saveCustomItem(item);
      }
    },
    async deleteCustomItem(id) {
      try {
        await runTx(getDb(), STORE_ITEMS, 'readwrite', (s) => s.delete(id));
      } catch {
        await fallback.deleteCustomItem(id);
      }
    },
    async loadSavedLooks() {
      try {
        const list = await runTx<SavedLook[]>(
          getDb(),
          STORE_LOOKS,
          'readonly',
          (s) => s.getAll()
        );
        return list.sort((a, b) => b.createdAt - a.createdAt);
      } catch {
        return fallback.loadSavedLooks();
      }
    },
    async saveLook(look) {
      try {
        await runTx(getDb(), STORE_LOOKS, 'readwrite', (s) => s.put(look));
      } catch {
        await fallback.saveLook(look);
      }
    },
    async deleteLook(id) {
      try {
        await runTx(getDb(), STORE_LOOKS, 'readwrite', (s) => s.delete(id));
      } catch {
        await fallback.deleteLook(id);
      }
    },
    async loadMeta<T>(key: string) {
      try {
        const rec = await runTx<{ key: string; value: T } | undefined>(
          getDb(),
          STORE_META,
          'readonly',
          (s) => s.get(key)
        );
        return rec ? rec.value : null;
      } catch {
        return fallback.loadMeta<T>(key);
      }
    },
    async saveMeta<T>(key: string, value: T) {
      try {
        await runTx(getDb(), STORE_META, 'readwrite', (s) =>
          s.put({ key, value })
        );
      } catch {
        await fallback.saveMeta(key, value);
      }
    },
  };
}
