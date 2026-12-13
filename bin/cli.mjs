#!/usr/bin/env node
import { watchMultiple } from '../src/watch.mjs';

function parseArgs(argv) {
  const targets = [];
  let forms = ['4', '8-K', '10-K', '10-Q'];
  let days = 30;
  let limit = 5;
  let json = false;
  let failOnMatch = false;
  let userAgent = '';

  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--json') json = true;
    else if (a === '--fail-on-match') failOnMatch = true;
    else if (a === '--forms' && argv[i + 1]) {
      forms = argv[++i].split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
    } else if (a === '--days' && argv[i + 1]) {
      days = Number(argv[++i]);
    } else if (a === '--limit' && argv[i + 1]) {
      limit = Number(argv[++i]);
    } else if (a === '--user-agent' && argv[i + 1]) {
      userAgent = argv[++i];
    } else if (a === '-h' || a === '--help') {
      console.log(`sec-edgar-watch — Zero-dependency SEC EDGAR Form 4, 8-K, 10-K & 10-Q monitor

Usage:
  npx sec-edgar-watch NVDA AAPL [options]

Options:
  --forms <list>       Comma-separated forms (default: 4,8-K,10-K,10-Q)
  --days <n>           Lookback window in days, 0 = all recent (default: 30)
  --limit <n>          Max filings per ticker (default: 5)
  --json               Output machine-readable JSON
  --fail-on-match      Exit code 1 if any matching filings are found (CI alert gate)
  --user-agent <str>   Custom SEC-compliant User-Agent header

Scale to Form 4 XML insider dollar totals, XBRL GAAP ratios & RAG Markdown ($2.25/1k, $5/mo free):
  https://apify.com/clearstream/sec-edgar-filings-rag-api`);
      process.exit(0);
    } else if (!a.startsWith('-')) {
      targets.push(...a.split(',').map((s) => s.trim()).filter(Boolean));
    }
  }
  return { targets, forms, days, limit, json, failOnMatch, userAgent };
}

const opts = parseArgs(process.argv.slice(2));
if (opts.targets.length === 0) {
  console.error('Usage: npx sec-edgar-watch <TICKER|CIK...> [--forms 4,8-K,10-K] [--days 30] [--limit 5] [--json]');
  process.exit(2);
}

try {
  const results = await watchMultiple(opts.targets, {
    forms: opts.forms,
    days: opts.days,
    limit: opts.limit,
    ...(opts.userAgent ? { userAgent: opts.userAgent } : {}),
  });

  const totalFilings = results.reduce((sum, r) => sum + r.filings.length, 0);

  if (opts.json) {
    console.log(JSON.stringify({ totalFilings, results }, null, 2));
  } else {
    for (const r of results) {
      console.log(`\n=== SEC EDGAR Filings: ${r.ticker || r.cik} — ${r.companyName} (CIK ${r.cik}) ===`);
      if (r.filings.length === 0) {
        console.log(`  No matching filings (${opts.forms.join(', ')}) in the last ${opts.days} days.`);
      } else {
        for (const f of r.filings) {
          const desc = f.description ? ` — ${f.description}` : '';
          console.log(`  [${f.filingDate}] Form ${f.form.padEnd(5)} ${f.accessionNumber}${desc}`);
          console.log(`    ${f.url}`);
        }
      }
    }
    console.log('\n--- Full Form 4 XML Insider Dollar Values, XBRL Ratios & RAG Markdown ($2.25/1k, $5/mo free) ---');
    console.log('SEC EDGAR RAG API:  https://apify.com/clearstream/sec-edgar-filings-rag-api');
    console.log('Python CLI (PyPI):  pip install clearstream-data');
    console.log('All 20 Scrapers:    https://clearstream-api.github.io/sec-edgar-form4-xbrl-api.html');
  }

  if (opts.failOnMatch && totalFilings > 0) {
    process.exit(1);
  }
} catch (err) {
  console.error(`Error: ${err.message}`);
  process.exit(1);
}
