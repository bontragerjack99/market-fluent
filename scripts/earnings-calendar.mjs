// Sorts Finnhub calendar rows into the lists the app shows. Kept separate from the fetch so it can be tested offline.
export const MIN_REV = 1e9;
export const ymd = (d) => d.toISOString().slice(0, 10);
export const daysFrom = (now, n) => new Date(+now + n * 864e5);

export function splitCalendar(rows, now = new Date()) {
  const today = ymd(now), recent = ymd(daysFrom(now, -2));
  const large = rows.filter((r) => Math.max(r.revenueEstimate || 0, r.revenueActual || 0) >= MIN_REV);
  const byDate = (a, b) => a.date.localeCompare(b.date);
  return {
    reported: large.filter((r) => r.epsActual != null && r.date <= today && r.date >= recent),
    upcoming: large.filter((r) => r.epsActual == null && r.date >= today).sort(byDate),
    // The listed day passed with no results: usually the provider had the wrong date (Paychex, December 2026).
    unconfirmed: large.filter((r) => r.epsActual == null && r.date < today).sort(byDate),
  };
}
