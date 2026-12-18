#!/usr/bin/env node
// Unit checks for the acceptance-ratio value extraction (loadAcceptRatio in dashboard.html).
// The parsing core is extracted and run against mocked fetchDoc responses.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..', '..');
const html = fs.readFileSync(path.join(root, 'engine', 'dashboard.html'), 'utf8');
const start = html.indexOf('async function loadAcceptRatio');
const end = html.indexOf('function loadPhotographerInfo');
if (start < 0 || end < start) {
  console.error('loadAcceptRatio block not found in engine/dashboard.html');
  process.exit(1);
}
const fnSrc = html.slice(start, end);

function makeCtx(fetchResult) {
  const state = { saved: null, rendered: 0, retries: 0 };
  const sandbox = {
    ID: '406006',
    PHOTOGRAPHER: { acceptRatio: '93.00%' },
    PHOTOS: [{ id: 1 }],
    fetchDoc: async (url) => {
      state.url = url;
      const r = fetchResult;
      if (r && r.throw) throw r.throw;
      return r.body;
    },
    saveCache: () => { state.saved = 1; },
    renderHero: () => { state.rendered++; },
    setTimeout: (fn) => { state.retries++; },
  };
  vm.createContext(sandbox);
  vm.runInContext(fnSrc + '\n;globalThis.__run = loadAcceptRatio;', sandbox);
  return { sandbox, state, run: (arg) => sandbox.__run(arg) };
}

async function main() {
  const cases = [
    // [desc, fetchResult, expected acceptRatio, expectSave]
    ['bare number JSON 93.04', { body: '93.04' }, '93.04%', true],
    ['bare number 1 decimal', { body: '88.5' }, '88.50%', true],
    ['integer 100', { body: '100' }, '100.00%', true],
    ['object {ratio: 93.04}', { body: JSON.stringify({ ratio: 93.04 }) }, '93.04%', true],
    ['object {value: 91.2, x: 5}', { body: JSON.stringify({ value: 91.2, x: 5 }) }, '91.20%', true],
    ['object fallback numeric {n: 90.1}', { body: JSON.stringify({ n: 90.1 }) }, '90.10%', true],
    ['plain text 93.04', { body: '93.04' }, '93.04%', true],
    ['same value → no save', { body: '93.00' }, '93.00%', false],
    ['403 anonymous → keep old', { throw: { retry: true, code: 403 } }, '93.00%', false],
    ['garbage → keep old', { body: '{"error":"nope"}' }, '93.00%', false],
    ['out of range 150 → keep old', { body: '150' }, '93.00%', false],
  ];
  let fail = 0;
  for (const [desc, res, expected, expectSave] of cases) {
    const { sandbox, state, run } = makeCtx(res);
    await run(0);
    await new Promise((r) => setImmediate(r));
    const got = sandbox.PHOTOGRAPHER.acceptRatio;
    const saved = !!state.saved;
    const ok = got === expected && saved === expectSave;
    if (!ok) fail++;
    console.log((ok ? 'ok  ' : 'FAIL') + ' ' + desc + ' → ' + got + ' saved=' + saved + (ok ? '' : ' (expected ' + expected + ' saved=' + expectSave + ')'));
  }
  // retry only when attempt < 1 and error has retry flag
  const { state: st2, run: run2 } = makeCtx({ throw: { retry: true, code: 500 } });
  await run2(0);
  const retried = st2.retries === 1;
  console.log((retried ? 'ok  ' : 'FAIL') + ' retryable error schedules one retry');
  if (!retried) fail++;
  const { state: st3, run: run3 } = makeCtx({ throw: { retry: false, code: 'cf-blocked' } });
  await run3(0);
  const noretry = st3.retries === 0;
  console.log((noretry ? 'ok  ' : 'FAIL') + ' non-retryable error does not retry');
  if (!noretry) fail++;

  if (fail) { console.error(fail + ' case(s) failed'); process.exit(1); }
  console.log('all acceptance-ratio tests passed');
}

main().catch((e) => { console.error(e); process.exit(1); });
