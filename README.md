# Market Fluent

A personal, phone-first market-education app. Each day it shows a sourced briefing on the previous 24 hours, a market dashboard with all 11 sectors, earnings, and short lessons with a knowledge check. It installs on a phone as a PWA and costs nothing to run.

## What's in phase 1

- **Today**: a timestamped briefing. Each takeaway separates what the source reported, what the market did, the possible link, and what remains uncertain, with a confidence level, counterpoints, and typed sources (primary, reporting, commentary). Jargon expands inline. Market-hours, weekend, and holiday status.
- **Markets**: indexes, Treasury yields, the 2s10s spread, the dollar, oil, gold, VIX, each with its as-of time, data type, unit, and source. All 11 GICS sectors versus the S&P 500 over 1D / 1W / 1M / 3M, breadth (sectors beating the index, equal-weight vs cap-weight), and rule-based notes on what the evidence may suggest, what it cannot establish, and other interpretations. Each sector has a page with what it includes, drivers, risks, and catalysts.
- **Earnings**: upcoming reports with BMO/AMC timing, recent reports with company-reported figures vs consensus (source named), guidance changes, market reaction with its window, statements labeled by speaker, risks, questions, and document links.
- **Learn**: daily knowledge check, five "Teach me this" lessons with worked examples and quick checks, a 47-term glossary, a watchlist (terms, companies, sectors, topics), and a learning journal. Saved items live only on the device.
- Offline support, light and dark themes, keyboard navigation, reduced-motion support, and loading, empty, and error states.

Later phases (stress meter, rates and oil connections, AI supply chain, analysis views, research ideas, what changed since yesterday, events calendar, portfolio sandbox) plug into the route table in `site/js/app.js`. Daily briefings are archived to `site/data/archive/` so "what changed" has history to compare.

## Run it

No build step and no dependencies.

```bash
node tests/serve.mjs 8080      # then open http://localhost:8080
```

Tests (Playwright, phone and desktop sizes, light and dark):

```bash
npx playwright install chromium   # once
node tests/smoke.mjs              # screenshots land in tests/screenshots/
node scripts/validate-data.mjs    # data integrity rules
```

## Data

| Mode | What you see |
|---|---|
| Demo (default) | Illustrative numbers, fictional companies, and a sample briefing, all labeled Demo. |
| Live | FRED + Alpha Vantage + Finnhub numbers refreshed by GitHub Actions; the written briefing from a daily Claude scheduled task. |

Free API keys (add as GitHub repository secrets; see `.env.example`): `FRED_API_KEY`, `ALPHAVANTAGE_API_KEY`, `FINNHUB_API_KEY`. Field-by-field sources, cadence, time zones, and fallbacks are in [docs/DATA_SOURCES.md](docs/DATA_SOURCES.md). The briefing task's prompt is in [docs/DAILY_BRIEFING_TASK.md](docs/DAILY_BRIEFING_TASK.md).

## Deploy (GitHub Pages)

1. Settings > Pages > Source: **GitHub Actions**. `.github/workflows/pages.yml` publishes `site/`.
2. Add the three API keys as repository secrets.
3. `.github/workflows/daily-data.yml` refreshes data twice on weekdays (plus Saturday morning) and redeploys. The Claude briefing task runs Tue–Sat at 7:40 a.m. ET recapping the prior close, and Monday with a week-ahead preview.
4. On your phone, open the Pages URL and use Share > Add to Home Screen (iPhone) or Install app (Android).

## Limitations

- Free sources are end-of-day: no intraday prices. Russell 2000 and gold use ETF proxies (IWM, GLD), labeled as such.
- International stocks and crypto appear in the written briefing only.
- Consensus estimates come from Finnhub and can differ from other providers.
- The briefing is drafted by an AI model from public sources with links. It can make mistakes; check primary sources for anything important.
- For education only. No personalized advice, recommendations, or price targets.
