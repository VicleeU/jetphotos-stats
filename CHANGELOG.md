# Changelog

## 2.9.16 — 2026-12-19

- Progressive startup: the dashboard now opens as soon as the first page of the photo list arrives (about 30 photos, a few seconds) instead of waiting on the boot screen for every page to be fetched. Remaining pages keep loading in the background and the charts, KPIs, filters and gallery refresh in batches (coalesced to at most one re-render every ~0.8s) while a status strip shows progress ("Loading photo list · N photos · page P"). Your current filters, scroll position and expanded panels are preserved during refreshes.
- If a page fails mid-scan after the UI is already open, the loaded photos stay usable, the strip shows the interruption with the error code, and a "Resume" button continues from the failed page (already-loaded rows are kept and de-duplicated). Pre-enter failures still show the classic boot error screen; cookie-overflow guidance is unchanged.
- Internal: `fetchAllStats` accepts a start page and seed rows (for resume), and passes the accumulated rows + first-page HTML to its page callback. Adds `tools/qa/progressive-scan.test.js` (22 checks covering enter/refresh/finish/resume/error paths).

## 2.9.15 — 2026-12-18

- The landing panel now defaults to the logged-in viewer's own photographer ID instead of the ID scraped from page content links. Detection reads the logged-in user's profile link from the new site's header navigation (present only when signed in; the anonymous header has no photographer links), retries briefly while SPA headers finish rendering, and falls back to scraping `/settings` (login-gated, redirects to `/login` when anonymous). Page-photographer detection and saved/last ID remain as fallbacks, and a manually edited input is never overwritten.

## 2.9.14 — 2026-12-18

- Fixed the accept ratio staying frozen at an old value (e.g. 93.00% while the real ratio was 93.04%): the rewritten JetPhotos site no longer renders the accept ratio on photographer profiles, so the value scraped under the old design was never refreshed. The dashboard now calls the same-origin endpoint `/api/photographer/<id>/acceptance-ratio` (the same one the site's own profile widget uses, available when the viewer is the photographer) after the profile page loads and stores the fresh value; if the endpoint is unavailable (anonymous or not the owner), the previous value is kept as-is.

## 2.9.13 — 2026-12-18

- Fixed the stuck yellow highlight on hero badges: clicking an already-active badge now toggles the filter off (and the highlight with it) instead of re-applying the same filter.
- Fixed the photographer name showing "Photo results": the search-page title was treated as a name and, since 2.9.12 fetches the profile in parallel, it could overwrite the real name that had already arrived. Generic titles ("Photo results", "Photo search", etc.) are now rejected as names, the profile title pattern `<name> aviation photos on JetPhotos` is parsed first, and the list-page fallback no longer overwrites an already-known name.

## 2.9.12 — 2026-12-18

- Badges are now fetched with priority: the photographer profile page (which carries the badge list) loads in parallel with the photo-list scan instead of after it, and the per-badge category ID lists start the moment the profile arrives — badge filters unlock several seconds earlier. A profile fetch that failed during the scan is retried once when the scan finishes.

## 2.9.11 — 2026-12-18

- Fixed the dashboard after JetPhotos' site rewrite (Next.js): the old `/members/photostats.php` table endpoint is gone (404), so the full photo list now comes from the new search route — `/search?photographer-group=photographer;<ID>&sort-order=0&page=N` — parsed from the `div[data-photo]` result cards. Pagination auto-advances every 30 photos until exhausted.
- Search cards carry far more data than the old stats table: each row now arrives with registration, aircraft, airline, serial number, photo date, accepted date, likes, views, comments and airport/country — so the timeline (shot/upload), airport and country stats unlock without any deep fetch.
- Genre and category classification moved off the dead `/showphotos.php` and `/photographer/<id>/photos/category/<cid>` routes onto the new search filters (`&genre=2` for military, `&category=<cid>` for badges/categories), following the search pager up to 400 pages.
- Photo detail parsing updated for the new markup: main photo via `cdn.jetphotos.com/full/` or og:image, `li` info items, h3/h4 stat pairs (Views/Likes/Photo Date/Accepted), `Camera` span with the `body | lens` pipe convention, Notes as a sibling span, badges matched anywhere on the page, and the photographer name taken from the page title (the header nav now contains the logged-in user's profile link).
- Photographer profile parsing updated: badges are matched by their `/assets/img/badges/badge-*.svg` icon (the old `.badges__badgeImg` class is gone), and "First photo upload" is read from the new `Dec 2025` format. The acceptance-ratio line no longer exists on the site and is simply omitted when missing.
- Award flags (EP/PW/SC/PC) are no longer present anywhere in the list data; award-related badge heuristics fall back gracefully until a deep fetch supplies per-photo badges.

## 2.9.10 — 2026-12-17

- Added a client-side JetPhotos Cookie guard for the upstream browser runtime. On dashboard start and after hidden-iframe page loads it deletes known ad/tracking cookies visible to the page (`_gd<ts>_33acrossId`, `_33across*`, `_ga*`, `_fbp`, etc.), and when visible cookies exceed a 6 KB budget it evicts the largest non-whitelisted ones while protecting `JPSESSID`, `cf_clearance` and `__cf_bm`. Inside the `srcdoc` dashboard iframe it operates on the same-origin parent document, so it works for userscript, bookmarklet and desktop-hosted engines alike.
- When JetPhotos returns HTTP 400 `Request Header Or Cookie Too Large`, the engine now self-heals: it cleans visible cookies, retries the request up to twice, and only then shows manual-clear instructions. Deep fetch treats `cookie-overflow` as a retryable error with backoff. The 400 classifier is tightened to the nginx cookie-overflow text so ordinary 400 responses are not misclassified.
- Removed the desktop-only “主程序会自动清理” wording from the upstream boot error; the engine now performs the cleanup itself in the browser.

## 2.9.9 — 2026-12-13

- Fixed `iframeDoc()` reading half-loaded photo pages before `onload` / `readyState === 'complete'`, which previously caused false permanent `页面无照片信息` (`parse-empty`) failures whenever fallback iframe mode was active.
- Expanded Cloudflare challenge detection to recognize Chinese Turnstile pages (`正在进行安全验证` / `正在验证您是否是真人`) and added `looksHardBlocked()` (`Sorry, you have been blocked` / `Error 1020`) across the dashboard, userscript FR24 companion, and Chrome/Edge MV3 companion extension (`extension/`), preventing futile retries and 45-second hangs on IP-blocked proxy nodes.
- Prevented `docPreferIframe` from staying permanently locked in slow iframe mode: automatically probes back to lightweight `fetchDoc()` every 4 iframe loads and re-checks `parse-empty` iframe results once via `fetchDoc()`.

## 2.9.8 — 2026-12-04

- The timeline ranking now doubles as a shortcut into the archive: clicking a year, month or day bubble in the TOP list applies that period as the gallery filter and scrolls straight down to the filtered photo grid — no more filtering in place and scrolling by hand. Clicking the same bubble again clears the filter and leaves you where you are.

## 2.9.7 — 2026-12-03

- Fixed a rendering glitch where some donut charts showed a wedge-shaped sliver of the wrong colour poking out at the 12 o'clock seam: every segment's dash now starts and ends slightly inside its own arc, so no dash boundary sits exactly on the circle's path seam (which some renderers draw incorrectly). Segment proportions and the seamless look are unchanged.
- Clicking an item in the Airline Aircraft card (bars or stack bar) now applies BOTH filters to the gallery — the airline shown in the card and the family/type of the clicked row — instead of only the family/type. Clicking the same row again removes the type filter and keeps the airline.

## 2.9.6 — 2026-12-03

- The timeline now defaults to the shot-date (拍摄) field instead of upload date, and within the field toggle the 拍摄 button sits on the left with 上传 on the right, matching the new default.

## 2.9.5 — 2026-12-03

- Removed the bar strip between the timeline line chart and the ranking: the card is now just the line chart over the expandable ranking.
- The random photo now shows the untouched original image — the darkening gradient overlay on the photo is gone; the registration/likes badges keep their own translucent backdrops.
- Every vertical scrollbar (page and inside cards) is now nearly invisible: transparent track and a faint translucent thumb that becomes clearly visible only on hover, in both dark and FR24 light themes.

## 2.9.4 — 2026-12-03

- The timeline card is now a fixed-height column: header, line chart, a one-row distribution bar strip and the ranking stay in place at any size. When there are more dates than fit, the ranking shows only the rows that fit and a dashed footer (其他 N 个日期 · 点击展开完整列表) expands the list in place — the card keeps its height and the full ranking scrolls inside it, with a ▲ 收起列表 footer to fold it back. The visible row count is measured from the real layout, so it adapts to width and switches cleanly when the grain or field changes.
- A bar chart strip now sits between the line chart and the ranking, occupying one row. It shares the line's X scale and theme colour, so bars line up with the line's points; every bar is clickable to filter the gallery, the bar matching the current filter is highlighted, and empty periods leave a gap.

## 2.9.3 — 2026-12-03

- Day view now puts only the days that actually have a photo on the X axis: a day with no shot or upload no longer takes a slot or contributes a zero point, so the line runs straight from one photo day to the next and the axis is as long as the work, not as long as the calendar. Axis labels are picked at even index steps from the available width (every day on short spans, month labels every N months up to roughly three years, year labels beyond that) and the last label stays pinned to the right edge.
- The timeline line, area gradient, dots and crosshair now read the page theme colour (`--cyan`) instead of a baked-in accent, so the chart follows the active theme like the rest of the dashboard and gets a thinner stroke only when a narrow card is packed with points.
- A TOP 12 ranking now sits under the chart. It follows both switches, so it lists the busiest days, months or years by upload or by shot date, tallest first, with a mini bar and the photo count per row; the row that matches the current gallery filter is highlighted, and clicking a row applies that filter. The two switches also dropped their custom widths and divider, so they are now the same pill control as the 系列 / 子型号 switch used elsewhere.

## 2.9.2 — 2026-12-03

- The timeline now also aggregates by day. The single four-way switch became two smaller ones: 日 / 月 / 年 for the time grain and 上传 / 拍摄 for which date to count, so the card header keeps one line at every width. Day mode fills empty days with zero so the line stays continuous, thins the stroke and softens the area fill when a long span puts hundreds of points on screen, keeps dots only on short spans, and labels the axis by day (short spans), by month start (up to ~420 days) or by year start (longer spans), dropping a label that would collide with the last one. Clicking a day filters the gallery to that single day and the filter chip says 上传日 / 拍摄日.

## 2.9.1 — 2026-12-01

- Cards now choose their layout from their own width instead of the viewport width. Between roughly 1100px and 1300px the aircraft-type list could no longer fit three columns, so a column's count squeezed against the next column's type name; the card now moves the donut above a two-column list before that happens. The 航司机型 header could also be squeezed into two lines, so the card now takes the full row (and the 航空公司 card with it) just before the title, airline, count, dropdown and tabs stop fitting on one line. Both decisions re-run on resize, on tab/airline switches and on list expand/collapse, and the mobile breakpoint is untouched.

## 2.9.0 — 2026-11-27

- The photo timeline now aggregates by year as well as by month: “by upload month / by shot month / by upload year / by shot year”. Year mode keeps empty years on the axis so the line stays continuous, and clicking a year filters the gallery to that whole year (clicking a month still filters that single month).
- Fixed the mobile photo detail modal: the three stat cards no longer force the panel to 332px, so the card fits the screen without horizontal dragging (label wrapping, single-column body, capped image height); the 768–900px two-column layout no longer clips the info column either.

## 2.8.8 — 2026-11-19

- FR24 theme: increased page/card background separation (darker gray canvas, stronger card shadow) and boosted the spotlight map tile/label contrast so the map reads clearly; the registration beside the airline in the spotlight info column is now theme yellow.

## 2.8.7 — 2026-11-18

- Fixed the first photo staying blank after the first FR24 connection. The FR24 companion no longer reports ready from a Cloudflare challenge page, FR24 API calls retry with backoff on 403/challenge, and the dashboard automatically re-queries the current photo when the companion reconnects after the challenge (up to 3 attempts, without using the manual change quota).

## 2.8.6 — 2026-11-18

- The spotlight background map now generates as many tiles as the card needs instead of a fixed 7×5 block around the right-offset marker, so the map fills the card all the way to the left edge on wide screens.

## 2.8.5 — 2026-11-18

- Fixed “无法读取 JetPhotos 数据（403）” scan failures caused by Cloudflare challenging fetch/XHR requests: a 403 is now retried once, then the page is loaded through a hidden same-origin iframe that can complete the challenge (scripts enabled, challenge page polled until it resolves); subsequent pages reuse the iframe path when fetch stays blocked.

## 2.8.4 — 2026-11-13

- Fixed the userscript losing the “connect FR24 / real-time information” button: the mode flag is now written to the page window through `unsafeWindow`, so the dashboard resolves to companion mode instead of bookmarklet/link mode. The FR24 companion also talks to its opener through the page window.
- The spotlight footer (FR24 link/connect/retry row) is now pinned to the bottom of the information column with a fixed gap above the note bar; the card stretches the panel to the photo height.

## 2.8.3 — 2026-11-13

- Fixed the airline name being replaced by FR24’s short ICAO code after several photo switches; the JetPhotos airline name is kept.
- Enlarged the connected-session information text and removed the heading row (track) from the live grid.
- FR24 search can omit altitude/ground speed for airborne flights; the companion now reads FR24’s data-cloud feed (`feed.js?reg=!REG`) for live altitude, ground speed and track, keeping FR24 as the sole live data source.

## 2.8.2 — 2026-11-13

- Random cards now show the like count next to the registration badge on the photo, and the registration in the info header next to the airline name.
- Unconnected userscript spotlight uses the bookmarklet-style large photo info layout plus a “connect FR24” button; the photo-airport map remains.
- Connected FR24 details use a compact live block: status pill instead of a full-width “in flight” row, plus current/last position, flight, route, altitude, ground speed and heading. Position accuracy is no longer displayed.
- Removed the duplicate small aircraft type line beneath the airline name.

## 2.8.1 — 2026-11-13

- Random spotlight map now uses keyless Esri Light/Dark Gray Canvas tiles with a separate reference-label layer: minimal gray base, place names retained, theme-aware (dark base for yellow/green, light base for FR24).
- Raised the map base contrast/brightness and lifted the gradient overlay so the background map is clearly visible; reference labels remain but are toned down so the large photo text stays readable.
- Added Esri/HERE/Garmin/OSM attribution and an OSM HOT grayscale fallback if the Esri base tiles fail.
- The FR24 theme’s spotlight “next photo” button now uses the same yellow fill/dark text as the other FR24 controls.
- The map marker and gradient overlay remain theme-coloured; no paid map API or key is used.
- Includes the 2.8.0–2.8.1 page gate: the userscript pill is available on content pages but suppressed on upload-related pages; manual bookmarklets are unrestricted.

## 2.8.0 — 2026-11-13

- Random photo now uses the full-resolution JetPhotos image, falling back to the thumbnail/placeholder on error.
- The spotlight card uses a faded OpenStreetMap background centered on the aircraft position, with a theme-coloured aircraft marker and an OpenStreetMap attribution. Numeric latitude/longitude and airport-coordinate rows were removed.
- The card now shows explicit photo location and photo date fields. Aircraft age is intentionally not displayed, since JetPhotos has no age field and Planespotters is not reliably accessible from the page. A free OSM background map replaces the numeric coordinates.
- Live rows keep altitude, speed/track, flight and route; last-flight rows keep airport, flight status and next flight.
- Userscript: the floating “统计此摄影师” pill remains available on JetPhotos content pages, including photo detail, `/photographer/<id>/photos` and `/members/photostats.php`. It is suppressed on upload-related pages (`/addphotos`, `/upload*`, `/submit`, `/members/queue.php`, `/members/showphotoinfo.php`, etc.). The manual bookmarklet has no page restriction.
- Bookmarklet/link mode now uses the same high-resolution photo, photo location/date and map background, with a theme-coloured location pin at the photo airport. Its right panel shows large photo date/location/aircraft values, hides the unavailable FR24 status link, removes the duplicate small aircraft line and enlarges the airline name, and has no manual photo-change limit (the 2/minute limit applies only to FR24-enabled userscript/extension mode).

## 2.7.1 — 2026-11-13

- Added an optional unpacked Chrome/Edge companion in `extension/`. It creates an offscreen FR24 popup, queries the public FR24 web endpoints through a content script, and minimizes the window after a successful lookup.
- The stats dashboard now detects the extension and prefers it over the userscript popup. Without the extension it falls back to the userscript popup; bookmarklets still show the photo + direct FR24 link.
- The companion window is created offscreen and unfocused, then minimized after the first successful lookup. A minimized page may need to be restored if the browser freezes its content script; the background retries once by restoring it.
- Positions still come from the FR24 search API (about 11 km precision); no paid FR24 API is used.

## 2.7.0 — 2026-11-13

- Added a random spotlight above the distribution section: a random photo from the gallery is paired with a FR24 live/status lookup.
- The userscript now also matches flightradar24.com and runs a companion mode. It opens a small FR24 popup, queries the public FR24 web APIs in-page, and returns live position, current flight, or the last flight/airport via postMessage.
- Added an optional unpacked Chrome/Edge companion in `extension/`: it creates an offscreen FR24 popup and minimizes it after a successful lookup. The userscript companion popup remains the fallback when the extension is not installed.
- Civil passenger/cargo/military classification remains official-genre based with the common-freighter backstop added in 2.6.3.
- If FR24 has no live position, the last operated flight's destination airport is used. If there is no flight record, the spotlight automatically tries another photo (up to four attempts).
- Manual “next photo” is limited to two changes per rolling minute; automatic fallback attempts do not consume that quota.
- Bookmarklet-only installs show the random photo plus a direct FR24 aircraft link; automatic FR24 lookup is available only with the userscript companion.
- Limitation: positions come from the FR24 search API (about 11 km precision); exact LiveFeed decoding is not included in this version. No FR24 paid API is used.

## 2.6.3 — 2026-11-13

- Classification: military/civilian now follows JetPhotos' official genre filter (`genre=2` on the photographer's photo results) instead of the model/airline heuristic.
- Cargo: within civilian photos, cargo uses the official "Cargo Aircraft Photos" category first, then a built-in common-freighter database pass (freighter conversions and known cargo models such as the 777F, IL-76 and An-124) catches cargo aircraft missing from the official category. Military classification takes precedence, so military cargo is counted as military.
- The previous heuristic remains as a local fallback when the official endpoints are unavailable, and official ID sets are cached per photographer.

## 2.6.2 — 2026-11-13

- FR24 theme: the floating "statistics for this photographer" trigger now uses a dark-gray background with a yellow border and yellow text, matching the rest of the FR24 controls.

## 2.6.1 — 2026-11-13

- Cache menu: the trash button now offers clearing the current photographer's cache or all photographers' caches; theme and language settings are preserved.
- FR24 theme: popup headers use the dark header/yellow title treatment, the family/subtype tabs follow FR24 pill controls, and collapse rows are transparent with gold text.
- FR24 theme: the gallery filter toggle is black with a yellow border and yellow text in both expanded and collapsed states.
- Mobile gallery: registration and like badges are smaller and sit closer to the top-left corner; the gallery filter bar starts collapsed and auto-collapses when scrolling down through the gallery.
- Gallery cards: the registration badge text and border now follow the active theme color instead of blue.
- Fixes: mobile filter layout, fixed-height type/manufacturer cards, and exact special-livery category results.

## 2.5.5 — 2026-11-13

- Mobile layout: KPI cards fit narrow screens; filter bar collapses to one row when it exceeds three rows; taller mobile globe stage.
- Badges: parse earned profile badges, show them under the hero meta, and add badge filtering with exact category-page photo IDs; packaged 31 unique high-resolution SVG badge assets and catalog.
- Photo categories: add the full official JetPhotos Category filter, including Special Paint Schemes and Night/Sunrise/Sunset.
- Type filter: strictly separate civil passenger, civil cargo, and military aircraft; airport scenes are excluded.
- Category stats: add three donut charts for type, special livery, and night/dusk above the timeline.
- Type/manufacturer cards: use full-width cards with larger clickable pie charts, fixed height, internal scrolling, and local-only pie highlighting that does not refresh the dashboard or gallery.
- Fixes: exact special-livery category results use only the authoritative category pages; badges, categories, and items stay in sync with all pages of each category.

## 2.4.4 — 2026-11-13

- Globe: clicking an airport light point now rotates the globe smoothly until that point is centered.
- Uses the existing 650ms cubic in-out transition at 60fps, taking the shortest rotation path.
- Dense clusters center on the nearest clicked point while still selecting the whole cluster.
- Personal dashboard and public engine are aligned.

## 2.4.3 — 2026-11-13

- Globe: all rendering is now capped at 60fps; the idle auto-spin no longer drops to 30fps.
- Globe: the ＋ / － zoom buttons now use the same 460ms eased zoom transition as “reset to default size”; zooming in still stops auto-spin and syncs the toggle.
- Airport list transitions, drag/inertia, and zoom reset remain 60fps.
- Personal dashboard and public engine are aligned.

## 2.4.2 — 2026-11-13

- Dashboard: the top-right ✕ now only exits the dashboard and keeps the local cache.
- Added a trash-can button to the left of ✕ for clearing cached photo details; theme and language preferences are preserved.
- Both actions pause an active deep fetch on the first click to avoid accidental data loss.
- English and Chinese labels/tooltips updated.

## 2.4.1 — 2026-11-13

- Install page: added a one-click Greasy Fork install button with an auto-update note; the standalone `jp-stats.user.js` download remains as an offline/manual fallback.
- Documentation: clarify that Greasy Fork installs are updated by the userscript manager, while downloaded files must be replaced manually.
- No dashboard behavior changes.

## 2.4.0 — 2026-11-12

- Fix: after a complete deep fetch, if a photographer has no camera or lens information, the gear card now removes the deep-fetch lock and shows “无设备信息” instead of “待深度抓取解锁”.
- The empty message is also shown per tab when only one of camera/lens has no data.
- Personal and engine dashboards are aligned.

## 2.3.14 — 2026-11-12

- First public Greasy Fork release.
- Three themes: yellow (default), soft green, FR24.
- Demand-driven globe rendering: static state without rAF, 30 fps auto-spin, 60 fps interaction, offscreen/hidden pause.
- Gulfstream models split into model series.
- Optional gear/detail handling, fixed-size photo modal, bilingual UI and mobile fixes.

Earlier 2.3.x builds were local-only iterations of the dashboard, globe, themes, filters and packaging.
