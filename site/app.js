/* NCAA Basketball Rankings — static site. Data comes from data/*.json (written by src/export_site.py). */
"use strict";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DOW = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const parseD = (k) => new Date(k + "T12:00:00");
const keyD = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const shortDate = (k) => { const d = parseD(k); return MON[d.getMonth()] + " " + d.getDate(); };
const signed = (x, dp = 1) => (x > 0 ? "+" : x < 0 ? "−" : "") + Math.abs(x).toFixed(dp);
const units = (u) => (u >= 0 ? "+" : "−") + Math.abs(u).toFixed(1) + "u";
const pct = (w, l) => (w + l ? (100 * w / (w + l)).toFixed(1) + "%" : "–");
const INFO = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.5"/><line x1="8" y1="7" x2="8" y2="12" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="4.5" r="1" fill="currentColor"/></svg>';
const info = (t) => `<button type="button" class="info" aria-expanded="false" aria-label="${esc(t)}">${INFO}</button>`;
const CLOSE = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3 L13 13 M13 3 L3 13" stroke="currentColor" stroke-width="2"/></svg>';
const SEARCH = '<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4 4"/></svg>';
const chevron = (next) => `<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="${next ? "m6 3 5 5-5 5" : "m10 3-5 5 5 5"}"/></svg>`;
const pageHead = (title, date = "", action = "") => `<header class="page-head">
  <div><h1 tabindex="-1">${title}</h1>${date ? `<p class="page-date">${date}</p>` : ""}</div>${action}</header>`;
const scrollHint = `<p class="scroll-hint" aria-hidden="true">Scroll for more columns ${chevron(true)}</p>`;

function watchChart(container, draw) {
  let width = 0;
  const resize = () => {
    if (width === container.clientWidth) return;
    width = container.clientWidth;
    draw();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  return () => observer.disconnect();
}

let explanation = null;
function closeExplanation() {
  if (!explanation) return;
  explanation.button.setAttribute("aria-expanded", "false");
  explanation.note.remove();
  explanation = null;
}
document.addEventListener("click", (event) => {
  const button = event.target.closest(".info");
  const wasOpen = explanation?.button === button;
  if (!button && explanation?.note.contains(event.target)) return;
  closeExplanation();
  if (!button || wasOpen) return;
  const note = document.createElement("div");
  note.className = "definition";
  note.textContent = button.getAttribute("aria-label");
  button.setAttribute("aria-expanded", "true");
  (button.closest("dialog") || document.body).append(note);
  const p = button.getBoundingClientRect(), r = note.getBoundingClientRect();
  note.style.left = Math.max(8, Math.min(p.left, document.documentElement.clientWidth - r.width - 8)) + "px";
  note.style.top = (p.bottom + r.height + 8 < window.innerHeight ? p.bottom + 6 : Math.max(8, p.top - r.height - 6)) + "px";
  explanation = { button, note };
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !explanation) return;
  event.preventDefault();
  closeExplanation();
});
window.addEventListener("scroll", closeExplanation, true);
window.addEventListener("resize", closeExplanation);

const cache = {};
async function load(name) {
  if (!cache[name]) cache[name] = fetch("data/" + name + "?v=" + (cache.meta_v || Date.now()))
    .then((r) => { if (!r.ok) throw new Error(name); return r.json(); })
    .catch((error) => { delete cache[name]; throw error; });
  return cache[name];
}

/* ------------------------------------------------------------------ router */
const TABS = {
  rankings: [renderRankings, "teams.json", "players.json"],
  scoreboard: [renderScoreboard, "scoreboard.json", "games.json"],
  games: [renderGames, "games.json"],
  method: [renderMethod, "scoreboard.json"],
};
let META = null, activePage = null, routeVersion = 0, stopPageChart = null;
function jumpToMethodSection(id, focus) {
  const section = id && document.getElementById(id);
  $$(".toc a").forEach((a) => {
    if (a.dataset.sec === id) a.setAttribute("aria-current", "location");
    else a.removeAttribute("aria-current");
  });
  if (!section) return;
  if (focus) $("h2", section)?.focus({ preventScroll: true });
  section.scrollIntoView();
}
async function route() {
  const [page, section] = location.hash.slice(1).split("/");
  const tab = Object.hasOwn(TABS, page) ? page : "rankings", [render, ...files] = TABS[tab];
  const current = ++routeVersion;
  if (activePage === tab) {
    if (tab === "method") jumpToMethodSection(section, true);
    if (!section) window.scrollTo(0, 0);
    return;
  }
  const hadPage = !!activePage;
  const main = $("#main");
  activePage = null;
  stopPageChart?.();
  stopPageChart = null;
  closeExplanation();
  $$("dialog[open]").reverse().forEach((dialog) => dialog.close());
  $$(".top nav a").forEach((a) => { if (a.dataset.tab === tab) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  main.setAttribute("aria-busy", "true");
  main.innerHTML = '<p class="loading" role="status">Loading…</p>';
  try {
    if (!META) { META = await load("meta.json"); cache.meta_v = META.updated; }
    const data = await Promise.all(files.map(load));
    if (current !== routeVersion) return;
    render(main, ...data);
    activePage = tab;
    if (tab === "method" && section) jumpToMethodSection(section, hadPage);
    else {
      window.scrollTo(0, 0);
      if (hadPage) $("h1", main)?.focus({ preventScroll: true });
    }
  } catch (e) {
    if (current === routeVersion) main.innerHTML = `<div class="card"><h1>Couldn't load the data</h1><p class="muted">Try refreshing. (${esc(e.message)})</p></div>`;
  } finally {
    if (current === routeVersion) main.removeAttribute("aria-busy");
  }
}
window.addEventListener("hashchange", route);
window.addEventListener("DOMContentLoaded", () => {
  $(".skip").addEventListener("click", (event) => {
    event.preventDefault();
    $("#main").focus();
    $("#main").scrollIntoView();
  });
  $(".top").addEventListener("click", (event) => {
    const link = event.target.closest("a");
    if (link?.hash !== location.hash || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    $("main h1")?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });
  route();
});
const thru = () => "Thru " + shortDate(META.thru);

/* ------------------------------------------------------------------ modal */
function openModal(html, cls = "", opener = document.activeElement) {
  const root = $("#modal-root");
  const dlg = document.createElement("dialog");
  dlg.className = `dialog ${cls}`;
  dlg.innerHTML = `<div class="dialog-inner">${html}</div>`;
  root.append(dlg);
  dlg.showModal();
  document.body.classList.add("modal-open");
  dlg.addEventListener("click", (event) => { if (event.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => {
    if (dlg.contains(explanation?.note)) closeExplanation();
    dlg.remove();
    if (!$("dialog[open]", root)) document.body.classList.remove("modal-open");
    if (opener.isConnected) opener.focus({ preventScroll: true });
  });
  $(".close", dlg).addEventListener("click", () => dlg.close());
  return dlg;
}
const closeBtn = '<button type="button" class="close" aria-label="Close" autofocus>' + CLOSE + "</button>";
async function openDetails(button, resource, render) {
  if (button.hasAttribute("aria-busy")) return;
  button.setAttribute("aria-busy", "true");
  try {
    const data = await resource();
    if (button.isConnected && !button.closest("dialog:not([open])")) render(data, button);
  } catch {
    if (button.isConnected && !button.closest("dialog:not([open])")) {
      openModal(`<header class="dialog-head"><h2>Couldn't load the data</h2>${closeBtn}</header><p class="muted">Try again.</p>`, "narrow", button)
        .setAttribute("aria-label", "Couldn't load the data");
    }
  } finally {
    button.removeAttribute("aria-busy");
  }
}

/* ------------------------------------------------------------------ rankings */
const RANK_PAGE_SIZE = 25;
const RK = { view: "teams", q: "", conf: "", key: { teams: "net", players: "bsp" }, dir: { teams: -1, players: -1 }, page: 0 };
const TEAM_COLS = [
  ["rn", "#", "Overall rank by net rating.", 1], ["name", "Team", "Click a team for its details.", 1],
  ["net", "Net", "Offense minus defense: points per 100 possessions better than an average D1 team.", -1],
  ["conf", "Conf", "Conference this season.", 1], ["rec", "Record", "Wins and losses vs Division I opponents.", -1],
  ["o", "Offense", "Points scored per 100 possessions vs an average defense. Small grey number = rank.", -1],
  ["d", "Defense", "Points allowed per 100 possessions vs an average offense. Lower is better. Small grey number = rank.", 1],
  ["t", "Pace", "Possessions per 40 minutes vs an average opponent. Small grey number = rank.", -1],
  ["dw", "Δ week", "Rank change since last week. Blue ▲ moved up, orange ▼ moved down.", -1]];
const PLAYER_COLS = [
  ["i", "#", "Rank by the column you sort.", 1], ["name", "Player", "Click a player to open his team.", 1],
  ["bsp", "BSP", "Box Score Production: a Game Score-style total of a player's box-score stats per game, adjusted for minutes. It measures production, not impact or efficiency, and isn't opponent-adjusted. Players averaging 8+ minutes.", -1],
  ["team", "Team", "", 1], ["conf", "Conf", "", 1], ["g", "G", "Games played.", -1], ["mpg", "MPG", "Minutes per game.", -1],
  ["pts", "PTS", "Points per game.", -1], ["reb", "REB", "Rebounds per game.", -1], ["ast", "AST", "Assists per game.", -1]];

function renderRankings(main, teams, players) {
  const confs = Array.from(new Set(teams.map((t) => t.conf).filter(Boolean))).sort();
  main.innerHTML = `${pageHead("Rankings", thru(), `<button type="button" class="cta" id="mu-open"><svg width="17" height="17" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M2 4h10M8 1l4 3-4 3m6 5H4m4-3-4 3 4 3"/></svg>Predict a matchup</button>`)}
  <section class="panel rankings" aria-label="Rankings">
    <div class="rank-tools">
      <div class="pill-group" role="group" aria-label="Ranking type" id="rk-view">
        <button type="button" data-v="teams">Teams</button>
        <button type="button" data-v="players">Players</button>
      </div>
      <div class="rank-filters">
        <label class="search">${SEARCH}<input type="search" id="rk-q" value="${esc(RK.q)}"></label>
        <select id="rk-conf" aria-label="Conference"><option value="">All conferences</option>${confs.map((c) => `<option ${c === RK.conf ? "selected" : ""}>${esc(c)}</option>`).join("")}</select>
      </div>
    </div>
    ${scrollHint}<div class="table-wrap" tabindex="0" aria-label="Rankings table, scroll for more columns" role="region"><table class="data rank-table"><thead><tr id="rk-head"></tr></thead><tbody id="rk-body"></tbody></table></div>
    <div class="table-footer">
      <p class="table-count" id="rk-count" role="status"></p>
      <div class="row pager" role="group" aria-label="Rankings pages">
        <button class="btn-outline" type="button" id="rk-prev">${chevron(false)}Previous</button>
        <button class="btn-outline" type="button" id="rk-next">Next${chevron(true)}</button>
      </div>
    </div>
  </section>`;
  const search = $("#rk-q"), wrap = $(".table-wrap", main);
  const draw = () => drawRankRows(RK.view === "teams" ? teams : players);
  const reset = () => { RK.page = 0; draw(); };
  const drawView = () => {
    $$("#rk-view button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.v === RK.view));
    search.placeholder = `Search ${RK.view}`;
    search.setAttribute("aria-label", search.placeholder);
    drawRankHead();
    draw();
  };
  $("#rk-view").addEventListener("click", (e) => {
    const view = e.target.closest("button")?.dataset.v;
    if (!view || RK.view === view) return;
    RK.view = view;
    RK.page = 0;
    wrap.scrollLeft = 0;
    drawView();
  });
  search.addEventListener("input", () => { RK.q = search.value; reset(); });
  $("#rk-conf").addEventListener("change", (e) => { RK.conf = e.target.value; reset(); });
  $("#rk-head").addEventListener("click", (e) => {
    const button = e.target.closest(".sort");
    if (!button) return;
    const v = RK.view, k = button.dataset.k;
    if (RK.key[v] === k) RK.dir[v] *= -1;
    else {
      RK.key[v] = k;
      RK.dir[v] = (v === "teams" ? TEAM_COLS : PLAYER_COLS).find((c) => c[0] === k)[3];
    }
    updateRankSort();
    reset();
  });
  $("#rk-body").addEventListener("click", handleTeamClick);
  [["#rk-prev", -1], ["#rk-next", 1]].forEach(([id, delta]) => {
    $(id).addEventListener("click", (e) => {
      if (e.currentTarget.getAttribute("aria-disabled") === "true") return;
      RK.page += delta;
      draw();
      wrap.focus({ preventScroll: true });
      wrap.scrollIntoView({ block: "nearest" });
    });
  });
  $("#mu-open").addEventListener("click", (e) =>
    openDetails(e.currentTarget, () => load("matchup.json"), (matchup, button) => openMatchup(matchup, teams, button)));
  drawView();
}

function drawRankHead() {
  const cols = RK.view === "teams" ? TEAM_COLS : PLAYER_COLS;
  $("#rk-head").innerHTML = cols.map(([k, label, tip]) => `<th scope="col"${k === "conf" || k === "team" ? ' class="text-col"' : ""}><span class="column-label">${
    k === "i" ? label : `<button type="button" class="sort" data-k="${k}">${label}<span class="sort-mark" aria-hidden="true"></span></button>`
  }${tip ? info(tip) : ""}</span></th>`).join("");
  updateRankSort();
}

function updateRankSort() {
  $$("#rk-head .sort").forEach((button) => {
    const header = button.closest("th"), active = button.dataset.k === RK.key[RK.view], descending = RK.dir[RK.view] === -1;
    if (active) header.setAttribute("aria-sort", descending ? "descending" : "ascending");
    else header.removeAttribute("aria-sort");
    $(".sort-mark", button).textContent = active ? (descending ? "↓" : "↑") : "↕";
  });
}

function sorted(list, key, dir) {
  const val = (x) => key === "rec" ? x.w / Math.max(1, x.w + x.l) : x[key];
  return list.slice().sort((a, b) => {
    const x = val(a), y = val(b);
    if (x == null && y == null) return 0; if (x == null) return 1; if (y == null) return -1;
    if (typeof x === "string") return dir * x.localeCompare(y);
    return dir * (x - y);
  });
}

function drawRankRows(source) {
  const v = RK.view, key = RK.key[v], q = RK.q.trim().toLowerCase();
  const B = (k) => (k === key ? " is-sorted" : "");
  const list = sorted(source.filter((item) =>
    (!RK.conf || item.conf === RK.conf) &&
    (v === "teams" ? item.name : item.name + " " + item.team).toLowerCase().includes(q)), key, RK.dir[v]);
  const start = RK.page * RANK_PAGE_SIZE, end = Math.min(start + RANK_PAGE_SIZE, list.length);
  const shown = list.slice(start, end);
  let html = "";
  if (v === "teams") {
    html = shown.map((t) => `<tr>
      <td class="${B("rn")}">${t.rn}</td>
      <th scope="row" class="${B("name")}"><button type="button" class="team-link" data-t="${t.id}">${esc(t.name)}</button></th>
      <td class="${B("net")}">${signed(t.net)}</td>
      <td class="conf text-col${B("conf")}">${esc(t.conf)}</td>
      <td class="${B("rec")}">${t.w}-${t.l}</td>
      <td class="${B("o")}${t.ro <= 25 ? " hl" : ""}">${t.o.toFixed(1)}<sup class="rk">${t.ro}</sup></td>
      <td class="${B("d")}${t.rd <= 25 ? " hl" : ""}">${t.d.toFixed(1)}<sup class="rk">${t.rd}</sup></td>
      <td class="${B("t")}">${t.t.toFixed(1)}<sup class="rk">${t.rt}</sup></td>
      <td class="${B("dw")} ${t.dw > 0 ? "blue" : t.dw < 0 ? "orange" : "muted"}">${t.dw > 0 ? "▲" + t.dw : t.dw < 0 ? "▼" + -t.dw : "–"}</td></tr>`).join("");
  } else {
    html = shown.map((p, i) => `<tr>
      <td>${start + i + 1}</td>
      <th scope="row" class="${B("name")}"><button type="button" class="team-link" data-t="${p.tid}" aria-label="${esc(p.name)}: open ${esc(p.team)} team details">${esc(p.name)}</button></th>
      <td class="${B("bsp")}">${p.bsp.toFixed(1)}</td>
      <td class="text-col${B("team")}"><button type="button" class="team-link" data-t="${p.tid}">${esc(p.team)}</button></td>
      <td class="conf text-col${B("conf")}">${esc(p.conf)}</td>
      <td class="${B("g")}">${p.g}</td><td class="${B("mpg")}">${p.mpg.toFixed(1)}</td>
      <td class="${B("pts")}">${p.pts.toFixed(1)}</td><td class="${B("reb")}">${p.reb.toFixed(1)}</td><td class="${B("ast")}">${p.ast.toFixed(1)}</td></tr>`).join("");
  }
  $("#rk-body").innerHTML = html || `<tr><td colspan="${v === "teams" ? 9 : 10}" class="empty">No ${v} match.</td></tr>`;
  $("#rk-count").textContent = list.length ? `${(start + 1).toLocaleString()}–${end.toLocaleString()} of ${list.length.toLocaleString()} ${v}` : `0 ${v}`;
  $("#rk-prev").setAttribute("aria-disabled", RK.page === 0);
  $("#rk-next").setAttribute("aria-disabled", end >= list.length);
}

/* ------------------------------------------------------------------ team pop-up */
function handleTeamClick(event) {
  const button = event.target.closest(".team-link");
  if (button) openDetails(button, () => load("team/" + button.dataset.t + ".json"), openTeam);
}

let teamDialogCount = 0;
function openTeam(t, opener) {
  const played = t.sched.filter((s) => s.res), upcoming = t.sched.filter((s) => !s.res);
  let expanded = false;
  const scheduleId = "tm-games-" + ++teamDialogCount;
  const dlg = openModal(`
    <header class="dialog-head">
      <div><h2>${esc(t.name)}</h2><p class="muted">${esc(t.conf)} · ${t.w}-${t.l} · thru ${shortDate(META.thru)}</p></div>${closeBtn}
    </header>
    <div class="strip">
      <div><div class="lbl">Net ${info("Offense minus defense, points per 100 possessions vs an average D1 team.")}</div><div class="big">${signed(t.net)}<sup>${t.rn}</sup></div></div>
      <div><div class="lbl">Offense ${info("Points scored per 100 possessions vs an average defense.")}</div><div class="big">${t.o.toFixed(1)}<sup>${t.ro}</sup></div></div>
      <div><div class="lbl">Defense ${info("Points allowed per 100 possessions vs an average offense. Lower is better.")}</div><div class="big">${t.d.toFixed(1)}<sup>${t.rd}</sup></div></div>
      <div><div class="lbl">Pace ${info("Possessions per 40 minutes.")}</div><div class="big">${t.t.toFixed(1)}<sup>${t.rt}</sup></div></div>
    </div>
    <section class="stack"><div class="row between"><h3>National rank over time</h3><div class="legend"><span class="orange">━ Offense rank</span><span class="blue">━ Defense rank</span></div></div><div class="team-chart"></div></section>
    <section class="stack"><h3>Schedule and results</h3><div class="team-schedule stack"></div></section>
    <section class="stack"><h3>Roster</h3>
      <div class="table-wrap ruled" tabindex="0" role="region" aria-label="Team roster"><table class="data"><thead><tr>
        <th>Player</th><th>G</th><th>MPG</th><th>Starter ${info("Started at least half of the games he played.")}</th><th>BSP ${info("Box Score Production per game. Not impact or efficiency; not opponent-adjusted.")}</th><th>PTS</th><th>REB</th><th>AST</th></tr></thead><tbody>
        ${t.roster.map((p) => `<tr><td>${esc(p.name)}</td><td>${p.g}</td><td>${p.mpg.toFixed(1)}</td><td>${p.st ? "✓" : ""}</td><td class="b">${p.bsp.toFixed(1)}</td><td>${p.pts.toFixed(1)}</td><td>${p.reb.toFixed(1)}</td><td>${p.ast.toFixed(1)}</td></tr>`).join("")}
      </tbody></table></div></section>`, "", opener);
  dlg.setAttribute("aria-label", t.name + " team details");
  const chart = $(".team-chart", dlg);
  const stopChart = watchChart(chart, () => { chart.innerHTML = rankChart(t.hist, chart.clientWidth); });
  dlg.addEventListener("close", stopChart, { once: true });
  const draw = () => {
    const rows = played.concat(expanded ? upcoming : upcoming.slice(0, 3));
    const fmtSpread = (x) => x == null ? "—" : x === 0 ? "PK" : signed(x, 1);
    $(".team-schedule", dlg).innerHTML = `<div class="table-wrap ruled" id="${scheduleId}" tabindex="0" role="region" aria-label="Team schedule"><table class="data" style="min-width: 820px"><thead><tr>
      <th>Date</th><th>Site ${info("vs = home, at = away, N = neutral court.")}</th><th>Opponent ${info("Grey number = opponent's current rank.")}</th>
      <th>Result ${info("Final score, " + t.name + " first. Upcoming games show the model's projected score.")}</th><th>Vegas ${info("Closing spread for " + t.name + ". Upcoming lines post about a day before tip.")}</th>
      <th>Model ${info("The model's spread for " + t.name + ", made before the game. Blank before Dec 1: the model uses no preseason or prior-season data, so it waits until teams have played a few games.")}</th>
      <th>Edge ${info("Points between the model and the closing spread. 4+ is a bet.")}</th><th>Pick ${info("The side the model favored against the spread. Blue ✓ covered, orange ✗ didn't.")}</th></tr></thead><tbody>
      ${rows.map((s) => {
        const ms = s.model ? s.model[1] - s.model[0] : null;
        const res = s.res ? esc(s.res) : (s.model ? `<span class="muted">Proj ${s.model[0]}-${s.model[1]}</span>` : '<span class="muted">—</span>');
        const pick = s.pick ? (s.pr == null ? esc(s.pick) : `<span class="${s.pr ? "res-w" : "res-l"}">${s.pr ? "✓" : "✗"} ${esc(s.pick)}</span>`) : "—";
        return `<tr><td>${shortDate(s.d)}</td><td class="muted">${s.site === "H" ? "vs" : s.site === "A" ? "at" : "N"}</td>
          <td><button type="button" class="team-link" data-t="${s.oid}">${esc(s.opp)}</button>${s.orank ? `<sup class="rk">${s.orank}</sup>` : ""}</td>
          <td>${res}</td><td>${fmtSpread(s.vegas)}</td><td>${ms == null ? "—" : fmtSpread(ms)}</td>
          <td class="${s.bet ? "b" : ""}">${s.edge == null ? "—" : s.edge.toFixed(1)}</td><td>${pick}</td></tr>`;
      }).join("")}
    </tbody></table></div>
    ${upcoming.length > 3 ? `<button type="button" class="linkbtn expand-schedule" aria-expanded="${expanded}" aria-controls="${scheduleId}">${expanded ? "Show fewer games" : "Show all " + upcoming.length + " upcoming games"}</button>` : ""}`;
  };
  $(".team-schedule", dlg).addEventListener("click", (e) => {
    if (e.target.closest(".expand-schedule")) { expanded = !expanded; draw(); $(".expand-schedule", dlg).focus(); }
    else handleTeamClick(e);
  });
  draw();
}

function rankChart(hist, width) {
  if (!hist.length) return '<p class="muted">Not enough games yet.</p>';
  const W = Math.max(160, width - 46), H = width < 500 ? 138 : 200, worst = Math.max(10, ...hist.map((h) => Math.max(h[1], h[2])));
  const step = worst <= 40 ? 10 : worst <= 100 ? 25 : worst <= 200 ? 50 : 100;
  const top = Math.ceil(worst / step) * step;
  const y = (r) => ((r - 1) / (top - 1)) * H, x = (i) => hist.length === 1 ? W / 2 : (i * W) / (hist.length - 1);
  const ticks = [1]; for (let v = step; v <= top; v += step) ticks.push(v);
  const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
  const line = (k, c) => `<polyline points="${hist.map((h, i) => x(i).toFixed(0) + "," + y(h[k]).toFixed(0)).join(" ")}" fill="none" stroke="${c}" stroke-width="3"/>`;
  const last = hist[hist.length - 1];
  return `<svg class="chart" viewBox="-42 -8 ${W + 46} ${H + 33}" role="img" aria-label="Offense rank now ${ord(last[1])}, defense rank now ${ord(last[2])}">
    ${ticks.map((v) => `<line x1="0" y1="${y(v)}" x2="${W}" y2="${y(v)}" stroke="#e7e1d6"/><text x="-8" y="${y(v) + 4}" text-anchor="end" font-size="12" fill="#526176">${ord(v)}</text>`).join("")}
    ${line(2, "#1d4ed8")}${line(1, "#c2410c")}
    <text x="0" y="${H + 19}" font-size="12" fill="#526176">${shortDate(hist[0][0])}</text><text x="${W}" y="${H + 19}" font-size="12" fill="#526176" text-anchor="end">${thru()}</text></svg>`;
}

/* ------------------------------------------------------------------ matchup pop-up */
function openMatchup(m, teams, opener) {
  const byId = {}; teams.forEach((t) => { byId[t.id] = t; });
  const idx = {}; m.teams.forEach((t, i) => { idx[t[0]] = i; });
  const n = m.teams.length, opts = teams.slice().sort((a, b) => a.name.localeCompare(b.name));
  const st = { a: teams[0].id, b: teams[1].id, site: 1 };
  const dlg = openModal(`
    <header class="dialog-head"><h2>Matchup predictor ${info("The model's projected score for a game played today. Both teams on 3 days' rest and starting their most recent starting five. A neutral site gives neither team a home edge.")}</h2>${closeBtn}</header>
    <div class="matchup-grid">
      <label>Team A<select id="mu-a">${opts.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}</select></label>
      <div class="muted matchup-vs">vs</div>
      <label>Team B<select id="mu-b">${opts.map((t) => `<option value="${t.id}">${esc(t.name)}</option>`).join("")}</select></label>
    </div>
    <fieldset id="mu-site" class="venue"><legend>Game site</legend><div class="pills">
      ${[0, 1, 2].map((i) => `<label class="radio-pill"><input type="radio" name="venue" value="${i}" ${i === st.site ? "checked" : ""}><span></span></label>`).join("")}
    </div></fieldset>
    <div id="mu-out" role="status"></div>
    <p class="matchup-updated muted">Updated ${esc(META.updated)}</p>`, "narrow", opener);
  dlg.setAttribute("aria-label", "Matchup predictor");
  $("#mu-a", dlg).value = st.a; $("#mu-b", dlg).value = st.b;
  const get = (a, b) => {
    let i = idx[a], j = idx[b], sw = false;
    if (i > j) { [i, j] = [j, i]; sw = true; }
    const k = (i * (2 * n - i - 1)) / 2 + (j - i - 1), v = m.s.slice(k * 6, k * 6 + 6);
    const res = [[v[0], v[1]], [v[2], v[3]], [v[4], v[5]]];
    return sw ? res.map((p) => [p[1], p[0]]).reverse() : res;
  };
  const draw = () => {
    const A = byId[st.a], B = byId[st.b];
    $$("#mu-site label span", dlg).forEach((label, i) => { label.textContent = [A.name + " home", "Neutral", B.name + " home"][i]; });
    if (st.a === st.b) { $("#mu-out", dlg).innerHTML = '<p class="empty">Pick two different teams.</p>'; return; }
    const [pa, pb] = get(st.a, st.b)[st.site], diff = pa - pb;
    $("#mu-out", dlg).innerHTML = `
      <div class="prediction">
        <p class="prediction-label">Predicted final</p>
        <div><div>${esc(A.name)}</div><strong class="${pa < pb ? "muted" : ""}">${pa}</strong></div>
        <div><div>${esc(B.name)}</div><strong class="${pb < pa ? "muted" : ""}">${pb}</strong></div>
      </div>
      <div class="row prediction-stats">
        <span>Spread <b>${diff === 0 ? "Pick'em" : esc(diff > 0 ? A.name : B.name) + " by " + Math.abs(diff)}</b></span><span>Total <b>${pa + pb}</b></span><span>Pace <b>${((A.t + B.t) / 2).toFixed(1)}</b></span>
      </div>`;
  };
  $("#mu-a", dlg).addEventListener("change", (e) => { st.a = +e.target.value; draw(); });
  $("#mu-b", dlg).addEventListener("change", (e) => { st.b = +e.target.value; draw(); });
  $("#mu-site", dlg).addEventListener("change", (e) => { st.site = +e.target.value; draw(); });
  draw();
}

/* ------------------------------------------------------------------ scoreboard */
const SB = { edge: 4, tab: "rule", band: null };
const grp = (s) => (s === "2027" ? "l" : +s <= 2022 ? "t" : "v");
const seasonLabel = (s) => (+s - 1) + "-" + String(s).slice(2);

function renderScoreboard(main, sb, games) {
  main.innerHTML = `${pageHead("Scoreboard", `2026-27 · ${thru()}`)}
    <section class="panel score-overview" aria-label="Season record">
      <div class="edge-tools">
        <label for="sb-edge">Minimum edge</label>
        <div class="edge-input">
          <input id="sb-edge" class="slider" type="range" min="0" max="10" step="1" value="${SB.edge}">
          <span id="sb-edge-v" class="edge-value" aria-hidden="true"></span>
        </div>
        <button type="button" class="btn-outline" id="sb-off">Official: 4+</button>
      </div>
      <div class="strip" id="sb-strip"></div>
    </section>
    <section class="card stack">
      <div class="row between"><h2>Bankroll, 2026-27 ${info("Running total of units won or lost, risking 1.1 units to win 1 on every qualifying pick.")}</h2>
        <div class="legend"><span class="orange">━ Off-Broadway</span><span>━ All spreads</span><span class="muted">┅ Over/unders</span></div></div>
      <div id="sb-bank"></div>
    </section>
    <section class="card stack">
      <div class="row between"><h2>Win % by edge size ${info("Picks grouped by how far the model was from the closing line. Training: seasons used to build the model. Validation: seasons held back to test it. This season: picks made before games. n = bets. Dashed line: 52.4% break-even. Click a group for its season-by-season record.")}</h2>
        <div class="legend band-legend"><span>Training 2015-16 to 2021-22</span><span>Validation 2022-23 to 2025-26</span><span>This season</span></div></div>
      <div class="pill-group" role="group" aria-label="Pick type" id="sb-tabs">
        ${[["rule", "Off-Broadway"], ["ats", "All spreads"], ["ou", "Over/unders"]].map(([k, l]) => `<button type="button" data-k="${k}">${l}</button>`).join("")}
      </div>
      <div class="bars" id="sb-bars"></div>
      <div id="sb-rep"></div>
    </section>
    <section class="card stack" id="sb-last"></section>`;
  const slider = $("#sb-edge");
  const updateEdge = () => { SB.edge = +slider.value; drawSB(sb); drawBankroll(sb); updateBands(); };
  slider.addEventListener("input", updateEdge);
  $("#sb-off").addEventListener("click", () => { if (SB.edge !== 4) { slider.value = 4; updateEdge(); } });
  $("#sb-tabs").addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (!button || button.dataset.k === SB.tab) return;
    SB.tab = button.dataset.k;
    drawBands(sb);
  });
  $("#sb-bars").addEventListener("click", (e) => {
    const button = e.target.closest(".band");
    if (!button) return;
    SB.band = SB.band === button.dataset.b ? null : button.dataset.b;
    updateBands();
    drawBandReport(sb);
  });
  $("#sb-rep").addEventListener("click", (e) => {
    if (!e.target.closest("#sb-rep-x")) return;
    const button = $$("#sb-bars .band").find((b) => b.dataset.b === SB.band);
    SB.band = null;
    updateBands();
    drawBandReport(sb);
    button?.focus();
  });
  drawSB(sb);
  stopPageChart = watchChart($("#sb-bank"), () => drawBankroll(sb));
  drawBands(sb);
  drawLastNight(sb, games);
}

function drawSB(sb) {
  const t = SB.edge, d = sb.trackers[String(t)];
  $("#sb-edge-v").textContent = t + "+ pts";
  $("#sb-edge").setAttribute("aria-valuetext", t + " or more points");
  $("#sb-off").setAttribute("aria-disabled", t === 4);
  const stat = (lbl, tip, x) => { const u = x.w - 1.1 * x.l;
    return `<div><div class="lbl">${lbl} ${info(tip)}</div><div class="big">${x.w}-${x.l}</div><div class="sm">${pct(x.w, x.l)} · <b class="${u >= 0 ? "blue" : "orange"}">${units(u)}</b> · n=${x.w + x.l}</div></div>`; };
  $("#sb-strip").innerHTML =
    stat("Off-Broadway", "Spread picks in games with no ACC, Big East, Big Ten, Big 12 or SEC team. The official rule uses a 4+ point edge, set Dec 13, 2026. Graded at the closing line, −110.", d.rule) +
    stat("All spreads", "Every spread pick at or above the minimum edge.", d.ats) +
    stat("Over/unders", "Every over/under pick at or above the minimum edge.", d.ou) +
    `<div><div class="lbl">Average miss, margin ${info("Average points between predicted and actual margin, all graded games. Lower is better.")}</div><div class="big">${sb.mae.model.toFixed(2)}</div><div class="sm">Vegas ${sb.mae.vegas.toFixed(2)} · ${sb.mae.n} games</div></div>`;
}

function drawBankroll(sb) {
  const chart = $("#sb-bank"), d = sb.trackers[String(SB.edge)];
  const all = [0].concat(d.rule.cum, d.ats.cum, d.ou.cum), n = sb.days.length;
  const lo = Math.floor(Math.min(...all) / 10) * 10 - 5, hi = Math.max(5, Math.ceil(Math.max(...all) / 10) * 10 + 5);
  const w = Math.max(170, chart.clientWidth - 46), h = w < 500 ? 155 : 235;
  const Y = (v) => ((hi - v) / (hi - lo)) * h, X = (i) => (i * w) / Math.max(1, n);
  const pts = (c) => [0].concat(c).map((v, i) => X(i).toFixed(0) + "," + Y(v).toFixed(1)).join(" ");
  const step = w < 500 && hi - lo > 60 ? 20 : 10;
  let grid = ""; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) grid += `<line x1="0" y1="${Y(v)}" x2="${w}" y2="${Y(v)}" stroke="${v === 0 ? "#10213f" : "#e7e1d6"}" ${v === 0 ? 'stroke-dasharray="4 4"' : ""}/><text x="-7" y="${Y(v) + 4}" font-size="12" fill="#526176" text-anchor="end">${v > 0 ? "+" : ""}${v}u</text>`;
  const lastU = (c) => units(c.length ? c[c.length - 1] : 0);
  chart.innerHTML = `<svg class="chart" viewBox="-41 -8 ${w + 46} ${h + 33}" role="img" aria-label="Units since Dec 1: Off-Broadway ${lastU(d.rule.cum)}, all spreads ${lastU(d.ats.cum)}, over/unders ${lastU(d.ou.cum)}">
    ${grid}<polyline points="${pts(d.ou.cum)}" fill="none" stroke="#5b6b86" stroke-width="1.75" stroke-dasharray="5 4"/><polyline points="${pts(d.ats.cum)}" fill="none" stroke="#10213f" stroke-width="1.75"/><polyline points="${pts(d.rule.cum)}" fill="none" stroke="#c2410c" stroke-width="2.75"/>
    <text x="0" y="${h + 19}" font-size="12" fill="#526176">${n ? shortDate(sb.days[0]) : ""}</text><text x="${w}" y="${h + 19}" font-size="12" fill="#526176" text-anchor="end">${n ? shortDate(sb.days[n - 1]) : ""}</text></svg>`;
}

const sum = (dd, g) => Object.keys(dd).filter((k) => grp(k) === g).reduce((a, k) => [a[0] + dd[k][0], a[1] + dd[k][1]], [0, 0]);
function updateBands() {
  $$("#sb-bars .band").forEach((b) => {
    b.setAttribute("aria-pressed", b.dataset.b === SB.band);
    b.classList.toggle("below-edge", Number(b.dataset.up) <= SB.edge);
  });
}

function drawBands(sb) {
  $$("#sb-tabs button").forEach((b) => b.setAttribute("aria-pressed", SB.tab === b.dataset.k));
  const H = (p) => (p == null ? 0 : Math.max(4, Math.round(((Math.min(Math.max(p, 40), 65) - 40) / 25) * 134)));
  const pc = (x) => (x[0] + x[1] ? (100 * x[0]) / (x[0] + x[1]) : null);
  const groups = [["0-2", 2], ["2-4", 4], ["4+", 99], ["6+", 99]];
  const col = (p, cls) => `<span class="bar-col ${cls}"><span>${p == null ? "–" : p.toFixed(1)}</span><span class="bar" style="height: ${H(p)}px"></span></span>`;
  $("#sb-bars").innerHTML = `<span class="be" aria-hidden="true"></span>` + groups.map(([lb, up]) => {
    const dd = sb.bands[SB.tab][lb], T = sum(dd, "t"), V = sum(dd, "v"), L = sum(dd, "l");
    const counts = [T, V, L].map(([w, l]) => (w + l).toLocaleString());
    return `<button type="button" class="band" data-b="${lb}" data-up="${up}" aria-controls="sb-rep" aria-label="Edge ${lb}: training ${pct(...T)} (${counts[0]} bets), validation ${pct(...V)} (${counts[1]} bets), this season ${pct(...L)} (${counts[2]} bets)">
      <span class="band-plot" aria-hidden="true">${col(pc(T), "training")}${col(pc(V), "validation")}${col(pc(L), "current")}</span>
      <span class="lab">${lb}</span><span class="n">n = ${counts.join(" · ")}</span></button>`;
  }).join("");
  updateBands();
  drawBandReport(sb);
}

function drawBandReport(sb) {
  const rep = $("#sb-rep");
  if (!SB.band) { rep.innerHTML = ""; return; }
  const dd = sb.bands[SB.tab][SB.band], name = { rule: "Off-Broadway", ats: "All spreads", ou: "Over/unders" }[SB.tab];
  const row = (label, w, l, strong, live) => { const u = w - 1.1 * l, p = w + l ? (100 * w) / (w + l) : 0;
    return `<tr style="font-weight: ${strong ? 700 : 400}"><td>${label}</td><td>${w}-${l}</td><td>${pct(w, l)}</td><td class="${u >= 0 ? "blue" : "orange"}">${units(u)}</td>
      <td style="width: 40%"><div class="meter"><i style="width: ${Math.min(100, Math.max(0, ((p - 25) / 50) * 100)).toFixed(0)}%; background: ${live ? "#ff7a2f" : "#10213f"}"></i><b></b></div></td></tr>`; };
  let body = "";
  [["t", "Training"], ["v", "Validation"]].forEach(([g, label]) => {
    Object.keys(dd).filter((k) => grp(k) === g).sort().forEach((k) => { body += row(seasonLabel(k), dd[k][0], dd[k][1], false, false); });
    const x = sum(dd, g); body += row(label + " total", x[0], x[1], true, false);
  });
  const L = sum(dd, "l"); body += row("This season (2026-27)", L[0], L[1], true, true);
  rep.innerHTML = `<div class="report stack">
    <div class="row between"><h3>${name}, edge ${SB.band} pts, season by season</h3><button type="button" class="btn-outline" id="sb-rep-x">${CLOSE} Close</button></div>
    <div class="table-wrap" tabindex="0" aria-label="Season-by-season record" role="region"><table class="lite"><thead><tr><th>Season</th><th>Record</th><th>Win %</th><th>Units</th><th><span class="sr-only">Win rate chart</span></th></tr></thead><tbody>${body}</tbody></table></div></div>`;
}

function drawLastNight(sb, games) {
  const day = sb.last, list = (games[day] || []).filter((g) => g.ob && g.ae >= 4).sort((a, b) => b.ae - a.ae);
  const w = list.filter((g) => g.ar === 1).length, l = list.filter((g) => g.ar === 0).length;
  $("#sb-last").innerHTML = `<div class="row between"><h2>Last night's Off-Broadway bets</h2><span class="muted">${day ? shortDate(day) + " · " + w + "-" + l : ""}</span></div>
    <div class="table-wrap" tabindex="0" aria-label="Last night's bets" role="region"><table class="lite"><thead><tr><th>Pick</th><th>Game</th><th>Edge</th><th>Result</th></tr></thead><tbody>
    ${list.map((g) => `<tr><td>${esc(g.pk)}</td><td class="muted">${esc(g.a)} at ${esc(g.h)}</td><td>${g.ae.toFixed(1)}</td><td>${resCell(g.ar, true)}</td></tr>`).join("") || '<tr><td colspan="4" class="muted">No Off-Broadway bets.</td></tr>'}
    </tbody></table></div>
    ${day ? `<button type="button" class="linkbtn" id="sb-all">See all ${shortDate(day)} games ${chevron(true)}</button>` : ""}`;
  $("#sb-all")?.addEventListener("click", () => openDayGames(day, games[day] || []));
}
const resCell = (r, fin) => (!fin ? '<span class="muted">Upcoming</span>' : r == null ? '<span class="muted">—</span>' : r ? '<span class="res-w">✓ Won</span>' : '<span class="res-l">✗ Lost</span>');

function openDayGames(day, list) {
  const st = { fa: "ob", fb: "ats" };
  const dlg = openModal(`<header class="dialog-head"><h2>${shortDate(day)} games</h2>${closeBtn}</header>
    <div class="game-filters"><div class="pills" role="group" aria-label="Game filters" id="dg-a">${choiceButtons([["ob", "Off-Broadway bets"], ["e4", "All 4+ edges"], ["all", "All games"]])}</div>
    <div class="pill-group" role="group" aria-label="Line type" id="dg-b">${choiceButtons(LINE_TYPES)}</div></div>
    <div id="dg-t" class="table-wrap" tabindex="0" role="region" aria-label="Games table"></div>`);
  dlg.setAttribute("aria-label", shortDate(day) + " games");
  const draw = () => {
    const isA = st.fb === "ats";
    const nOB = list.filter((g) => g.ob && g.ae >= 4).length, nE = list.filter((g) => (isA ? g.ae : g.te) >= 4).length;
    $$("#dg-a button", dlg).forEach((b, i) => { b.textContent = `${[GAME_TYPES[2][1], "All 4+ edges", GAME_TYPES[0][1]][i]} (${[nOB, nE, list.length][i]})`; });
    setChoice($("#dg-a", dlg), st.fa);
    setChoice($("#dg-b", dlg), st.fb);
    $("#dg-t", dlg).innerHTML = gamesTable(filterGames(list, st.fa, st.fb, ""), st.fb, false);
  };
  bindChoice($("#dg-a", dlg), (k) => { st.fa = k; draw(); });
  bindChoice($("#dg-b", dlg), (k) => { st.fb = k; draw(); });
  draw();
}

const GAME_TYPES = [["all", "All games"], ["e4", "4+ edges"], ["ob", "Off-Broadway bets"]];
const LINE_TYPES = [["ats", "Spreads"], ["tot", "Over/unders"]];
const choiceButtons = (options) => options.map(([k, label]) => `<button type="button" class="pill" data-k="${k}">${label}</button>`).join("");
function setChoice(group, value) {
  $$("button", group).forEach((b) => b.setAttribute("aria-pressed", b.dataset.k === value));
}
function bindChoice(group, change) {
  group.addEventListener("click", (e) => {
    const button = e.target.closest("button");
    if (button && button.getAttribute("aria-pressed") !== "true") change(button.dataset.k);
  });
}

function filterGames(list, fa, fb, q) {
  const isA = fb === "ats";
  let gl = list.filter((g) => fa === "all" || (fa === "ob" ? g.ob && g.ae >= 4 : (isA ? g.ae : g.te) >= 4));
  if (q) gl = gl.filter((g) => (g.a + " " + g.h).toLowerCase().includes(q));
  if (fa !== "all") gl = gl.slice().sort((a, b) => (isA ? b.ae - a.ae : b.te - a.te));
  return gl;
}

function gamesTable(gl, fb, withTip) {
  const isA = fb === "ats";
  if (!gl.length) return '<p class="empty">No games match.</p>';
  return `<table class="lite games-table"><thead><tr>${withTip ? "<th>Tip (ET)</th>" : ""}<th>Game</th><th>Model ${info("The model's projected score, made before the game.")}</th><th>${isA ? "Vegas spread" : "Vegas total"}</th><th>Edge ${info("Points between the model and the closing line. 4+ is a bet. Lines post about a day before tip.")}</th><th>Pick</th><th>Result</th></tr></thead><tbody>
    ${gl.map((g) => { const fin = g.hp != null, at = g.n ? " vs " : " at ", e = isA ? g.ae : g.te;
      const game = fin ? `${esc(g.a)} ${g.ap}${at}${esc(g.h)} ${g.hp}` : `${esc(g.a)}${at}${esc(g.h)}`;
      const line = isA ? (g.sp == null ? "—" : esc(g.sp <= 0 ? g.h + " " + (g.sp === 0 ? "PK" : g.sp) : g.a + " −" + g.sp).replace("−-", "−")) : (g.tl == null ? "—" : "O/U " + g.tl);
      return `<tr>${withTip ? `<td class="muted game-time">${esc(g.tip)}</td>` : ""}<th scope="row">${game}</th><td class="muted">${g.ma == null ? "—" : esc(g.a) + " " + g.ma + ", " + esc(g.h) + " " + g.mh}</td>
        <td>${line}</td><td style="font-weight: ${e != null && e >= 4 ? 700 : 400}">${e == null ? "—" : e.toFixed(1)}</td><td>${esc((isA ? g.pk : g.tp) || "—")}</td><td>${fin ? resCell(isA ? g.ar : g.tr, true) : resCell(null, false)}</td></tr>`; }).join("")}
    </tbody></table>`;
}

/* ------------------------------------------------------------------ games */
const GM = { day: null, ws: null, fa: "all", fb: "ats", q: "" };
function offsetDate(key, n) {
  const d = parseD(key);
  d.setDate(d.getDate() + n);
  return keyD(d);
}
const weekOf = (key) => offsetDate(key, -parseD(key).getDay());
function renderGames(main, games) {
  const days = Object.keys(games).sort(), today = META.asof;
  if (!GM.day) GM.day = games[today]?.length ? today : days.filter((d) => d <= today && games[d].length).pop() || days[0] || today;
  if (!GM.ws) GM.ws = weekOf(GM.day);
  const minWeek = weekOf(days[0] && days[0] < today ? days[0] : today);
  const maxWeek = weekOf(days.at(-1) && days.at(-1) > today ? days.at(-1) : today);
  main.innerHTML = `${pageHead("Games")}
    <section class="panel calendar" aria-label="Game calendar">
      <div class="calendar-tools">
        <h2 id="gm-month" aria-live="polite"></h2>
        <div class="row calendar-nav">
          <button type="button" class="btn-outline" id="gm-today">Today</button>
          <button type="button" class="round" id="gm-prev" aria-label="Previous week">${chevron(false)}</button>
          <button type="button" class="round" id="gm-next" aria-label="Next week">${chevron(true)}</button>
        </div>
      </div>
      <div class="week" role="group" aria-label="Pick a day" id="gm-week"></div>
    </section>
    <section class="panel game-results" aria-labelledby="gm-date">
      <div class="results-heading"><h2 id="gm-date"></h2><p id="gm-count" class="table-count" role="status"></p></div>
      <div class="game-filters">
        <div class="pills" role="group" aria-label="Game filters" id="gm-a">${choiceButtons(GAME_TYPES)}</div>
        <div class="pill-group" role="group" aria-label="Line type" id="gm-b">${choiceButtons(LINE_TYPES)}</div>
        <label class="search">${SEARCH}<input type="search" id="gm-q" placeholder="Search team" aria-label="Search team" value="${esc(GM.q)}"></label>
      </div>
      ${scrollHint}<div id="gm-t" class="table-wrap" tabindex="0" role="region" aria-label="Games table, scroll for more columns"></div>
    </section>`;
  const shift = (n) => {
    const next = offsetDate(GM.ws, n * 7);
    if (next < minWeek || next > maxWeek) return;
    GM.ws = next;
    const corresponding = offsetDate(GM.day, n * 7);
    const inWeek = days.filter((d) => d >= next && d <= offsetDate(next, 6) && games[d].length);
    GM.day = games[corresponding]?.length ? corresponding : (n < 0 ? inWeek.at(-1) : inWeek[0]) || next;
    draw();
  };
  $("#gm-prev").addEventListener("click", () => shift(-1));
  $("#gm-next").addEventListener("click", () => shift(1));
  $("#gm-today").addEventListener("click", () => { if (GM.day !== today) { GM.day = today; GM.ws = weekOf(today); draw(); } });
  $("#gm-q").addEventListener("input", (e) => { GM.q = e.target.value; drawTable(); });
  bindChoice($("#gm-a"), (k) => { GM.fa = k; drawTable(); });
  bindChoice($("#gm-b"), (k) => { GM.fb = k; drawTable(); });
  $("#gm-week").addEventListener("click", (e) => {
    const button = e.target.closest(".day");
    if (!button || button.disabled || GM.day === button.dataset.k) return;
    GM.day = button.dataset.k;
    draw();
    $(`#gm-week [data-k="${GM.day}"]`).focus();
  });
  const drawTable = () => {
    setChoice($("#gm-a"), GM.fa);
    setChoice($("#gm-b"), GM.fb);
    const list = games[GM.day] || [];
    const future = list.length && list.every((g) => g.hp == null);
    const gl = filterGames(list, GM.fa, GM.fb, GM.q.trim().toLowerCase());
    $("#gm-count").textContent = `${gl.length}${gl.length !== list.length ? " of " + list.length : ""} ${list.length === 1 ? "game" : "games"}`;
    $("#gm-t").innerHTML = !list.length ? '<p class="empty">No games scheduled for this date.</p>'
      : !gl.length && future && GM.fa !== "all" && !GM.q.trim() ? '<p class="empty">Picks appear once lines post, about a day before tip.</p>' : gamesTable(gl, GM.fb, true);
  };
  const draw = () => {
    const s = parseD(GM.ws), e = new Date(s); e.setDate(s.getDate() + 6);
    $("#gm-month").textContent = s.getMonth() === e.getMonth() ? MONTHS[s.getMonth()] + " " + s.getFullYear()
      : `${MON[s.getMonth()]}${s.getFullYear() !== e.getFullYear() ? " " + s.getFullYear() : ""} – ${MON[e.getMonth()]} ${e.getFullYear()}`;
    $("#gm-date").textContent = parseD(GM.day).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
    $("#gm-today").setAttribute("aria-pressed", GM.day === today);
    $("#gm-prev").setAttribute("aria-disabled", GM.ws <= minWeek);
    $("#gm-next").setAttribute("aria-disabled", GM.ws >= maxWeek);
    let html = "";
    for (let i = 0; i < 7; i++) {
      const d = new Date(s); d.setDate(s.getDate() + i); const k = keyD(d), g = games[k] || [];
      let sub = "", cls = "muted";
      if (g.length) {
        const done = g.filter((x) => x.hp != null);
        if (done.length) { const b = done.filter((x) => x.ob && x.ae >= 4), w = b.filter((x) => x.ar === 1).length, l = b.filter((x) => x.ar === 0).length; sub = w + "-" + l; cls = w > l ? "blue" : w < l ? "orange" : "muted"; }
        else sub = g.length + " games";
      }
      html += `<button type="button" class="day" ${k === today ? 'aria-current="date"' : ""} aria-pressed="${k === GM.day}" ${g.length ? "" : "disabled"} data-k="${k}" aria-label="${MONTHS[d.getMonth()]} ${d.getDate()}, ${g.length ? g.length + " games" : "no games"}">
        <span class="dow">${DOW[d.getDay()]}</span><span class="num">${d.getDate()}</span><span class="rec ${cls}">${sub}</span></button>`;
    }
    $("#gm-week").innerHTML = html;
    drawTable();
  };
  draw();
}

/* ------------------------------------------------------------------ method & data */
function renderMethod(main, sb) {
  const rec = (k, s) => { const x = (sb.bands[k]["4+"] || {})[s] || [0, 0]; return x; };
  const seasons = Object.keys(sb.bands.rule["4+"]).sort();
  let rows = "";
  [["Training", (s) => +s <= 2022], ["Validation", (s) => +s >= 2023 && +s <= 2026], ["This season", (s) => s === "2027"]].forEach(([g, f]) => {
    rows += `<tr class="grp"><th colspan="6" scope="colgroup">${g}</th></tr>`;
    const tot = { rule: [0, 0], ats: [0, 0], ou: [0, 0] }, ss = seasons.filter(f);
    ss.forEach((s) => {
      const r = rec("rule", s), a = rec("ats", s), o = rec("ou", s), u = r[0] - 1.1 * r[1];
      ["rule", "ats", "ou"].forEach((k) => { const x = rec(k, s); tot[k][0] += x[0]; tot[k][1] += x[1]; });
      rows += `<tr><td>${seasonLabel(s)}${s === "2027" ? " (thru " + shortDate(META.thru) + ")" : ""}</td><td>${r[0]}-${r[1]}</td><td>${pct(...r)}</td><td class="${u >= 0 ? "blue" : "orange"}" style="font-weight: 600">${units(u)}</td><td>${pct(...a)}</td><td>${pct(...o)}</td></tr>`;
    });
    if (ss.length > 1) { const u = tot.rule[0] - 1.1 * tot.rule[1];
      rows += `<tr class="tot"><td>${g} total</td><td>${tot.rule[0]}-${tot.rule[1]}</td><td>${pct(...tot.rule)}</td><td class="${u >= 0 ? "blue" : "orange"}">${units(u)}</td><td>${pct(...tot.ats)}</td><td>${pct(...tot.ou)}</td></tr>`; }
  });
  const step = (n, t, d) => `<li><span class="num">${n}</span><div><div class="t">${t}</div><div class="d">${d}</div></div></li>`;
  const term = (t, d) => `<div><dt>${t}</dt><dd>${d}</dd></div>`;
  const toc = [["short", "The short version"], ["how", "How a prediction is made"], ["inputs", "What the model uses"], ["bets", "The bets"], ["tested", "How it was tested"], ["limits", "Limitations"], ["data", "Data & updates"], ["terms", "Glossary"]];
  main.innerHTML = `${pageHead("Method &amp; data")}<div class="method">
  <nav class="toc" aria-label="On this page"><div class="h">On this page</div>${toc.map(([i, t]) => `<a href="#method/${i}" data-sec="${i}">${esc(t)}</a>`).join("")}</nav>
  <div class="prose">
  <section id="short" class="card"><h2>The short version</h2>
    <p>Every team gets an offense, defense and pace rating built only from this season's games. A second model turns two teams' ratings, plus lineups, rest, travel and recent shooting, into a projected score for each game.</p>
    <p>When that projection differs from the Vegas closing line by 4 or more points, it's a pick. The official tracker, <b>Off-Broadway</b>, counts only spread picks in games without a power-conference team.</p>
    <p style="margin: 0">Vegas lines are only used to grade picks. The model never sees them.</p></section>
  <section id="how" class="card"><h2>How a prediction is made</h2><ol class="steps">
    ${step(1, "Rate every team", "Each morning, a ridge regression fits every Division I game played so far this season. It estimates each team's points scored and allowed per 100 possessions, and its pace, after adjusting for opponent strength and home court.")}
    ${step(2, "Add game context", "A gradient-boosted tree model (LightGBM) combines both teams' ratings with lineups, rest, travel, recent form and shooting luck. It learns from every season since 2007-08: the training seasons (2007-08 to 2021-22) built it, 2022-23 to 2025-26 were held back to validate it, and then all of them were used for the live season.")}
    ${step(3, "Project the score", "The model outputs each team's points, which give a projected margin and total. Spreads and totals use separate models.")}
    ${step(4, "Compare with Vegas", "The projection is compared with the closing line. The gap is the edge. Edges of 4+ points are picks, graded at −110.")}
  </ol></section>
  <section id="inputs" class="card"><h2>What the model uses</h2><p>About 100 inputs per game, each for both teams. Grouped:</p>
    <div class="groups">
      <div><b>Team strength</b><p>Opponent-adjusted offense, defense and pace ratings, plus a version weighted toward recent games.</p></div>
      <div><b>Shooting profile</b><p>Four factors on both ends: shooting, turnovers, rebounding and free throws, plus 3-point rate.</p></div>
      <div><b>Shooting luck</b><p>How far recent 3-point and free-throw shooting ran above or below what's expected. These tend to even out.</p></div>
      <div><b>Lineups</b><p>Strength of the expected starting five and value of regular starters not starting, from box-score production.</p></div>
      <div><b>Schedule</b><p>Home, away or neutral, days of rest, games in the last week, travel distance and time zones crossed.</p></div>
      <div><b>Totals only</b><p>A Kalman-filter rating that tracks how teams change through the season. It helped totals but not spreads.</p></div>
    </div><p class="muted" style="margin: 14px 0 0; font-size: 15px">Tested and dropped: style matchups and raw unadjusted ratings. Neither helped.</p></section>
  <section id="bets" class="card"><h2>The bets</h2><dl class="terms">
    ${term("Off-Broadway", "The official tracker. Spread picks with an edge of 4+ points in games where neither team is from the ACC, Big East, Big Ten, Big 12 or SEC. The rebuilt Pac-12 (2026-27 on) counts as Off-Broadway. Set Dec 13, 2026.")}
    ${term("Edge", "Points between the model's projection and the closing line. 4+ is a pick. The Scoreboard slider lets you try other cutoffs.")}
    ${term("Closing line", "DraftKings' last line before tip, from ESPN. Picks are graded against it.")}
    ${term("Units", "Each pick risks 1.1 units to win 1, standard −110 pricing. Break-even is 52.4%.")}
  </dl><p class="muted" style="margin: 14px 0 0; font-size: 15px">Spread picks, all over/under picks and every game are tracked too. They're shown for transparency, not as the official record.</p></section>
  <section id="tested" class="card"><h2>How it was tested</h2>
    <p>Lines are available from 2015-16. Each past season was predicted using a model trained <b>only on earlier seasons</b>, then graded at the close, the same way the live picks are.</p>
    <p><b>Training</b> (2015-16 to 2021-22) are the seasons the model was built on. <b>Validation</b> (2022-23 to 2025-26) were held back to check it. Settings were tuned on 2022-23 through 2024-25. <b>This season</b> is the only fully live test.</p>
    <div class="table-wrap" tabindex="0" role="region" aria-label="Season test results"><table class="lite season-table"><thead><tr><th>Season</th><th colspan="3">Off-Broadway (record · win % · units)</th><th>All spreads 4+</th><th>Over/unders 4+</th></tr></thead><tbody>${rows}</tbody></table></div>
    <p class="muted" style="margin: 12px 0 0; font-size: 15px">Predictions start Dec 1 each season. All numbers use last game's starters, as live.</p></section>
  <section id="limits" class="card"><h2>Limitations</h2><ul class="limits">
    <li><b>Starting lineups are guessed.</b> Starters aren't published before tip, so the model assumes each team starts the same five as its last game. In past seasons that lowered Off-Broadway from 54.3% (true starters) to 53.8%.</li>
    <li><b>No picks before Dec 1.</b> Ratings use only this season's games, with no preseason or prior-season data, so November is too noisy to project.</li>
    <li><b>Injuries aren't known.</b> The model only learns someone is out when they miss a start.</li>
    <li><b>One sportsbook.</b> Lines are DraftKings' closing numbers. Other books, or betting earlier, will differ.</li>
    <li><b>The rule was picked with past data in view.</b> Off-Broadway was chosen after studying 2015-16 to 2025-26, so past results may look better than the future will.</li>
    <li><b>Small samples swing.</b> A month of Off-Broadway is about 100 bets. A 45% or 60% month is normal noise.</li>
    <li><b>Box Score Production isn't impact.</b> The player ranking measures box-score output per game, not defense or opponent strength.</li>
    <li><b>Division I only.</b> Games against non-D1 opponents count for rest and travel, but aren't rated or picked.</li>
  </ul></section>
  <section id="data" class="card"><h2>Data &amp; updates</h2><dl class="terms">
    ${term("Games &amp; box scores", "ESPN, via the open-source sportsdataverse (hoopR) package. 2007-08 to today.")}
    ${term("Betting lines", "ESPN's odds feed (DraftKings), 2015-16 to today.")}
    ${term("Conferences", "ESPN's conference for each team in each season.")}
    ${term("Update schedule", "Ratings and picks run each morning, Pacific time, and refresh about an hour before each tip. Results grade after the final. Tip times show in Eastern.")}
    ${term("Failures", "If a run fails, the site keeps the last good data and shows when it was updated.")}
    ${term("Last updated", esc(META.updated))}
  </dl></section>
  <section id="terms" class="card"><h2>Glossary</h2><dl class="terms">
    ${term("Offense / Defense", "Points scored / allowed per 100 possessions against an average D1 team on a neutral floor.")}
    ${term("Net", "Offense minus defense. Higher is better.")}
    ${term("Pace", "Possessions per 40 minutes against an average opponent.")}
    ${term("Box Score Production", "A Game Score-style total of a player's box-score stats per game, adjusted for minutes played. Not opponent-adjusted.")}
    ${term("Model", "The model's projected score for a game, made before tip.")}
  </dl></section></div></div>`;
  $$(".prose h2", main).forEach((h) => { h.tabIndex = -1; });
  $$(".toc a", main).forEach((a) => a.addEventListener("click", (e) => {
    if (location.hash !== a.hash || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    jumpToMethodSection(a.dataset.sec, true);
  }));
}
