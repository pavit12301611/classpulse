import { openDB, type IDBPDatabase } from 'idb';
import type { ClassSnapshot } from '../types';

// Isolated IndexedDB database name (never generic defaults like keyval-store)
const DB_NAME = 'classpulse_v1_db';
const DB_VERSION = 1;
const STORE_SNAPSHOTS = 'snapshots';
const STORE_META = 'meta';

let dbPromise: Promise<IDBPDatabase | null> | null = null;
let idbBlocked = false;

export function isIdbAvailable(): boolean {
  return !idbBlocked && typeof indexedDB !== 'undefined';
}

async function getDb(): Promise<IDBPDatabase | null> {
  if (idbBlocked || typeof indexedDB === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_SNAPSHOTS)) {
          db.createObjectStore(STORE_SNAPSHOTS);
        }
        if (!db.objectStoreNames.contains(STORE_META)) {
          db.createObjectStore(STORE_META);
        }
      },
    }).catch(() => {
      idbBlocked = true;
      return null;
    });
  }
  return dbPromise;
}

export async function cacheClassSnapshot(profileId: string, classId: string, snapshot: ClassSnapshot): Promise<void> {
  const db = await getDb();
  if (!db) return;
  try {
    await db.put(STORE_SNAPSHOTS, snapshot, `cp.v1.${profileId}.${classId}`);
  } catch {
    // Storage quota full or blocked — keep app usable in-session
  }
}

export async function readCachedClassSnapshot(profileId: string, classId: string): Promise<ClassSnapshot | null> {
  const db = await getDb();
  if (!db) return null;
  try {
    const val = await db.get(STORE_SNAPSHOTS, `cp.v1.${profileId}.${classId}`);
    return (val as ClassSnapshot | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persist) {
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore
  }
  return false;
}

export async function estimateStorageQuota(): Promise<{ usageBytes: number; quotaBytes: number; tight: boolean } | null> {
  try {
    if (navigator.storage?.estimate) {
      const { usage = 0, quota = 0 } = await navigator.storage.estimate();
      return { usageBytes: usage, quotaBytes: quota, tight: quota > 0 && usage / quota > 0.85 };
    }
  } catch {
    // Ignore
  }
  return null;
}

// Clear stale unversioned cache pointers on boot
export function cleanStaleLocalPointers(): void {
  try {
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('cp.') && !k.startsWith('cp.v1.')) {
        keysToDelete.push(k);
      }
    }
    keysToDelete.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Storage blocked
  }
}

export function safeGetLocal(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetLocal(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage-blocked / private mode
  }
}

export function safeRemoveLocal(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}
