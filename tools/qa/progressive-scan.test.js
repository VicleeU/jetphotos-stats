#!/usr/bin/env node
// Unit checks for the progressive base scan (baseScan / enterDashboard / runBaseScan in dashboard.html).
// The orchestration block is extracted and driven with stubbed fetchAllStats + DOM.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..', '..');
const html = fs.readFileSync(path.join(root, 'engine', 'dashboard.html'), 'utf8');
const start = html.indexOf('/* ---------- progressive base scan');
const end = html.indexOf('async function init() {');
if (start < 0 || end < start) {
  console.error('progressive scan block not found in engine/dashboard.html');
  process.exit(1);
}
const block = html.slice(start, end);

function makeHarness() {
  const timers = [];
  let nextTimer = 1;
  const calls = { enter: 0, rebuild: 0, renderHero: 0, fillSelects: 0, apply: 0, applyKeepShown: 0, updateStrip: 0, bootError: 0, toast: [], loadOfficial: 0, loadBadge: 0, loadCat: [], saveCache: 0, spotInit: 0 };
  let onPageCb = null;
  let resolveScan = null, rejectScan = null;
  const fetchCalls = [];
  const bootEl = { classList: { added: [], add(c) { this.added.push(c); } } };
  const els = { fSort: { value: '' }, boot: bootEl };

  const sandbox = {
    BASE: [], PHOTOS: [{ id: 1, uploaded: '2025-01-02' }], PHOTOGRAPHER: {}, detailCount: 0, phInfoDone: true, firstRender: true, cookieGuardLast: null,
    state: { sort: '' },
    fmt: (n) => String(n),
    tt: (zh) => zh,
    toast: (m) => calls.toast.push(m),
    bootError: (m) => { calls.bootError++; sandbox._lastBootError = m; },
    parsePhotographer: () => ({ name: '' }),
    saveCache: () => calls.saveCache++,
    syncClassificationCache: () => {},
    rebuild: () => calls.rebuild++,
    renderHero: () => calls.renderHero++,
    fillSelects: () => calls.fillSelects++,
    apply: () => calls.apply++,
    applyKeepShown: () => calls.applyKeepShown++,
    updateStrip: () => calls.updateStrip++,
    spotInit: () => calls.spotInit++,
    loadPhotographerInfo: () => {},
    loadOfficialClassification: () => calls.loadOfficial++,
    loadBadgeCategories: () => calls.loadBadge++,
    loadPhotoCategory: (v) => calls.loadCat.push(v),
    probeCoverFromIframe: () => Promise.resolve(''),
    $: (id) => els[id] || { value: '', classList: { add() {} } },
    document: { body: { classList: { added: [], add(c) { this.added.push(c); } } } },
    setTimeout: (fn, ms) => { const id = nextTimer++; timers.push({ id, fn, ms }); return id; },
    clearTimeout: (id) => { const i = timers.findIndex((t) => t.id === id); if (i >= 0) timers.splice(i, 1); },
    fetchAllStats: (onPage, startPage, seedRows) => {
      fetchCalls.push({ startPage, seedRows });
      onPageCb = onPage;
      return new Promise((res, rej) => { resolveScan = res; rejectScan = rej; });
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(block, sandbox);
  return {
    sandbox, calls, timers, fetchCalls, bootEl,
    page(n, pg, rows, htmlStr) { onPageCb(n, pg, rows, htmlStr || ''); },
    resolveScan(rows) { resolveScan({ rows, html: '' }); },
    rejectScan(err) { rejectScan(err); },
    flushTimers() { const t = timers.splice(0); t.forEach((x) => x.fn()); return t.length; },
  };
}

const tick = () => new Promise((r) => setImmediate(r));
let fail = 0;
function check(desc, cond) {
  if (!cond) fail++;
  console.log((cond ? 'ok  ' : 'FAIL') + ' ' + desc);
}

async function main() {
  // ---- scenario 1: progressive enter + throttled refresh + finish ----
  {
    const h = makeHarness();
    h.sandbox.baseScan = { pages: 0, loaded: 0, err: '', entered: false, firstHtml: '', rows: [] };
    const p = h.sandbox.runBaseScan(1, null);
    check('fetchAllStats called with page 1 and no seed', h.fetchCalls.length === 1 && h.fetchCalls[0].startPage === 1 && h.fetchCalls[0].seedRows === null);
    const r1 = [{ id: 1, uploaded: '2025-01-02' }, { id: 2, uploaded: '2025-01-01' }];
    h.page(2, 1, r1, '<html>p1</html>');
    check('page 1 enters UI immediately', h.sandbox.baseScan.entered === true && h.calls.enter === 0 && h.calls.apply === 1 && h.calls.rebuild === 1 && h.calls.renderHero === 1);
    check('boot screen hidden on enter', h.bootEl.classList.added.includes('hidden') && h.sandbox.document.body.classList.added.includes('settled'));
    check('sort set to uploaded_desc', h.sandbox.state.sort === 'uploaded_desc' && h.sandbox.$('fSort').value === 'uploaded_desc');
    check('BASE holds first page rows', h.sandbox.BASE.length === 2);
    check('firstRender turned off', h.sandbox.firstRender === false);

    const r2 = r1.concat([{ id: 3, uploaded: '2024-12-30' }]);
    h.page(3, 2, r2, '');
    check('page 2 schedules a throttled refresh (no immediate render)', h.calls.applyKeepShown === 0 && h.timers.length === 1 && h.sandbox.baseScan.loaded === 3);
    h.page(4, 3, r2.concat([{ id: 4 }]), '');
    check('page 3 coalesces into the same timer', h.timers.length === 1);
    h.flushTimers();
    check('timer fires: one refresh render for 2-3 pages', h.calls.applyKeepShown === 1 && h.calls.rebuild === 2 && h.sandbox.BASE.length === 4);
    h.resolveScan(r2.concat([{ id: 4 }]));
    await p; await tick();
    check('finish clears baseScan and finalizes', h.sandbox.baseScan === null && h.calls.loadOfficial === 1 && h.calls.loadBadge === 1 && h.calls.loadCat.join(',') === '128,64');
    check('finish renders final state + toast', h.calls.applyKeepShown === 2 && h.calls.toast.some((m) => /全部载入/.test(m)));
    check('resumeBaseScan is a no-op after finish', (() => { const n = h.fetchCalls.length; h.sandbox.resumeBaseScan(); return h.fetchCalls.length === n; })());
  }

  // ---- scenario 2: error after UI entered -> keep data, allow resume ----
  {
    const h = makeHarness();
    h.sandbox.baseScan = { pages: 0, loaded: 0, err: '', entered: false, firstHtml: '', rows: [] };
    const p = h.sandbox.runBaseScan(1, null);
    const r1 = [{ id: 1 }, { id: 2 }];
    h.page(2, 1, r1, '<html>p1</html>');
    h.rejectScan({ retry: true, code: 503 });
    await p; await tick();
    check('mid-scan error keeps baseScan with err flag', !!h.sandbox.baseScan && h.sandbox.baseScan.err === '503' && h.sandbox.baseScan.loaded === 2);
    check('mid-scan error does not call bootError', h.calls.bootError === 0);
    check('mid-scan error shows toast with resume hint', h.calls.toast.some((m) => /中断/.test(m) && /继续补抓/.test(m)));
    check('strip updated into error state', h.calls.updateStrip >= 2);
    // resume from next page
    h.sandbox.resumeBaseScan();
    check('resume starts from page 2 with seed rows', h.fetchCalls.length === 2 && h.fetchCalls[1].startPage === 2 && h.fetchCalls[1].seedRows.length === 2);
    h.page(3, 2, r1.concat([{ id: 3 }]), '');
    h.flushTimers();
    h.resolveScan(r1.concat([{ id: 3 }]));
    await tick(); await tick();
    check('resume finish clears baseScan', h.sandbox.baseScan === null && h.sandbox.BASE.length === 3);
    check('resume finish unlocks official classification', h.calls.loadOfficial === 1);
  }

  // ---- scenario 3: failure before any page -> classic boot error ----
  {
    const h = makeHarness();
    h.sandbox.baseScan = { pages: 0, loaded: 0, err: '', entered: false, firstHtml: '', rows: [] };
    const p = h.sandbox.runBaseScan(1, null);
    h.rejectScan({ retry: true, code: 403 });
    await p; await tick();
    check('pre-enter error calls bootError', h.calls.bootError === 1 && h.sandbox.baseScan === null);
  }

  // ---- scenario 4: empty result on page 1 -> boot error, never enters ----
  {
    const h = makeHarness();
    h.sandbox.baseScan = { pages: 0, loaded: 0, err: '', entered: false, firstHtml: '', rows: [] };
    const p = h.sandbox.runBaseScan(1, null);
    h.page(0, 1, [], '<html></html>');
    h.resolveScan([]);
    await p; await tick();
    check('empty list calls bootError and stays on boot screen', h.calls.bootError === 1 && h.calls.enter === 0 && h.sandbox.baseScan === null && !h.bootEl.classList.added.includes('hidden'));
  }

  // ---- scenario 5: cookie-overflow before enter keeps original message ----
  {
    const h = makeHarness();
    h.sandbox.baseScan = { pages: 0, loaded: 0, err: '', entered: false, firstHtml: '', rows: [] };
    const p = h.sandbox.runBaseScan(1, null);
    h.rejectScan({ retry: false, code: 'cookie-overflow' });
    await p; await tick();
    check('cookie-overflow before enter shows cookie guidance', h.calls.bootError === 1 && /Cookie/.test(h.sandbox._lastBootError || ''));
  }

  if (fail) { console.error(fail + ' check(s) failed'); process.exit(1); }
  console.log('all progressive-scan tests passed');
}

main().catch((e) => { console.error(e); process.exit(1); });
