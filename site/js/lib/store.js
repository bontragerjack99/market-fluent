// Local-only persistence. Nothing leaves the device.
const KEY = 'mf.v1';
const blank = () => ({ watch: [], journal: [], quiz: {}, lessons: {} });
let state;
function load() {
  if (state) return state;
  try { state = { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { state = blank(); }
  return state;
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ } }
const listeners = new Set();
const emit = () => listeners.forEach((f) => f(state));
export const onChange = (f) => (listeners.add(f), () => listeners.delete(f));

export const watch = {
  all: () => load().watch,
  has: (kind, id) => load().watch.some((w) => w.kind === kind && w.id === id),
  toggle(kind, id, label) {
    const s = load();
    const i = s.watch.findIndex((w) => w.kind === kind && w.id === id);
    if (i >= 0) s.watch.splice(i, 1); else s.watch.unshift({ kind, id, label, addedAt: new Date().toISOString() });
    save(); emit();
    return i < 0;
  },
};
export const journal = {
  all: () => load().journal,
  add(text, context) {
    const s = load();
    s.journal.unshift({ id: crypto.randomUUID?.() || String(Date.now()), text, context, at: new Date().toISOString() });
    save(); emit();
  },
  remove(id) { const s = load(); s.journal = s.journal.filter((j) => j.id !== id); save(); emit(); },
};
export const quiz = {
  get: (key) => load().quiz[key],
  set(key, v) { load().quiz[key] = v; save(); emit(); },
};
export const lessons = {
  done: (id) => !!load().lessons[id],
  mark(id) { load().lessons[id] = new Date().toISOString(); save(); emit(); },
};
export function exportAll() { return JSON.stringify(load(), null, 2); }
