import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_USER_AGENT,
  normalizeCik,
  buildFilingUrl,
  parseTickerMap,
  extractRecentFilings,
  watchTicker,
} from '../src/watch.mjs';

test('DEFAULT_USER_AGENT follows SEC EDGAR email contact requirement', () => {
  assert.match(DEFAULT_USER_AGENT, /\S+@\S+\.\S+/);
});

test('normalizeCik zero-pads numeric strings and rejects empty input', () => {
  assert.equal(normalizeCik(1045810), '0001045810');
  assert.equal(normalizeCik('0000320193'), '0000320193');
  assert.throws(() => normalizeCik('abc'), /Invalid CIK/);
});

test('buildFilingUrl constructs direct SEC Archives filing URLs', () => {
  assert.equal(
    buildFilingUrl('0001045810', '0001045810-26-000123', 'form4.xml'),
    'https://www.sec.gov/Archives/edgar/data/1045810/000104581026000123/form4.xml'
  );
  assert.equal(
    buildFilingUrl('0001045810', '0001045810-26-000123', ''),
    'https://www.sec.gov/Archives/edgar/data/1045810/000104581026000123/0001045810-26-000123-index.htm'
  );
});

test('parseTickerMap maps ticker symbols case-insensitively to 10-digit CIKs', () => {
  const map = parseTickerMap({
    '0': { cik_str: 1045810, ticker: 'nvda', title: 'NVIDIA CORP' },
    '1': { cik_str: 320193, ticker: 'AAPL', title: 'Apple Inc.' },
  });
  assert.equal(map.get('NVDA')?.cik10, '0001045810');
  assert.equal(map.get('AAPL')?.title, 'Apple Inc.');
});

test('extractRecentFilings filters by form type, day window, and limit', () => {
  const sample = {
    cik: '1045810',
    name: 'NVIDIA CORP',
    tickers: ['NVDA'],
    sicDescription: 'SEMICONDUCTORS',
    filings: {
      recent: {
        form: ['4', 'S-8', '8-K', '10-K'],
        filingDate: ['2026-12-11', '2026-12-10', '2026-12-05', '2026-02-20'],
        reportDate: ['2026-12-10', '', '2026-12-05', '2026-01-31'],
        accessionNumber: ['0001045810-26-000101', '0001045810-26-000100', '0001045810-26-000099', '0001045810-26-000010'],
        primaryDocument: ['f4.xml', 's8.htm', 'f8k.htm', 'f10k.htm'],
        primaryDocDescription: ['FORM 4', 'S-8', '8-K', '10-K'],
        items: [[], [], ['2.02'], []],
      },
    },
  };
  const nowMs = Date.parse('2026-12-13T00:00:00Z');
  const out = extractRecentFilings(sample, { forms: ['4', '8-K', '10-K'], days: 30, limit: 5, nowMs });
  assert.equal(out.filings.length, 2);
  assert.equal(out.filings[0].form, '4');
  assert.equal(out.filings[1].form, '8-K');
  assert.deepEqual(out.filings[1].items, ['2.02']);
});

test('watchTicker resolves ticker via mocked SEC fetch', async () => {
  const tickerMap = parseTickerMap({ '0': { cik_str: 320193, ticker: 'AAPL', title: 'Apple Inc.' } });
  const fakeFetch = async (url) => {
    assert.equal(url, 'https://data.sec.gov/submissions/CIK0000320193.json');
    return {
      ok: true,
      json: async () => ({
        cik: '320193',
        name: 'Apple Inc.',
        tickers: ['AAPL'],
        filings: {
          recent: {
            form: ['4'],
            filingDate: ['2026-12-12'],
            reportDate: ['2026-12-11'],
            accessionNumber: ['0000320193-26-000050'],
            primaryDocument: ['doc4.xml'],
            primaryDocDescription: ['FORM 4'],
            items: [[]],
          },
        },
      }),
    };
  };
  const res = await watchTicker('aapl', {
    tickerMap,
    fetchImpl: fakeFetch,
    days: 14,
    nowMs: Date.parse('2026-12-13T00:00:00Z'),
  });
  assert.equal(res.cik, '0000320193');
  assert.equal(res.filings.length, 1);
  assert.match(res.filings[0].url, /Archives\/edgar\/data\/320193\/000032019326000050\/doc4\.xml$/);
});
