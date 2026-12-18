(function () {
'use strict';
var JP_PAGE = (typeof unsafeWindow !== 'undefined' && unsafeWindow) ||
              (typeof wrappedJSObject !== 'undefined' && wrappedJSObject) || window;
if (JP_PAGE.__JP_STATS_MODE__ !== 'bookmarklet') JP_PAGE.__JP_STATS_MODE__ = 'userscript';
if (/(^|\.)flightradar24\.com$/i.test(location.hostname)) { initFR24Companion(); return; }
function statsPageAllowed() {
  if (JP_PAGE.__JP_STATS_MODE__ === 'bookmarklet') return true;
  var host = location.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'jetphotos.com') return false;
  var p = location.pathname.replace(/\/+$/, '');
  if (/(^|\/)(addphotos?|upload\w*|submit)(\/|$)/i.test(p)) return false;
  if (/^\/members\/(?:queue|showphotoinfo)(?:\.php)?/i.test(p)) return false;
  return true;
}
if (!statsPageAllowed()) return;
if (JP_PAGE.__JP_STATS__) { if (JP_PAGE.__JP_OPEN_PANEL) JP_PAGE.__JP_OPEN_PANEL(); return; }
JP_PAGE.__JP_STATS__ = true;

var DASH_HTML = __DASH_HTML__;
var VERSION = '1.0.0';

function detectId() {
  var m = location.pathname.match(/\/photographer\/(\d+)/);
  if (m) return m[1];
  m = (location.search || '').match(/[?&]photog_id=(\d+)/);
  if (m) return m[1];
  var links = document.querySelectorAll('a[href*="/photographer/"]');
  for (var i = 0; i < links.length; i++) {
    var mm = (links[i].getAttribute('href') || '').match(/\/photographer\/(\d+)/);
    if (mm) return mm[1];
  }
  return '';
}
/* 登录态自检：新版 JetPhotos 头部导航在登录后会带登录用户自己的主页链接
   （/photographer/<id>）；匿名头部只有「Log in」，没有摄影师链接，不会误判。 */
function detectSelfId() {
  var scope = document.querySelector('header') || document.querySelector('[role="banner"]');
  if (!scope) return '';
  var a = scope.querySelector('a[href*="/photographer/"]');
  var m = a ? (a.getAttribute('href') || '').match(/\/photographer\/(\d+)/) : null;
  return m ? m[1] : '';
}
/* 兜底：/settings 需登录（匿名会被重定向到 /login），登录态下从页面 HTML 抓自己的主页链接 */
function fetchSelfId() {
  return fetch('/settings', { credentials: 'include', redirect: 'follow' }).then(function (r) {
    if (!r.ok || /\/login(\?|$)/.test(r.url || '')) return '';
    return r.text().then(function (html) {
      var m = html.match(/href="\/photographer\/(\d+)"/);
      return m ? m[1] : '';
    });
  }).catch(function () { return ''; });
}
function parseInput(s) {
  s = (s || '').trim();
  var m = s.match(/photographer\/(\d+)/) || s.match(/photog_id=(\d+)/) || s.match(/^(\d{2,9})$/);
  return m ? m[1] : null;
}
function themeName() {
  try {
    var t = localStorage.getItem('jpstats.theme');
    if (t === 'green' || t === 'fr24' || t === 'yellow') return t;
  } catch (e) {}
  return 'yellow';
}
function applyTheme() {
  var cls = 'jpst-' + themeName();
  if (pill) { pill.classList.remove('jpst-yellow', 'jpst-green', 'jpst-fr24'); pill.classList.add(cls); }
  if (panel) { panel.classList.remove('jpst-yellow', 'jpst-green', 'jpst-fr24'); panel.classList.add(cls); }
}

var css = '' +
'.jpst-pill,.jpst-panel,.jpst-panel *,.jpst-ov{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif;box-sizing:border-box}' +
'.jpst-pill{position:fixed;right:18px;bottom:84px;z-index:2147483640;display:flex;align-items:center;gap:9px;padding:11px 18px;border-radius:26px;border:1px solid rgba(var(--jpa-rgb,245,197,24),.4);background:linear-gradient(160deg,#171a1e,#141619);color:#f2f3ef;font-size:13.5px;font-weight:600;letter-spacing:.03em;cursor:grab;touch-action:none;user-select:none;box-shadow:0 8px 28px #000a,0 0 18px rgba(var(--jpa-rgb,245,197,24),.13);transition:transform .2s,box-shadow .2s}.jpst-pill:active{cursor:grabbing}' +
'.jpst-pill:hover{transform:translateY(-2px);box-shadow:0 12px 32px #000c,0 0 26px rgba(var(--jpa-rgb,245,197,24),.25)}' +
'.jpst-pill .jpst-dot{width:8px;height:8px;border-radius:50%;background:var(--jpa,#f5c518);box-shadow:0 0 9px var(--jpa,#f5c518);animation:jpst-blink 2.4s infinite}' +
'@keyframes jpst-blink{0%,100%{opacity:1}50%{opacity:.3}}' +
'.jpst-panel{--jpa:#f5c518;--jpa-rgb:245,197,24;position:fixed;right:18px;bottom:76px;z-index:2147483641;width:330px;max-width:calc(100vw - 36px);border-radius:16px;border:1px solid #3a4148;background:linear-gradient(180deg,#171a1e,#141619);box-shadow:0 24px 60px #000d;padding:18px;color:#f2f3ef;animation:jpst-pop .22s cubic-bezier(.2,.9,.3,1.2)}' +
'@keyframes jpst-pop{from{transform:translateY(10px) scale(.97);opacity:0}}' +
'.jpst-panel h3{margin:0 0 2px;padding-right:34px;font-size:16px;font-weight:700;display:flex;align-items:center;gap:8px}' +
'.jpst-panel h3 .jpst-v{margin-left:auto;font-size:9.5px;font-weight:500;color:var(--jpa);background:rgba(var(--jpa-rgb),.06);border:1px solid rgba(var(--jpa-rgb),.25);border-radius:9px;padding:1px 7px;font-family:ui-monospace,Menlo,monospace;white-space:nowrap}' +
'.jpst-panel .jpst-sub{font-size:11.5px;color:#a5aca6;margin:0 0 12px}' +
'.jpst-panel input{width:100%;background:#16181b;border:1px solid #272c32;color:#f2f3ef;border-radius:9px;padding:10px 12px;font-size:13.5px;outline:none}' +
'.jpst-panel input:focus{border-color:rgba(var(--jpa-rgb),.4)}' +
'.jpst-panel .jpst-err{font-size:11.5px;margin-top:7px;min-height:15px}' +
'.jpst-panel .jpst-err.ok{color:var(--jpa)}' +
'.jpst-panel .jpst-err.bad{color:#ff6b8a}' +
'.jpst-panel .jpst-go{width:100%;margin-top:9px;padding:11px;border-radius:10px;border:1px solid var(--jpa);background:rgba(var(--jpa-rgb),.06);color:var(--jpa);font-size:14px;font-weight:700;cursor:pointer;transition:background .2s,border-color .2s}' +
'.jpst-panel .jpst-go:hover{background:rgba(var(--jpa-rgb),.14);border-color:var(--jpa)}' +
'.jpst-panel .jpst-note{margin-top:11px;font-size:10.5px;color:#6d746f;line-height:1.6}' +
'.jpst-panel .jpst-x{position:absolute;top:10px;right:12px;background:none;border:none;color:#6d746f;font-size:15px;cursor:pointer;padding:4px}' +
'.jpst-panel .jpst-x:hover{color:#f2f3ef}' +
'.jpst-pill.jpst-green,.jpst-panel.jpst-green{--jpa:#d3f36b;--jpa-rgb:211,243,107}' +
'.jpst-fr24.jpst-pill{background:#24282c;border-color:#f5c518;color:#f5c518;box-shadow:0 10px 26px #0007,0 0 0 1px rgba(245,197,24,.25)}' +
'.jpst-fr24.jpst-pill:hover{background:#2c3136;box-shadow:0 14px 30px #0008,0 0 0 1px rgba(245,197,24,.55)}' +
'.jpst-fr24.jpst-pill .jpst-dot{background:#f5c518;box-shadow:0 0 0 3px rgba(245,197,24,.22)}' +
'.jpst-fr24.jpst-panel{background:#fff;border-color:#d7dbe0;color:#1b1f23;padding:0 18px 18px}' +
'.jpst-fr24.jpst-panel h3{margin:0 -18px 12px;padding:14px 42px 14px 18px;background:#24282c;color:#f5c518;border-radius:15px 15px 0 0;font-size:15px}' +
'.jpst-fr24.jpst-panel h3 .jpst-v{color:#e9edf0;background:#ffffff12;border-color:#ffffff2e}' +
'.jpst-fr24.jpst-panel .jpst-sub{color:#4a525a}' +
'.jpst-fr24.jpst-panel input{background:#fff;border-color:#d7dbe0;color:#1b1f23}' +
'.jpst-fr24.jpst-panel input:focus{border-color:#f5c518}' +
'.jpst-fr24.jpst-panel .jpst-go{background:#f5c518;border-color:#f5c518;color:#1b1f23}' +
'.jpst-fr24.jpst-panel .jpst-go:hover{background:#ffd83d;border-color:#ffd83d}' +
'.jpst-fr24.jpst-panel .jpst-note{color:#7d858e}' +
'.jpst-fr24.jpst-panel .jpst-x{color:#c7ced5}' +
'.jpst-fr24.jpst-panel .jpst-x:hover{color:#fff}' +
'.jpst-fr24.jpst-panel .jpst-err.ok{color:#b98800}' +
'.jpst-fr24.jpst-panel .jpst-err.bad{color:#c0304a}' +
'.jpst-ov{position:fixed;inset:0;z-index:2147483647;background:#0b0c0d}' +
'.jpst-ov iframe{width:100%;height:100%;border:0;display:block}' +
'@media (max-width:600px){.jpst-pill{right:12px;bottom:76px;padding:10px 15px;font-size:12.5px}}';

var styleEl = document.createElement('style');
styleEl.textContent = css;
(document.head || document.documentElement).appendChild(styleEl);

var pill = document.createElement('button');
pill.className = 'jpst-pill';
pill.type = 'button';
var detected = detectId();
pill.innerHTML = '<span class="jpst-dot"></span>' + (detected ? '统计此摄影师' : '统计台');
applyTheme();
pill.setAttribute('aria-label', '打开统计台');
document.body.appendChild(pill);

// 悬浮按钮可拖动，位置记忆
(function () {
  var KEY = 'jpstat.pillpos', drag = null, moved = 0;
  function place(x, y) {
    var r = pill.getBoundingClientRect();
    var maxX = Math.max(8, window.innerWidth - r.width - 8);
    var maxY = Math.max(8, window.innerHeight - r.height - 8);
    x = Math.max(8, Math.min(maxX, x));
    y = Math.max(8, Math.min(maxY, y));
    pill.style.left = x + 'px';
    pill.style.top = y + 'px';
    pill.style.right = 'auto';
    pill.style.bottom = 'auto';
    return { x: x, y: y };
  }
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && typeof saved.x === 'number' && typeof saved.y === 'number') place(saved.x, saved.y);
  } catch (e) {}
  pill.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    var r = pill.getBoundingClientRect();
    drag = { dx: e.clientX - r.left, dy: e.clientY - r.top };
    moved = 0;
    pill.style.transition = 'none';
    try { pill.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
  });
  pill.addEventListener('pointermove', function (e) {
    if (!drag) return;
    moved += Math.abs(e.movementX || 0) + Math.abs(e.movementY || 0);
    place(e.clientX - drag.dx, e.clientY - drag.dy);
  });
  function endDrag() {
    if (!drag) return;
    drag = null;
    pill.style.transition = '';
    try {
      var r = pill.getBoundingClientRect();
      localStorage.setItem(KEY, JSON.stringify({ x: r.left, y: r.top }));
    } catch (err) {}
  }
  pill.addEventListener('pointerup', endDrag);
  pill.addEventListener('pointercancel', endDrag);
  pill.addEventListener('click', function (e) {
    if (moved > 6) { moved = 0; e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);
  window.addEventListener('resize', function () {
    var r = pill.getBoundingClientRect();
    if (pill.style.left) place(r.left, r.top);
  });
})();

var panel = null, ov = null, prevOverflow = '';

function closePanel() { if (panel) { panel.remove(); panel = null; } }
function positionPanel() {
  if (!panel) return;
  var pr = pill.getBoundingClientRect();
  var r = panel.getBoundingClientRect();
  var left = Math.min(Math.max(8, pr.right - r.width), window.innerWidth - r.width - 8);
  var top = pr.top - r.height - 12;
  if (top < 8) top = Math.min(window.innerHeight - r.height - 8, pr.bottom + 12);
  panel.style.right = 'auto';
  panel.style.bottom = 'auto';
  panel.style.left = Math.max(8, left) + 'px';
  panel.style.top = Math.max(8, top) + 'px';
}
function openPanel() {
  closePanel();
  detected = detectId();
  panel = document.createElement('div');
  panel.className = 'jpst-panel';
  panel.innerHTML =
    '<button class="jpst-x" type="button" aria-label="关闭">✕</button>' +
    '<h3>统计台 <span class="jpst-v">v' + VERSION + '</span></h3>' +
    '<p class="jpst-sub">任意摄影师的全量照片统计 · 免登录</p>' +
    '<input type="text" inputmode="numeric" placeholder="输入 ID 或主页链接" aria-label="摄影师 ID 或主页链接">' +
    '<div class="jpst-err"></div>' +
    '<button class="jpst-go" type="button">开始统计 ✈</button>' +
    '<p class="jpst-note">输入纯数字 ID，或 jetphotos.com/photographer/… 链接。<br>数据只留在你的浏览器本地，不经过任何服务器。</p>';
  document.body.appendChild(panel);
  applyTheme();
  positionPanel();
  setTimeout(positionPanel, 40);
  var input = panel.querySelector('input');
  var err = panel.querySelector('.jpst-err');
  if (detected) {
    input.value = detected;
    err.textContent = '已检测到当前页面摄影师：' + detected;
    err.className = 'jpst-err ok';
  }
  /* 登录用户优先：头部导航里能拿到自己主页链接时，默认统计自己（覆盖页面摄影师）。
     SPA 头部可能晚渲染，先立即探测，失败后短轮询重试，再不行走 /settings 兜底。 */
  (function () {
    var myPanel = panel;
    var baseVal = input.value;
    function applySelf(sid) {
      if (!sid || panel !== myPanel || !myPanel) return true;
      // 用户已手动输入其他编号（既不是初始值也不是页面摄影师）时不打扰
      if (/^\d{2,9}$/.test(input.value) && input.value !== baseVal && input.value !== detected) return true;
      input.value = sid;
      err.textContent = '已登录 · 已自动载入你的摄影师编号：' + sid;
      err.className = 'jpst-err ok';
      return true;
    }
    var sid = detectSelfId();
    if (sid) { applySelf(sid); return; }
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      if (!panel || panel !== myPanel) { clearInterval(timer); return; }
      var s2 = detectSelfId();
      if (s2) { clearInterval(timer); applySelf(s2); return; }
      if (tries === 2) {
        fetchSelfId().then(function (s3) {
          if (s3 && panel === myPanel) { clearInterval(timer); applySelf(s3); }
        });
      }
      if (tries >= 8) clearInterval(timer);
    }, 900);
  })();
  panel.querySelector('.jpst-x').addEventListener('click', closePanel);
  function go() {
    var id = parseInput(input.value);
    if (!id) {
      err.className = 'jpst-err bad';
      err.textContent = '请输入有效的数字 ID 或摄影师主页链接';
      input.focus();
      return;
    }
    openOverlay(id);
  }
  panel.querySelector('.jpst-go').addEventListener('click', go);
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
  setTimeout(function () { input.focus(); input.select(); }, 60);
}
function openOverlay(id) {
  closePanel();
  closeOverlay();
  prevOverflow = document.body.style.overflow;
  document.body.style.overflow = 'hidden';
  ov = document.createElement('div');
  ov.className = 'jpst-ov';
  var f = document.createElement('iframe');
  f.title = '统计台';
  f.setAttribute('allow', 'clipboard-write');
  f.srcdoc = DASH_HTML.split('__JP_ID__').join(id);
  ov.appendChild(f);
  document.body.appendChild(ov);
  pill.style.display = 'none';
}
function closeOverlay() {
  if (ov) { ov.remove(); ov = null; }
  document.body.style.overflow = prevOverflow || '';
  pill.style.display = '';
}
JP_PAGE.__JP_CLOSE = closeOverlay;
JP_PAGE.__JP_OPEN_PANEL = function () { closeOverlay(); openPanel(); };
pill.addEventListener('click', function () { if (panel) closePanel(); else openPanel(); });
document.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && ov && !panel) closeOverlay();
});
try {
  window.addEventListener('storage', function (e) {
    if (!e.key || e.key === 'jpstats.theme') applyTheme();
  });
} catch (e) {}

/* ---------- FR24 companion (runs only on flightradar24.com) ---------- */
function jpfr24Norm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function jpfr24RegOf(r) {
  var d = r.detail || {};
  if (d.reg) return jpfr24Norm(d.reg);
  var m = String(r.label || '').match(/^([A-Za-z0-9-]+)\s/);
  return m ? jpfr24Norm(m[1]) : '';
}
function jpfr24HardBlocked(text) {
  return /Sorry,\s*you have been blocked|You are unable to access|Error\s*1020|Access denied/i.test(String(text || '').slice(0, 8000));
}
function jpfr24Api(path, attempt) {
  attempt = attempt || 0;
  return fetch(path, { credentials: 'include', headers: { Accept: 'application/json' } }).then(function (r) {
    return r.text().then(function (text) {
      if (jpfr24HardBlocked(text)) {
        var b = new Error('blocked'); b.blocked = true; b.status = r.status; throw b;
      }
      if (!r.ok) {
        var e = new Error('HTTP ' + r.status);
        e.status = r.status; e.challenge = r.status === 403 || r.status === 503;
        throw e;
      }
      if (/Just a moment|cf-challenge|请稍候|正在进行安全验证|正在验证您是否是真人|Enable JavaScript/i.test(text.slice(0, 8000))) {
        var c = new Error('challenge'); c.challenge = true; c.status = 403; throw c;
      }
      try { return JSON.parse(text); } catch (x) { throw new Error('non-json'); }
    });
  }).catch(function (e) {
    if (e && !e.blocked && e.challenge && attempt < 2) {
      return new Promise(function (r) { setTimeout(r, 1500 * (attempt + 1)); })
        .then(function () { return jpfr24Api(path, attempt + 1); });
    }
    throw e;
  });
}
function jpfr24Airport(id) {
  if (!id) return Promise.resolve(null);
  return jpfr24Api('/api/v2/airports/' + id).then(function (j) {
    var i = (((j || {}).data || {}).info) || {};
    return i.id ? {
      id: i.id, iata: i.iata, icao: i.icao, name: i.name, city: i.city,
      lat: i.latitude, lon: i.longitude, tz: i.timezone
    } : null;
  });
}
function jpfr24Cancelled(x) {
  var st = x.status || {}, g = ((st.generic || {}).status) || {};
  return /cancel/i.test(String(g.type || '')) || /cancel/i.test(String(st.text || ''));
}
function jpfr24Operated(x) {
  var st = x.status || {}, g = ((st.generic || {}).status) || {};
  var real = (x.time || {}).real || {};
  return !!(real.departure || real.arrival) || String(g.type || '').toLowerCase() === 'arrival';
}
function jpfr24Brief(x) {
  var idn = x.identification || {}, ap = x.airport || {}, tm = x.time || {}, st = x.status || {};
  var g = ((st.generic || {}).status) || {}, o = ap.origin || {}, d = ap.destination || {}, rr = ap.real || {};
  return {
    number: ((idn.number || {}).default) || null,
    callsign: idn.callsign || null,
    origin_code: o.code || null,
    destination_code: rr.code || d.code || null,
    origin_id: o.id || null,
    destination_id: rr.id || d.id || null,
    scheduled_departure: ((tm.scheduled || {}).departure) || null,
    real_departure: ((tm.real || {}).departure) || null,
    real_arrival: ((tm.real || {}).arrival) || null,
    status_text: st.text || null,
    status_type: g.type || null,
    cancelled: jpfr24Cancelled(x),
    live: !!st.live,
    aircraft_type: (((x.aircraft || {}).model) || {}).text || null,
    airline: ((x.airline || {}).name) || null
  };
}
function jpfr24LookupCore(reg) {
  var key = jpfr24Norm(reg);
  var out = {
    query: reg, found: false, aircraft: { reg: reg },
    live: null, flight: null, last_flight: null, airport: null,
    upcoming: null, notes: [], en_route: false,
    fetched_at: new Date().toISOString()
  };
  return jpfr24Api('/v1/search/web/find?query=' + encodeURIComponent(reg) + '&limit=20').then(function (s) {
    var results = (s || {}).results || [];
    var exact = results.filter(function (r) { return jpfr24RegOf(r) === key; });
    if (!exact.length) {
      out.notes.push('FR24 没有该注册号的精确记录');
      return out;
    }
    out.found = true;
    var ac = exact.filter(function (r) { return r.type === 'aircraft'; })[0];
    var live = exact.filter(function (r) { return r.type === 'live'; })[0];
    if (ac) {
      var ad = ac.detail || {};
      out.aircraft.type = ad.equip || null;
      out.aircraft.icao24 = ad.hex || null;
      out.aircraft.airline = ad.owner || null;
    }
    if (!live) return jpfr24History(key, out);
    var det = live.detail || {};
    out.aircraft.reg = det.reg || reg;
    out.aircraft.type = det.ac_type || out.aircraft.type;
    out.aircraft.icao24 = det.hex || out.aircraft.icao24;
    out.aircraft.route_text = det.route || null;
    out.live = {
      fr24_id: live.id || '', callsign: det.callsign || null,
      lat: det.lat, lon: det.lon, alt: null, gs: null, track: null,
      vs: null, ground: false, ts: null, age_s: null,
      precision: '粗（FR24 搜索接口，约 11 km）'
    };
    var fid = live.id;
    if (!fid) return out;
    return jpfr24Api('/api/v2/flights/' + encodeURIComponent(fid)).then(function (j) {
      var d = (j || {}).data || {}, f = d.flight || {}, sch = d.schedule || {}, fa = d.aircraft || {};
      out.aircraft.model = fa.name || out.aircraft.model;
      out.aircraft.type = fa.type || out.aircraft.type;
      out.aircraft.airline = d.airline || out.aircraft.airline;
      out.flight = {
        number: f.number || null, callsign: f.callsign || out.live.callsign,
        origin: null, destination: null,
        std: sch.std || null, atd: sch.atd || null, sta: sch.sta || null, ata: sch.ata || null
      };
      return Promise.all([jpfr24Airport(d.originId), jpfr24Airport(d.destinationId)]).then(function (aps) {
        out.flight.origin = aps[0]; out.flight.destination = aps[1];
        return out;
      });
    }).catch(function () { return out; });
  });
}
function jpfr24HttpGet(url) {
  return fetch(url, { credentials: 'include' }).then(function (r) { return r.json(); }).catch(function () {
    return new Promise(function (resolve, reject) {
      if (typeof GM_xmlhttpRequest !== 'function') return reject(new Error('no http bridge'));
      GM_xmlhttpRequest({
        method: 'GET', url: url, anonymous: false,
        onload: function (r) { try { resolve(JSON.parse(r.responseText)); } catch (e) { reject(e); } },
        onerror: reject
      });
    });
  });
}
function jpfr24Feed(reg) {
  var url = 'https://data-cloud.flightradar24.com/zones/fcgi/feed.js?reg=!' + encodeURIComponent(reg);
  return jpfr24HttpGet(url).then(function (j) {
    var arr = null;
    Object.keys(j || {}).some(function (k) {
      if (Array.isArray(j[k])) { arr = j[k]; return true; }
      return false;
    });
    if (!arr || arr.length < 6) return null;
    var alt = +arr[4], gs = +arr[5], track = +arr[3];
    return {
      lat: isFinite(+arr[1]) ? +arr[1] : null,
      lon: isFinite(+arr[2]) ? +arr[2] : null,
      alt: isFinite(alt) ? alt : null,
      gs: isFinite(gs) ? gs : null,
      track: isFinite(track) ? track : null,
      ground: alt === 0
    };
  }).catch(function () { return null; });
}
function jpfr24Lookup(reg) {
  return jpfr24LookupCore(reg).then(function (out) {
    if (!out.live) return out;
    return jpfr24Feed(out.aircraft.reg || reg).then(function (f) {
      if (!f) return out;
      if (f.lat != null) out.live.lat = f.lat;
      if (f.lon != null) out.live.lon = f.lon;
      if (f.alt != null) out.live.alt = f.alt;
      if (f.gs != null) out.live.gs = f.gs;
      if (f.track != null) out.live.track = f.track;
      if (f.ground) out.live.ground = true;
      return out;
    }).catch(function () { return out; });
  });
}
function jpfr24History(key, out) {
  return jpfr24Api('/api/v2/flights?fetchBy=reg&query=' + encodeURIComponent(key) + '&limit=12').then(function (j) {
    var items = ((((j || {}).result || {}).response || {}).data) || [];
    if (!items.length) {
      out.no_records = true;
      out.notes.push('FR24 没有这架飞机的航班记录');
      return out;
    }
    var liveItems = items.filter(function (x) { return !jpfr24Cancelled(x); });
    var operated = liveItems.filter(jpfr24Operated);
    var last = operated[0] || liveItems[0];
    if (last) {
      out.last_flight = jpfr24Brief(last);
      out.en_route = !!(out.last_flight.real_departure && !out.last_flight.real_arrival);
      if (!out.aircraft.model) out.aircraft.model = out.last_flight.aircraft_type;
      if (!out.aircraft.airline) out.aircraft.airline = out.last_flight.airline;
      return jpfr24Airport(out.last_flight.destination_id).then(function (ap) {
        out.airport = ap;
        out.last_flight.airport = ap;
        var now = Date.now() / 1000;
        var up = liveItems.filter(function (x) {
          var sd = (((x.time || {}).scheduled || {}).departure) || 0;
          return sd > now && !jpfr24Operated(x);
        })[0];
        if (up) out.upcoming = jpfr24Brief(up);
        return out;
      });
    }
    return out;
  });
}
function jpfr24ChallengePage() {
  try {
    var t = document.title || '';
    var b = (document.body && document.body.innerText ? document.body.innerText : '').slice(0, 600);
    return /__cf_chl/i.test(location.href) || /Just a moment|请稍候|正在进行安全验证|正在验证您是否是真人|Enable JavaScript/i.test(t + ' ' + b);
  } catch (e) { return false; }
}
function initFR24Companion() {
  var m = (location.hash || '').match(/jpfr24=([A-Za-z0-9_-]+)/);
  if (!m || window.__JP_FR24_COMPANION__) return;
  if (jpfr24ChallengePage()) {
    setTimeout(initFR24Companion, 1200);
    return;
  }
  window.__JP_FR24_COMPANION__ = true;
  var token = m[1], busy = false;
  function send(payload) {
    try {
      var opener = JP_PAGE.opener;
      if (opener && !opener.closed) {
        var msg = payload || {};
        msg.jpfr24 = token;
        opener.postMessage(msg, '*');
      }
    } catch (e) {}
  }
  function ready() { send({ type: 'ready' }); }
  function focusMe() {
    try { JP_PAGE.moveTo(32, 32); JP_PAGE.resizeTo(560, 460); JP_PAGE.focus(); } catch (e) {}
  }
  window.addEventListener('message', function (ev) {
    var d = ev.data || {};
    if (!d || d.jpfr24 !== token) return;
    if (JP_PAGE.opener && ev.source !== JP_PAGE.opener) return;
    if (d.type === 'ping' || d.type === 'hello') { ready(); return; }
    if (d.type === 'focus') { focusMe(); return; }
    if (d.type !== 'lookup' || busy) return;
    busy = true;
    send({ type: 'status', id: d.id, text: 'querying' });
    jpfr24Lookup(d.reg).then(function (rep) {
      send({ type: 'result', id: d.id, report: rep });
    }).catch(function (err) {
      send({
        type: 'error', id: d.id,
        error: err && err.blocked ? 'blocked' : (err && err.challenge ? 'challenge' : 'query'),
        message: String((err && err.message) || err)
      });
      if (err && err.challenge && !err.blocked) focusMe();
    }).then(function () { busy = false; });
  });
  setTimeout(function () {
    try { JP_PAGE.resizeTo(420, 300); JP_PAGE.moveTo(-10000, -10000); JP_PAGE.blur(); } catch (e) {}
    ready();
  }, 700);
  setTimeout(ready, 2200);
  setInterval(ready, 6000);
}
})();