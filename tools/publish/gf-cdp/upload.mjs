// Drive the Greasy Fork "new version" form in a browser that is already logged in.
// Usage: node upload.mjs <file.user.js> <scriptId> [changelog] [--dry]
//        node upload.mjs --check <scriptId>

import fs from 'fs';
import { connect, sleep } from './cdp.mjs';
import { loadSession, saveSession, hasSnapshot } from './session.mjs';

const args = process.argv.slice(2);
const dry = args.includes('--dry');
const check = args.includes('--check');
const snapshot = args.includes('--snapshot');
const rest = args.filter((a) => !a.startsWith('--'));
const bare = check || snapshot;
const scriptId = bare ? rest[0] : rest[1];
const file = bare ? null : rest[0];
const changelog = bare ? '' : (rest[2] || '');

if (!scriptId) {
  console.error('usage: node upload.mjs <file.user.js> <scriptId> [changelog] [--dry]');
  process.exit(2);
}

const formUrl = `https://greasyfork.org/zh-CN/scripts/${scriptId}/versions/new`;

function log(...a) { console.log(...a); }

const browser = await connect({ url: 'greasyfork.org' });

try {
  // Re-inject the saved session cookie (Chromium does not persist it).
  if (hasSnapshot()) {
    const ok = await loadSession(browser);
    log('session snapshot injected:', ok);
  }

  // Who are we?
  await browser.goto('https://greasyfork.org/zh-CN/');
  await sleep(800);
  const who = await browser.evaluate(`(function(){
    var t = document.body.innerText;
    var a = document.querySelector('a[href*="/users/"]');
    return JSON.stringify({ signedIn: !/登录|Sign in/.test(t.slice(0, 400)) && !!a, header: t.replace(/\\s+/g,' ').slice(0,120) });
  })()`);
  log('state:', who);

  if (check) {
    log(JSON.parse(who).signedIn ? 'SIGNED-IN' : 'NOT-SIGNED-IN');
    process.exit(0);
  }

  if (snapshot) {
    if (!JSON.parse(who).signedIn) { console.error('NOT_SIGNED_IN'); process.exit(3); }
    const ok = await saveSession(browser);
    log(ok ? 'SESSION SAVED' : 'SESSION SAVE FAILED');
    process.exit(ok ? 0 : 4);
  }

  if (!JSON.parse(who).signedIn) {
    console.error('NOT_SIGNED_IN: log in to Greasy Fork in this browser window first');
    process.exit(3);
  }

  const code = fs.readFileSync(file, 'utf8');
  const before = await browser.goto(formUrl);
  log('form:', before);

  await browser.waitFor(
    `!!document.querySelector('#script_version_code, textarea[name="script_version[code]"]')`,
    30000,
    'code textarea'
  );

  const sel = `(document.querySelector('#script_version_code, textarea[name="script_version[code]"]'))`;
  await browser.evaluate(`${sel}.value = '';`);

  const CHUNK = 20000;
  for (let i = 0; i < code.length; i += CHUNK) {
    const part = JSON.stringify(code.slice(i, i + CHUNK));
    await browser.evaluate(`${sel}.value += ${part};`);
  }
  if (changelog) {
    await browser.evaluate(
      `(function(){var c=document.querySelector('#script_version_changelog, textarea[name="script_version[changelog]"]'); if(c) c.value = ${JSON.stringify(changelog)};})()`
    );
  }

  const filled = await browser.evaluate(`${sel}.value.length`);
  log('filled chars:', filled, 'file chars:', code.length);
  if (Number(filled) !== code.length) throw new Error('textarea length mismatch');

  const version = (code.match(/@version\s+(\S+)/) || [])[1];
  log('version in file:', version);

  if (dry) {
    log('DRY RUN: form filled, not submitted');
    process.exit(0);
  }

  await browser.evaluate(
    `(function(){var f=document.querySelector('#new_script_version'); if(!f) throw new Error('form gone');
      // 表单里另有「添加本地化附加信息」等 button[type=submit]，必须点真正的提交按钮 input[name=commit]
      var b=f.querySelector('input[name=commit]') || f.querySelector('input[type=submit]');
      if(b) b.click(); else f.submit(); return 'clicked ' + (b ? (b.name || b.type) : 'form');})()`
  );

  // Wait for the redirect after submit.
  let landed = '';
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    landed = await browser.evaluate('location.href');
    if (!landed.includes('/versions/new')) break;
  }
  log('after submit:', landed);
  const bodyText = await browser.evaluate(`document.body.innerText.replace(/\\s+/g,' ').slice(0,300)`);
  log('page text:', bodyText);

  const saved = await saveSession(browser);
  log('session snapshot saved:', saved);
} finally {
  browser.close();
}
