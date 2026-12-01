// Keep the Greasy Fork session alive across browser restarts.
// Chromium stores `_greasyfork_session` as a session cookie (is_persistent=0),
// so it disappears whenever the browser closes. We snapshot the value once and
// re-inject it on every run.
import fs from 'fs';
import os from 'os';
import path from 'path';

const STORE = path.join(os.homedir(), '.gf-edge-session.json');

export function hasSnapshot() {
  return fs.existsSync(STORE);
}

export async function saveSession(browser) {
  await browser.send('Network.enable');
  const { cookies } = await browser.send('Network.getAllCookies');
  const sess = cookies.find((c) => c.name === '_greasyfork_session' && /greasyfork/.test(c.domain));
  if (!sess) return false;
  const data = { value: sess.value, domain: sess.domain, path: sess.path || '/', savedAt: new Date().toISOString() };
  fs.writeFileSync(STORE, JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.chmodSync(STORE, 0o600);
  return true;
}

export async function loadSession(browser) {
  if (!hasSnapshot()) return false;
  const data = JSON.parse(fs.readFileSync(STORE, 'utf8'));
  if (!data.value) return false;
  await browser.send('Network.enable');
  const r = await browser.send('Network.setCookie', {
    name: '_greasyfork_session',
    value: data.value,
    domain: data.domain || '.greasyfork.org',
    path: data.path || '/',
    secure: true,
    httpOnly: true,
    sameSite: 'Lax',
    expires: Math.floor(Date.now() / 1000) + 86400 * 300,
  });
  return !!r.success;
}
