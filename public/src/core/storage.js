// Persistência local (localStorage). Nada sai do aparelho.
// Cada chave é versionada e validada na leitura; dados corrompidos não derrubam o app.

import { DEFAULT_SETTINGS } from './plan.js';
import { isValidSession } from './engine.js';

const PREFIX = 'volta:v1:';
const KEYS = { workouts: 'workouts', history: 'history', settings: 'settings', session: 'session', draft: 'draft' };

export const APP_DEFAULTS = {
  ...DEFAULT_SETTINGS,
  theme: 'dark', // dark | light | system
  sound: true,
  countdownBeeps: true,
  demos: true,
  vibration: true,
  notifications: false,
  keepAwake: true,
};

export function createStorage(backend = globalThis.localStorage) {
  const mem = new Map();
  const store = backend || {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: (k) => mem.delete(k),
  };
  let lastError = null;

  function read(key, fallback) {
    try {
      const raw = store.getItem(PREFIX + key);
      if (raw == null) return fallback;
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      store.setItem(PREFIX + key, JSON.stringify(value));
      lastError = null;
      return true;
    } catch (err) {
      lastError = err;
      return false;
    }
  }

  function remove(key) {
    try {
      store.removeItem(PREFIX + key);
    } catch {
      /* ignora */
    }
  }

  const isWorkout = (w) => w && typeof w.id === 'string' && Array.isArray(w.blocks);
  const isEntry = (h) => h && typeof h.id === 'string' && Number.isFinite(h.startedAt);

  return {
    get lastError() {
      return lastError;
    },
    getSettings() {
      const s = read(KEYS.settings, {});
      const merged = { ...APP_DEFAULTS, ...(s && typeof s === 'object' ? s : {}) };
      for (const k of ['restExercise', 'restRound', 'sideSwitch', 'lightReduction']) {
        const n = Number(merged[k]);
        merged[k] = Number.isFinite(n) && n >= 0 ? Math.min(k === 'lightReduction' ? 90 : 1800, Math.round(n)) : APP_DEFAULTS[k];
      }
      return merged;
    },
    saveSettings(s) {
      return write(KEYS.settings, s);
    },
    getWorkouts() {
      const list = read(KEYS.workouts, []);
      return Array.isArray(list) ? list.filter(isWorkout) : [];
    },
    saveWorkout(w) {
      const list = this.getWorkouts().filter((x) => x.id !== w.id);
      list.unshift({ ...w, updatedAt: Date.now() });
      return write(KEYS.workouts, list.slice(0, 100));
    },
    deleteWorkout(id) {
      return write(KEYS.workouts, this.getWorkouts().filter((x) => x.id !== id));
    },
    getHistory() {
      const list = read(KEYS.history, []);
      return Array.isArray(list) ? list.filter(isEntry) : [];
    },
    addHistory(entry) {
      const list = this.getHistory().filter((x) => x.id !== entry.id);
      list.unshift(entry);
      return write(KEYS.history, list.slice(0, 1000));
    },
    deleteHistory(id) {
      return write(KEYS.history, this.getHistory().filter((x) => x.id !== id));
    },
    getSession() {
      const s = read(KEYS.session, null);
      return isValidSession(s) ? s : null;
    },
    saveSession(s) {
      return s ? write(KEYS.session, s) : (remove(KEYS.session), true);
    },
    clearSession() {
      remove(KEYS.session);
    },
    getDraft() {
      const d = read(KEYS.draft, null);
      return d && isWorkout(d.workout) ? d : null;
    },
    saveDraft(d) {
      return d ? write(KEYS.draft, d) : (remove(KEYS.draft), true);
    },
    exportAll() {
      return { app: 'volta', version: 1, exportedAt: new Date().toISOString(), workouts: this.getWorkouts(), history: this.getHistory(), settings: this.getSettings() };
    },
    importAll(data) {
      if (!data || data.app !== 'volta') throw new Error('Arquivo não reconhecido. Use um backup exportado pelo Volta.');
      const workouts = Array.isArray(data.workouts) ? data.workouts.filter(isWorkout) : [];
      const history = Array.isArray(data.history) ? data.history.filter(isEntry) : [];
      const byId = (list) => [...new Map(list.map((x) => [x.id, x])).values()];
      write(KEYS.workouts, byId([...workouts, ...this.getWorkouts()]));
      write(KEYS.history, byId([...history, ...this.getHistory()]).sort((a, b) => b.startedAt - a.startedAt));
      return { workouts: workouts.length, history: history.length };
    },
    clearAll() {
      Object.values(KEYS).forEach(remove);
    },
  };
}
