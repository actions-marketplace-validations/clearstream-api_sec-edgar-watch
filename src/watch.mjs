export const DEFAULT_USER_AGENT =
  process.env.SEC_USER_AGENT || 'ClearStreamSecEdgarWatch/1.0 (contact@clearstream.api)';
const TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';

let tickerCache = null;

export function normalizeCik(cik) {
  const digits = String(cik ?? '').replace(/\D/g, '');
  if (!digits) throw new Error(`Invalid CIK: ${cik}`);
  return digits.padStart(10, '0');
}

export function buildFilingUrl(cik10, accessionNumber, primaryDocument) {
  const cikInt = String(Number(cik10));
  const accClean = String(accessionNumber || '').replace(/-/g, '');
  if (!accClean) return `https://www.sec.gov/edgar/browse/?CIK=${cik10}`;
  if (primaryDocument) {
    return `https://www.sec.gov/Archives/edgar/data/${cikInt}/${accClean}/${primaryDocument}`;
  }
  return `https://www.sec.gov/Archives/edgar/data/${cikInt}/${accClean}/${accessionNumber}-index.htm`;
}

export function parseTickerMap(rawJson) {
  const byTicker = new Map();
  const entries = Array.isArray(rawJson) ? rawJson : Object.values(rawJson || {});
  for (const row of entries) {
    if (!row || !row.ticker || row.cik_str == null) continue;
    const sym = String(row.ticker).trim().toUpperCase();
    byTicker.set(sym, {
      ticker: sym,
      cik10: normalizeCik(row.cik_str),
      title: String(row.title || sym),
    });
  }
  return byTicker;
}

export async function loadTickerMap({ fetchImpl = fetch, userAgent = DEFAULT_USER_AGENT, bypassCache = false } = {}) {
  if (tickerCache && !bypassCache) return tickerCache;
  const res = await fetchImpl(TICKERS_URL, {
    headers: { 'User-Agent': userAgent, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`SEC ticker index HTTP ${res.status}`);
  const map = parseTickerMap(await res.json());
  if (!bypassCache) tickerCache = map;
  return map;
}

export function extractRecentFilings(submissionJson, {
  ticker = '',
  forms = ['4', '8-K', '10-K', '10-Q'],
  days = 30,
  limit = 10,
  nowMs = Date.now(),
} = {}) {
  const cik10 = normalizeCik(submissionJson?.cik || '0');
  const companyName = String(submissionJson?.name || ticker || cik10);
  const recent = submissionJson?.filings?.recent || {};
  const formList = recent.form || [];
  const filingDates = recent.filingDate || [];
  const reportDates = recent.reportDate || [];
  const accessions = recent.accessionNumber || [];
  const primaryDocs = recent.primaryDocument || [];
  const descriptions = recent.primaryDocDescription || [];
  const itemsList = recent.items || [];

  const wanted = new Set(
    (forms || []).map((f) => String(f).trim().toUpperCase()).filter(Boolean)
  );
  const cutoffMs = days > 0 ? nowMs - days * 86400 * 1000 : 0;

  const matched = [];
  for (let i = 0; i < formList.length; i += 1) {
    const form = String(formList[i] || '').trim().toUpperCase();
    if (wanted.size > 0 && !wanted.has(form)) continue;
    const filingDate = String(filingDates[i] || '');
    if (cutoffMs > 0 && filingDate) {
      const ts = Date.parse(`${filingDate}T00:00:00Z`);
      if (Number.isFinite(ts) && ts < cutoffMs) continue;
    }
    const accessionNumber = String(accessions[i] || '');
    const primaryDocument = String(primaryDocs[i] || '');
    const rawItems = itemsList[i];
    const items = Array.isArray(rawItems) ? rawItems.filter(Boolean) : [];
    matched.push({
      ticker: ticker || (submissionJson?.tickers?.[0] ?? ''),
      companyName,
      cik: cik10,
      form,
      filingDate,
      reportDate: String(reportDates[i] || ''),
      accessionNumber,
      description: String(descriptions[i] || ''),
      items,
      url: buildFilingUrl(cik10, accessionNumber, primaryDocument),
    });
    if (matched.length >= limit) break;
  }
  return {
    ticker: ticker || (submissionJson?.tickers?.[0] ?? ''),
    companyName,
    cik: cik10,
    sicDescription: String(submissionJson?.sicDescription || ''),
    filings: matched,
  };
}

export async function watchTicker(tickerOrCik, {
  forms = ['4', '8-K', '10-K', '10-Q'],
  days = 30,
  limit = 10,
  userAgent = DEFAULT_USER_AGENT,
  fetchImpl = fetch,
  tickerMap = null,
  nowMs = Date.now(),
} = {}) {
  const raw = String(tickerOrCik || '').trim();
  if (!raw) throw new Error('Ticker or CIK is required');

  let cik10;
  let resolvedTicker = raw.toUpperCase();
  if (/^\d{1,10}$/.test(raw)) {
    cik10 = normalizeCik(raw);
    resolvedTicker = '';
  } else {
    const map = tickerMap || await loadTickerMap({ fetchImpl, userAgent });
    const hit = map.get(resolvedTicker);
    if (!hit) throw new Error(`Ticker not found in SEC EDGAR index: ${resolvedTicker}`);
    cik10 = hit.cik10;
  }

  const subUrl = `https://data.sec.gov/submissions/CIK${cik10}.json`;
  const res = await fetchImpl(subUrl, {
    headers: { 'User-Agent': userAgent, Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`SEC submissions HTTP ${res.status} for ${raw} (CIK ${cik10})`);
  const json = await res.json();
  return extractRecentFilings(json, {
    ticker: resolvedTicker,
    forms,
    days,
    limit,
    nowMs,
  });
}

export async function watchMultiple(targets, options = {}) {
  const tickerMap = options.tickerMap || await loadTickerMap({
    fetchImpl: options.fetchImpl || fetch,
    userAgent: options.userAgent || DEFAULT_USER_AGENT,
  });
  const results = [];
  for (let i = 0; i < targets.length; i += 1) {
    if (i > 0 && !options.noDelay) {
      await new Promise((r) => setTimeout(r, 150));
    }
    results.push(await watchTicker(targets[i], { ...options, tickerMap }));
  }
  return results;
}
