// Checks the published data files against the integrity rules before they are committed.
// Run: node scripts/validate-data.mjs   (exits 1 on any problem)
import { readJSON } from './lib.mjs';
const problems = [];
const bad = (file, msg) => problems.push(`${file}: ${msg}`);
const DT = ['live', 'delayed', 'eod', 'cached', 'demo', 'official'];
const isoOk = (s) => typeof s === 'string' && !Number.isNaN(Date.parse(s));

const m = await readJSON('market.json');
if (!m) bad('market.json', 'missing or invalid JSON');
else {
  for (const i of [...(m.indicators || []), ...(m.sectors || [])]) {
    const id = i.id || i.etf;
    if (!DT.includes(i.dataType)) bad('market.json', `${id} has no valid dataType`);
    if (i.dataType !== 'demo' && !isoOk(i.asOf)) bad('market.json', `${id} has no valid asOf`);
    if (!i.source?.name) bad('market.json', `${id} has no source`);
  }
  if ((m.sectors || []).length !== 11) bad('market.json', `expected 11 sectors, found ${(m.sectors || []).length}`);
}

const b = await readJSON('briefing.json');
if (!b) bad('briefing.json', 'missing or invalid JSON');
else {
  const demo = b.meta?.mode === 'demo';
  for (const k of ['generatedAt', 'coversFrom', 'coversTo']) if (!isoOk(b.meta?.[k])) bad('briefing.json', `meta.${k} missing or invalid`);
  if (b.meta?.kind != null && !['daily', 'week-ahead'].includes(b.meta.kind)) bad('briefing.json', `meta.kind must be "daily" or "week-ahead"`);
  if (b.meta?.kind === 'week-ahead') {
    if ((b.watchNext || []).length < 3) bad('briefing.json', 'week-ahead preview needs at least 3 watchNext events');
    for (const w of b.watchNext || []) if (!isoOk(w.when)) bad('briefing.json', `watchNext "${w.event}" has invalid when`);
  }
  const ids = new Set();
  for (const s of b.sources || []) {
    ids.add(s.id);
    if (!['primary', 'reporting', 'commentary', 'data'].includes(s.type)) bad('briefing.json', `source ${s.id} has invalid type`);
    if (!s.publisher) bad('briefing.json', `source ${s.id} has no publisher`);
    if (!demo && !s.illustrative && !/^https:\/\//.test(s.url || '')) bad('briefing.json', `source ${s.id} needs an https URL`);
    if (!demo && s.illustrative) bad('briefing.json', `source ${s.id} is illustrative in a live briefing`);
    if (s.publishedAt != null && !isoOk(s.publishedAt)) bad('briefing.json', `source ${s.id} publishedAt invalid`);
  }
  for (const t of b.takeaways || []) {
    if (!['well-supported', 'uncertain', 'disputed'].includes(t.confidence)) bad('briefing.json', `takeaway ${t.id} confidence invalid`);
    for (const k of ['reported', 'marketDid', 'relationship', 'uncertain']) if (!t[k]) bad('briefing.json', `takeaway ${t.id} missing ${k}`);
    if (!t.sources?.length) bad('briefing.json', `takeaway ${t.id} has no sources`);
    for (const s of t.sources || []) if (!ids.has(s)) bad('briefing.json', `takeaway ${t.id} cites unknown source ${s}`);
  }
  for (const [sec, items] of Object.entries(b.sectorNews || {})) for (const n of items) for (const s of n.sources || []) if (!ids.has(s)) bad('briefing.json', `sectorNews.${sec} cites unknown source ${s}`);
  const terms = new Set([...((await readJSON('../content/glossary.json'))?.terms || []), ...((await readJSON('glossary-added.json'))?.terms || [])].map((t) => t.id));
  for (const p of b.summary || []) for (const [, id] of p.matchAll(/\[\[([a-z0-9-]+)\|/g)) if (!terms.has(id)) bad('briefing.json', `unknown glossary term [[${id}]]`);
}

// Terms the daily briefing adds to the glossary
const core = new Set(((await readJSON('../content/glossary.json'))?.terms || []).map((t) => t.id));
const ga = await readJSON('glossary-added.json');
if (!ga) bad('glossary-added.json', 'missing or invalid JSON');
const seen = new Set();
for (const t of ga?.terms || []) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(t.id || '')) bad('glossary-added.json', `bad id "${t.id}"`);
  if (core.has(t.id) || seen.has(t.id)) bad('glossary-added.json', `duplicate term id ${t.id}`);
  seen.add(t.id);
  for (const k of ['term', 'short', 'long', 'example']) if (!t[k]) bad('glossary-added.json', `${t.id} missing ${k}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t.addedOn || '')) bad('glossary-added.json', `${t.id} needs addedOn as YYYY-MM-DD`);
  for (const r of t.related || []) if (!core.has(r) && !(ga.terms || []).some((x) => x.id === r)) bad('glossary-added.json', `${t.id} relates to unknown term ${r}`);
}

const q = await readJSON('quiz.json');
const allTerms = new Set([...core, ...seen]);
for (const [i, x] of (q?.questions || []).entries()) if (x.term && !allTerms.has(x.term)) bad('quiz.json', `question ${i} uses unknown term ${x.term}`);
for (const [i, x] of (q?.questions || []).entries()) if (!(x.answer >= 0 && x.answer < x.choices.length)) bad('quiz.json', `question ${i} answer index out of range`);

// Occasional "Reading the market" lessons written by the daily task
const rl = await readJSON('reading-lessons.json');
if (!rl) bad('reading-lessons.json', 'missing or invalid JSON');
const rlIds = new Set();
for (const l of rl?.lessons || []) {
  const id = l.id || '(no id)';
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(l.id || '')) bad('reading-lessons.json', `bad id "${l.id}"`);
  if (rlIds.has(l.id)) bad('reading-lessons.json', `duplicate lesson id ${l.id}`);
  rlIds.add(l.id);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(l.date || '')) bad('reading-lessons.json', `${id} needs date as YYYY-MM-DD`);
  for (const k of ['title', 'claim', 'rule']) if (!l[k]) bad('reading-lessons.json', `${id} missing ${k}`);
  if (!(l.why?.length >= 2) || l.why.some((w) => !w.point || !w.explain)) bad('reading-lessons.json', `${id} needs 2+ why items with point and explain`);
  if (!l.betterChecks?.length) bad('reading-lessons.json', `${id} needs at least one betterChecks item`);
  for (const t of l.terms || []) if (!allTerms.has(t)) bad('reading-lessons.json', `${id} uses unknown term ${t}`);
}
const rlDates = (rl?.lessons || []).map((l) => l.date);
if (new Set(rlDates).size !== rlDates.length) bad('reading-lessons.json', 'more than one lesson on the same date');

const e = await readJSON('earnings.json');
for (const r of e?.reported || []) for (const s of r.statements || []) if (!['company', 'analyst'].includes(s.kind)) bad('earnings.json', `${r.ticker} statement kind must be company or analyst`);

if (problems.length) { console.error(problems.map((p) => '✗ ' + p).join('\n')); process.exit(1); }
console.log('✓ data files pass integrity checks');
