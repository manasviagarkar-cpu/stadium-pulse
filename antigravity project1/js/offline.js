// ============================================
// THE STADIUM PULSE — Offline Cache (IndexedDB)
// ============================================

const DB_NAME = 'StadiumPulseCache';
const DB_VERSION = 1;

function openDB() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('seats'))    db.createObjectStore('seats',    { keyPath: 'key' });
            if (!db.objectStoreNames.contains('crowd'))    db.createObjectStore('crowd',    { keyPath: 'id' });
            if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings', { keyPath: 'key' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function dbPut(storeName, data) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readwrite');
        const st = tx.objectStore(storeName);
        st.put(data);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
    });
}

async function dbGet(storeName, key) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const st = tx.objectStore(storeName);
        const req = st.get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

async function dbGetAll(storeName) {
    const db = await openDB();
    return new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

export class OfflineCache {
    constructor() {
        this.isOnline = navigator.onLine;
        this._bindNetworkEvents();
        this.onStatusChange = null;   // callback(isOnline)
    }

    get online() { return this.isOnline; }

    async cacheSeatMap(seatMapEntries) {
        for (const [key, val] of seatMapEntries) {
            await dbPut('seats', {
                key,
                section: val.section,
                row: val.row,
                seatNum: val.seatNum,
                px: val.pos.x, py: val.pos.y, pz: val.pos.z,
            });
        }
    }

    async getCachedSeat(key) {
        return dbGet('seats', key);
    }

    async cacheCrowdLevels(levels) {
        for (const [id, level] of Object.entries(levels)) {
            await dbPut('crowd', { id, level, ts: Date.now() });
        }
    }

    async getCachedCrowd() {
        return dbGetAll('crowd');
    }

    async saveSetting(key, value) {
        await dbPut('settings', { key, value });
    }

    async getSetting(key) {
        const r = await dbGet('settings', key);
        return r?.value;
    }

    _bindNetworkEvents() {
        window.addEventListener('online',  () => this._setStatus(true));
        window.addEventListener('offline', () => this._setStatus(false));
    }

    _setStatus(online) {
        this.isOnline = online;
        if (this.onStatusChange) this.onStatusChange(online);
    }
}

/** Register the service worker */
export async function registerSW() {
    if ('serviceWorker' in navigator) {
        try {
            await navigator.serviceWorker.register('./sw.js');
            console.log('[SW] registered');
        } catch (e) {
            console.warn('[SW] registration failed', e);
        }
    }
}
