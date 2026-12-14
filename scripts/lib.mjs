import { readFile, writeFile } from 'node:fs/promises';
export const DATA = new URL('../site/data/', import.meta.url);
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function readJSON(name) { try { return JSON.parse(await readFile(new URL(name, DATA), 'utf8')); } catch { return null; } }
export async function writeJSON(name, obj) { await writeFile(new URL(name, DATA), JSON.stringify(obj, null, 1) + '\n'); }
export async function getJSON(url, { retries = 2 } = {}) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': 'market-fluent-data-bot' } });
      if (r.status === 429 && i < retries) { await sleep(15000 * (i + 1)); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { if (i >= retries) throw e; await sleep(3000 * (i + 1)); }
  }
}
// "2026-12-11" -> ISO timestamp for 4:00 p.m. New York time that day (handles DST).
export function nyClose(ymd, hour = 16) {
  const guess = new Date(`${ymd}T${String(hour).padStart(2, '0')}:00:00Z`);
  const ny = new Date(guess.toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const utc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }));
  return new Date(guess.getTime() + (utc - ny)).toISOString();
}
export const redact = (s, ...keys) => keys.filter(Boolean).reduce((a, k) => a.split(k).join('***'), String(s));
