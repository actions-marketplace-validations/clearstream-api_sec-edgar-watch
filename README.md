# SEC EDGAR Form 4 Insider & 8-K/10-K Monitor (`sec-edgar-watch`)

Zero-dependency Node.js CLI & GitHub Action to monitor official **SEC EDGAR** Form 4 insider trades, 8-K current reports, 10-K annual reports, and 10-Q quarterly filings directly from `data.sec.gov` — **zero API key required**.

## Quick Start (CLI)

```bash
# Watch NVDA and AAPL Form 4, 8-K, 10-K, 10-Q filings in the last 30 days
npx -y sec-edgar-watch NVDA AAPL

# JSON output for pipelines & AI agents (last 7 days, Form 4 only)
npx -y sec-edgar-watch NVDA TSLA MSFT --forms 4 --days 7 --json
```

## GitHub Actions Usage (Scheduled Insider & Filing Alerts)

```yaml
name: Daily SEC EDGAR Watch
on:
  schedule:
    - cron: '0 22 * * 1-5'
  workflow_dispatch:

jobs:
  sec-watch:
    runs-on: ubuntu-latest
    steps:
      - uses: clearstream-api/sec-edgar-watch@v1
        with:
          tickers: 'NVDA AAPL MSFT AMZN'
          forms: '4,8-K,10-K,10-Q'
          days: '7'
          limit: '5'
```

### Inputs

| Input | Required | Default | Description |
| --- | :---: | --- | --- |
| `tickers` | Yes | — | Space- or comma-separated tickers or CIKs (e.g. `NVDA AAPL`) |
| `forms` | No | `4,8-K,10-K,10-Q` | Comma-separated SEC form types |
| `days` | No | `7` | Lookback window in days (`0` = all recent) |
| `limit` | No | `5` | Maximum filings per ticker |
| `fail-on-match` | No | `false` | Exit non-zero when matching filings appear (for CI alerts) |

### Outputs
- `filings-count` — Total matching filings found across all tickers
- `latest-filing-date` — Most recent filing date (`YYYY-MM-DD`)
- `report-json` — Full structured JSON array of filing metadata and direct `sec.gov` URLs

---

## Need Parsed Form 4 XML Dollar Values, XBRL GAAP Ratios & RAG Markdown?

Upgrade any workflow with ClearStream's pure-HTTP Apify Actor (`65 MB` RAM, **`$2.25 / 1,000 filings`**, **`$5/mo` free Apify credit** ≈ `~2,220` free filings/month — no card required):

- **SEC EDGAR Scraper (10-K, 8-K, Form 4 XML & XBRL):** https://apify.com/clearstream/sec-edgar-filings-rag-api
- **Python CLI & 20-Actor SDK (PyPI, 0 deps):** `pip install clearstream-data` ([PyPI](https://pypi.org/project/clearstream-data/))
- **All 20 Pure-HTTP Scrapers & Cost Calculator:** https://clearstream-api.github.io/sec-edgar-form4-xbrl-api.html
