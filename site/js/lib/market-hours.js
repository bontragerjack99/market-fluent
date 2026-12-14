// NYSE regular-session status. Holiday list from NYSE's published calendar;
// verify each year at https://www.nyse.com/markets/hours-calendars
const HOLIDAYS = {
  '2026-01-01': "New Year's Day", '2026-01-19': 'Martin Luther King Jr. Day', '2026-02-16': "Washington's Birthday",
  '2026-04-03': 'Good Friday', '2026-05-25': 'Memorial Day', '2026-06-19': 'Juneteenth', '2026-07-03': 'Independence Day (observed)',
  '2026-09-07': 'Labor Day', '2026-11-26': 'Thanksgiving Day', '2026-12-25': 'Christmas Day',
  '2027-01-01': "New Year's Day", '2027-01-18': 'Martin Luther King Jr. Day', '2027-02-15': "Washington's Birthday",
  '2027-03-26': 'Good Friday', '2027-05-31': 'Memorial Day', '2027-06-18': 'Juneteenth (observed)', '2027-07-05': 'Independence Day (observed)',
  '2027-09-06': 'Labor Day', '2027-11-25': 'Thanksgiving Day', '2027-12-24': 'Christmas Day (observed)',
};
const EARLY_CLOSE = { '2026-11-27': 13, '2026-12-24': 13, '2027-11-26': 13 };

function etParts(d) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short',
  }).formatToParts(d).map((x) => [x.type, x.value]));
  return { ymd: `${p.year}-${p.month}-${p.day}`, mins: +p.hour * 60 + +p.minute, wd: p.weekday };
}

export function marketStatus(now = new Date()) {
  const { ymd, mins, wd } = etParts(now);
  const closeH = EARLY_CLOSE[ymd] || 16;
  const holiday = HOLIDAYS[ymd];
  const weekend = wd === 'Sat' || wd === 'Sun';
  const known = ymd.slice(0, 4) <= '2027';
  if (weekend) return { state: 'closed', label: 'U.S. markets closed for the weekend', detail: "Prices shown are from the last trading day's close. Crypto trades all weekend; stocks and most bonds do not." };
  if (holiday) return { state: 'closed', label: `U.S. stock markets closed: ${holiday}`, detail: "Prices shown are from the last trading day's close." };
  const note = known ? '' : ' Holiday calendar not loaded for this year; check nyse.com.';
  if (mins < 4 * 60) return { state: 'closed', label: 'U.S. markets closed overnight', detail: 'Regular trading runs 9:30 a.m. to 4:00 p.m. Eastern.' + note };
  if (mins < 9 * 60 + 30) return { state: 'pre', label: 'Pre-market session', detail: 'The regular session opens at 9:30 a.m. Eastern. Pre-market prices are thinly traded and can change at the open.' + note };
  if (mins < closeH * 60) return { state: 'open', label: EARLY_CLOSE[ymd] ? 'U.S. markets open (early close 1:00 p.m. ET)' : 'U.S. markets open', detail: 'Free data on this site is end-of-day or delayed, so it will not show intraday moves.' + note };
  if (mins < 20 * 60) return { state: 'after', label: 'After-hours session', detail: 'The regular session closed. After-hours prices are thinly traded.' + note };
  return { state: 'closed', label: 'U.S. markets closed for the day', detail: 'Regular trading runs 9:30 a.m. to 4:00 p.m. Eastern.' + note };
}
