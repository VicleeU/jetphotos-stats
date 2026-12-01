// Minimal CDP client over the WebSocket that Chromium exposes on --remote-debugging-port.
// No dependencies. Node 22+ (global fetch + WebSocket).

const ENDPOINT = process.env.CDP_ENDPOINT || 'http://127.0.0.1:9222';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function targets() {
  const res = await fetch(ENDPOINT + '/json/list');
  return res.json();
}

export async function connect(opts = {}) {
  const list = await targets();
  const pages = list.filter((t) => t.type === 'page');
  let page = opts.url ? pages.find((t) => t.url.includes(opts.url)) : pages[0];
  if (!page) page = pages[0];
  if (!page) throw new Error('no page target found on ' + ENDPOINT);

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('WebSocket open timeout')), 10000);
    ws.addEventListener('open', () => { clearTimeout(t); resolve(); }, { once: true });
    ws.addEventListener('error', () => { clearTimeout(t); reject(new Error('WebSocket error')); }, { once: true });
  });

  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  });

  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          reject(new Error(method + ' timed out'));
        }
      }, 60000);
    });

  const api = {
    send,
    close: () => ws.close(),
    async evaluate(expression) {
      const r = await send('Runtime.evaluate', {
        expression,
        returnByValue: true,
        awaitPromise: true,
        userGesture: true,
      });
      if (r.exceptionDetails) {
        throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
      }
      return r.result.value;
    },
    async goto(url, timeoutMs = 45000) {
      await send('Page.enable').catch(() => {});
      await send('Page.navigate', { url });
      const started = Date.now();
      while (Date.now() - started < timeoutMs) {
        await sleep(400);
        let state = '';
        try {
          state = await api.evaluate('document.readyState + "|" + location.href');
        } catch (e) { continue; }
        if (state.startsWith('complete')) return state.split('|')[1];
      }
      throw new Error('navigation timeout: ' + url);
    },
    async waitFor(expression, timeoutMs = 30000, label = '') {
      const started = Date.now();
      while (Date.now() - started < timeoutMs) {
        let v;
        try { v = await api.evaluate(expression); } catch (e) { v = null; }
        if (v) return v;
        await sleep(300);
      }
      throw new Error('timed out waiting for ' + (label || expression));
    },
  };
  return api;
}
