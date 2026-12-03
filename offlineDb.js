/**
 * IndexedDB storage helper for TravelMind AI offline itineraries.
 */

const DB_NAME = 'travelmind_offline_db';
const DB_VERSION = 1;
const STORE_NAME = 'trips';

function openDatabase() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('IndexedDB is not supported in this browser.'));
      return;
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('savedAt', 'savedAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Failed to open IndexedDB.'));
  });
}

function generateId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `trip_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export async function saveTrip({ formData, travelPlan, notes = '' }) {
  const db = await openDatabase();
  const now = new Date().toISOString();
  const record = {
    id: generateId(),
    title: travelPlan?.title || `Trip to ${formData?.destination || 'Destination'}`,
    destination: travelPlan?.destination || formData?.destination || 'Unknown',
    startDate: formData?.startDate || '',
    endDate: formData?.endDate || '',
    days: travelPlan?.days || formData?.days || 1,
    travelers: travelPlan?.travelers || formData?.travelers || 1,
    budget: travelPlan?.totalBudget || formData?.budget || 0,
    notes,
    formData,
    travelPlan,
    savedAt: now,
    updatedAt: now
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(record);
    tx.oncomplete = () => resolve(record);
    tx.onerror = () => reject(tx.error || new Error('Failed to save trip.'));
  });
}

export async function getAllTrips() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).getAll();
    request.onsuccess = () => {
      const trips = Array.isArray(request.result) ? request.result : [];
      trips.sort((a, b) => new Date(b.savedAt) - new Date(a.savedAt));
      resolve(trips);
    };
    request.onerror = () => reject(request.error || new Error('Failed to load saved trips.'));
  });
}

export async function getTrip(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const request = tx.objectStore(STORE_NAME).get(id);
    request.onsuccess = () => resolve(request.result || null);
    request.onerror = () => reject(request.error || new Error('Failed to load trip.'));
  });
}

export async function updateTrip(id, updates) {
  const db = await openDatabase();
  const existing = await getTrip(id);
  if (!existing) {
    throw new Error('Saved trip not found.');
  }

  const updated = {
    ...existing,
    ...updates,
    travelPlan: {
      ...existing.travelPlan,
      ...(updates.title ? { title: updates.title } : {})
    },
    updatedAt: new Date().toISOString()
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(updated);
    tx.oncomplete = () => resolve(updated);
    tx.onerror = () => reject(tx.error || new Error('Failed to update saved trip.'));
  });
}

export async function deleteTrip(id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error || new Error('Failed to delete saved trip.'));
  });
}
