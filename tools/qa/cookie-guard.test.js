#!/usr/bin/env node
// Unit checks for the dashboard cookie guard (extracted from dashboard.html, mocked cookie jar).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.resolve(__dirname, '..', '..');
const html = fs.readFileSync(path.join(root, 'engine', 'dashboard.html'), 'utf8');
const start = html.indexOf('var COOKIE_JUNK_RE');
const end = html.indexOf('/* ---------- network layer');
if (start < 0 || end < start) {
  console.error('cookie guard block not found in engine/dashboard.html');
  process.exit(1);
}
const guardBlock = html.slice(start, end);

function createDoc(loc, initial) {
  const jar = (initial || []).map((c) => ({ domain: '', path: '/', ...c }));
  const host = loc.hostname.toLowerCase();
  const doc = { location: loc };
  Object.defineProperty(doc, 'cookie', {
    get() {
      return jar
        .filter((c) => (loc.pathname || '/').indexOf(c.path) === 0)
        .map((c) => c.name + '=' + c.value)
        .join('; ');
    },
    set(raw) {
      const parts = String(raw).split(';');
      const first = parts.shift() || '';
      const eq = first.indexOf('=');
      if (eq < 1) return;
      const name = first.slice(0, eq).trim();
      const value = first.slice(eq + 1).trim();
      let domain = '';
      let cookiePath = '/';
      let expired = false;
      for (const p of parts) {
        const kv = p.trim().split('=');
        const k = String(kv[0] || '').toLowerCase();
        const v = kv.slice(1).join('=');
        if (k === 'domain') domain = String(v || '').replace(/^\./, '').toLowerCase();
        else if (k === 'path') cookiePath = v || '/';
        else if (k === 'max-age' && Number(v) <= 0) expired = true;
        else if (k === 'expires' && Date.parse(v) < Date.now()) expired = true;
      }
      if (domain && !(host === domain || host.endsWith('.' + domain))) return;
      const idx = jar.findIndex((c) => c.name === name && c.domain === domain && c.path === cookiePath);
      if (expired) {
        if (idx >= 0) jar.splice(idx, 1);
        return;
      }
      if (idx >= 0) jar[idx].value = value;
      else jar.push({ name, value, domain, path: cookiePath });
    }
  });
  doc._jar = jar;
  return doc;
}

function loadGuard(doc, parentDoc) {
  const win = { document: doc, location: doc.location };
  win.parent = parentDoc ? { document: parentDoc, location: parentDoc.location } : win;
  const ctx = { document: doc, location: doc.location, window: win, Date, TextEncoder };
  vm.createContext(ctx);
  vm.runInContext(
    guardBlock +
      '\n;globalThis.__api = { cookieGuardClean, cookieGuardSweep, cookieGuardEvict, cookieGuardList };',
    ctx
  );
  return ctx.__api;
}

let failed = 0;
function check(name, cond, extra) {
  if (cond) console.log('OK   ' + name);
  else {
    failed++;
    console.error('FAIL ' + name + (extra ? ' — ' + extra : ''));
  }
}

// 1) srcdoc iframe (about:) routes through the same-origin parent document.
{
  const parentLoc = { protocol: 'https:', hostname: 'www.jetphotos.com', pathname: '/photographer/123' };
  const parent = createDoc(parentLoc, [
    { name: 'JPSESSID', value: 'session', domain: 'jetphotos.com' },
    { name: 'cf_clearance', value: 'clear', domain: '' },
    { name: '_gd1700000000_33acrossId', value: 'junk1', domain: 'jetphotos.com' },
    { name: '_gd1700000001_33acrossId', value: 'junk2', domain: '' },
    { name: '_fbp', value: 'fb', domain: 'jetphotos.com' },
    { name: 'site_pref', value: 'dark', domain: 'jetphotos.com' }
  ]);
  const child = createDoc({ protocol: 'about:', hostname: '', pathname: 'about:srcdoc' }, []);
  const api = loadGuard(child, parent);
  const res = api.cookieGuardClean();
  check('srcdoc uses parent cookie jar', res.ok && res.removed === 3, JSON.stringify(res));
  const names = parent._jar.map((c) => c.name).sort();
  check('junk cookies removed from parent jar', names.join(',') === 'JPSESSID,cf_clearance,site_pref', names.join(','));
  check('protected cookies kept', names.includes('JPSESSID') && names.includes('cf_clearance'));
  check('non-junk site cookie kept', names.includes('site_pref'));
}

// 2) Degraded visible-cookie budget: evict largest non-protected first, never the whitelist.
{
  const loc = { protocol: 'https:', hostname: 'www.jetphotos.com', pathname: '/photographer/123' };
  const doc = createDoc(loc, [
    { name: 'JPSESSID', value: 's' },
    { name: 'cf_clearance', value: 'c' },
    { name: 'bigA', value: 'a'.repeat(4000) },
    { name: 'bigB', value: 'b'.repeat(2500) },
    { name: 'smallC', value: 'c' }
  ]);
  const api = loadGuard(doc, null);
  const res = api.cookieGuardClean();
  check('budget eviction removes over-budget cookie', res.ok && res.removed === 1, JSON.stringify(res));
  check('visible bytes back under budget', res.bytes <= 6144, 'bytes=' + res.bytes);
  const names = doc._jar.map((c) => c.name);
  check('largest non-protected cookie evicted first', !names.includes('bigA') && names.includes('bigB'), names.join(','));
  check('whitelist survives budget eviction', names.includes('JPSESSID') && names.includes('cf_clearance'));
}

// 3) No usable document (standalone file://): report failure instead of throwing.
{
  const doc = createDoc({ protocol: 'file:', hostname: '', pathname: '/tmp/dashboard.html' }, []);
  const api = loadGuard(doc, null);
  const res = api.cookieGuardClean();
  check('no http document degrades safely', res.ok === false && res.removed === 0, JSON.stringify(res));
}

// 4) Suspicious text: 400 classifier must not treat generic 400 pages as cookie overflow.
check('400 classifier only matches nginx cookie-overflow text', html.indexOf('Request Header Or Cookie Too Large|400 Bad Request') < 0);
check('desktop-only wording removed from engine', html.indexOf('主程序会自动清理') < 0);
check('desktop contract error text kept', html.indexOf('统计台本地 Cookie 已超出') >= 0);

if (failed) {
  console.error('\n' + failed + ' check(s) failed');
  process.exit(1);
}
console.log('\nall cookie guard checks passed');
