# Data sources and integrity rules

Every number in the app carries `asOf`, `dataType`, and `source`. The UI labels each value:

| Label | `dataType` | Meaning | Flagged stale after |
|---|---|---|---|
| Live | `live` | Real-time | 30 minutes (not used: no free real-time source) |
| Delayed | `delayed` | Provider delay, usually 15+ min | 1 day |
| Close | `eod` | Official end-of-day value | 4 calendar days (covers weekends and holidays) |
| Official | `official` | Government or central bank release | 10 days |
| Cached | `cached` | Latest fetch failed; last good value kept with its original as-of time | 4 days |
| Demo | `demo` | Illustrative value, not real data | always labeled |

If a whole file stops refreshing (older than 40 hours) or a refresh fails, the app shows a warning with the last successful update time. Nothing is silently replaced.

## Fields

| Field | Source | Series / endpoint | Cadence | Time zone | Fallback |
|---|---|---|---|---|---|
| S&P 500 | Alpha Vantage | `SPY` ETF close (same day); FRED `SP500` index level shown alongside, which posts a day late | Daily close (evening run) | ET | Cached |
| Nasdaq Composite, Dow | FRED | `NASDAQCOM`, `DJIA` | Daily close, usually posted the same evening | Close = 4:00 p.m. ET | Last good value, labeled Cached |
| 10-year, 2-year Treasury yields, 2s10s spread | U.S. Treasury daily par yield curve CSV (no key) | `10 Yr`, `2 Yr` | Same day, after the close | ET | FRED `DGS10`, `DGS2`, `T10Y2Y` (a day later), then Cached |
| U.S. dollar | FRED | `DTWEXBGS` (broad trade-weighted index) | Daily, posted weekly | ET | Cached |
| WTI crude | FRED (EIA) | `DCOILWTICO` | Daily, can lag several days | ET | Cached |
| VIX | Cboe daily history CSV (no key) | `VIX_History.csv` | Same day | ET | FRED `VIXCLS` (a day later), then Cached |
| Russell 2000 | Alpha Vantage | `IWM` ETF, labeled as a proxy | Daily close (evening run) | ET | Cached |
| Gold | Alpha Vantage | `GLD` ETF, labeled as a proxy | Daily close | ET | Cached |
| 11 sector returns (1D/1W/1M/3M) | Alpha Vantage | `XLK XLF XLV XLY XLP XLE XLI XLB XLU XLRE XLC` | Daily close | ET | Cached |
| S&P 500 and equal-weight benchmark returns | Alpha Vantage | `SPY`, `RSP` | Daily close | ET | Cached |
| Earnings calendar, EPS and revenue estimates and actuals | Finnhub | `/calendar/earnings` (revenue estimate ≥ $1B) | Twice daily | Dates in ET; BMO/AMC from provider | Last good file, marked failed |
| Company names | Finnhub | `/stock/profile2` | Twice daily | n/a | Ticker shown |
| Briefing, takeaways, sector news, quiz | Daily Claude task (web research) | `briefing.json`, `quiz.json` | Daily ~6:30 a.m. ET | Shown in your local time | Previous briefing, with a warning |
| Earnings details (guidance, margins, statements, links) | Daily Claude task from releases and SEC EDGAR | `earnings-notes.json` | Daily | ET | Calendar numbers only |

For each value the refresh keeps the freshest real reading across sources and runs, so a morning run never replaces a newer evening value with an older one. Every tile shows the session date it comes from.

Returns are price-only (no dividends). Sector returns use trading-day lookbacks: 1D = 1, 1W = 5, 1M = 21, 3M = 63 sessions.

## Rate limits

- Alpha Vantage free: 25 requests/day. The evening run uses 15 (13 s apart). The morning run skips it.
- Finnhub free: 60/minute. Calls are spaced 1.1 s apart.
- FRED: generous; calls spaced 0.6 s apart.
- All fetches retry on 429 and network errors with backoff. API keys are redacted from logs.

## Known gaps

- No free source offers real-time index levels, spot gold, or Brent; the app uses end-of-day values and ETF proxies, labeled as such.
- International equities and crypto are covered only in the written briefing (from reporting), not as dashboard numbers.
- Consensus estimates vary by provider; the app names its source and never invents one.
