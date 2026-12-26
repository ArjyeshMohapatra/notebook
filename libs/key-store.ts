
const DB_NAME = "cryptnotes_keystore";
const STORE_NAME = "keys";

const keyIdFor = (userId: string) => `master_key:${userId}`;

function openKeyDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);

    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

// Save the CryptoKey.
export async function saveMasterKey(
  userId: string,
  key: CryptoKey
): Promise<void> {
  const db = await openKeyDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");

    tx.objectStore(STORE_NAME).put(key, keyIdFor(userId));

    tx.oncomplete = () => {
      db.close();
      resolve();
    };

    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };

    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}

// Retrieve the CryptoKey.
export async function loadMasterKey(
  userId: string
): Promise<CryptoKey | null> {
  const db = await openKeyDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).get(keyIdFor(userId));

    request.onsuccess = () => resolve((request.result as CryptoKey) ?? null);

    request.onerror = () => reject(request.error);

    tx.oncomplete = () => db.close();
    tx.onerror = () => db.close();
  });
}

// Delete only the specified user's key.
export async function clearMasterKey(userId: string): Promise<void> {
  const db = await openKeyDb();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");

    tx.objectStore(STORE_NAME).delete(keyIdFor(userId));

    tx.oncomplete = () => {
      db.close();
      resolve();
    };

    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };

    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
  });
}
