// Local-only persistence. Nothing leaves the device.
const KEY = 'mf.v1';
const blank = () => ({ watch: [], journal: [], quiz: {}, lessons: {}, review: {}, predictions: [] });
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
// Spaced review (Leitner boxes). A missed quiz term comes back tomorrow; each correct
// recall pushes the next review further out.
const INTERVALS = [1, 3, 7, 14, 30];
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return localDay(d); };
export const review = {
  all: () => load().review,
  due: () => Object.entries(load().review).filter(([, r]) => !r.retired && r.due <= localDay()).map(([id, r]) => ({ id, ...r })),
  upcoming: () => Object.entries(load().review).filter(([, r]) => !r.retired && r.due > localDay()).map(([id, r]) => ({ id, ...r })),
  missed(id) {
    if (!id) return;
    const s = load();
    s.review[id] = { box: 0, due: addDays(1), misses: (s.review[id]?.misses || 0) + 1, added: s.review[id]?.added || localDay() };
    save(); emit();
  },
  grade(id, knew) {
    const s = load(); const r = s.review[id]; if (!r) return;
    if (knew) { r.box += 1; if (r.box >= INTERVALS.length) r.retired = localDay(); else r.due = addDays(INTERVALS[r.box]); }
    else { r.box = 0; r.due = addDays(1); r.misses = (r.misses || 0) + 1; }
    r.last = localDay(); save(); emit();
  },
};

// Prediction log: a call written before reading the briefing, checked a week later.
export const predictions = {
  all: () => load().predictions,
  add(p) {
    const s = load();
    s.predictions.unshift({ id: crypto.randomUUID?.() || String(Date.now()), made: new Date().toISOString(), checkOn: addDays(p.days || 7), ...p });
    save(); emit();
  },
  due: () => load().predictions.filter((p) => !p.outcome && p.checkOn <= localDay()),
  resolve(id, outcome, lesson, endValue) {
    const p = load().predictions.find((x) => x.id === id); if (!p) return;
    Object.assign(p, { outcome, lesson, endValue, resolvedAt: new Date().toISOString() }); save(); emit();
  },
  remove(id) { const s = load(); s.predictions = s.predictions.filter((p) => p.id !== id); save(); emit(); },
};

export function exportAll() { return JSON.stringify(load(), null, 2); }
