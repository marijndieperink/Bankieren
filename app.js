/* De bank stuurt terug naar de hoofdpagina; de afhandeling zit in callback.html */
{ const p = new URLSearchParams(location.search); if (p.get("state") && (p.get("code") || p.get("error"))) location.replace("callback.html" + location.search); }
const $ = (q, r = document) => r.querySelector(q);
const $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const date = (k, o) => pd(k).toLocaleDateString("en-GB", o || { day: "numeric", month: "short" });
const cnt = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const A = (c, o) => `<span class="amt">${money(c, o)}</span>`;
const svg = p => `<svg viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const I = {
  over: svg('<path d="M4 20V13M9 20V7M14 20v-9M19 20V4"/>'),
  act: svg('<path d="M4 7h13M13 3l4 4-4 4M20 17H7M11 13l-4 4 4 4"/>'),
  bills: svg('<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/>'),
  plan: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5V12l6 6"/>'),
  set: svg('<path d="M4 6h10M4 12h16M4 18h7"/><circle cx="17.5" cy="6" r="2"/><circle cx="14.5" cy="18" r="2"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  left: svg('<path d="M15 5l-7 7 7 7"/>'), right: svg('<path d="M9 5l7 7-7 7"/>'),
  sync: svg('<path d="M19.5 9A8 8 0 0 0 5 8M4.500 15A8 8 0 0 0 19 16M5 4v4h4M19 20v-4h-4"/>'),
  eye: svg('<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/>')
};
let tab = "over", off = 0, q = "", syncing = false;
const act = {};

/* ---------- Basis ---------- */
function render() {
  document.body.classList.toggle("blur", S.blur);
  $("#tabs").innerHTML = [["over", "Overview"], ["act", "Activity"], ["bills", "Fixed costs"], ["plan", "Plan"], ["set", "Settings"]].map(([k, n]) => `<button data-a="tab:${k}"${tab === k ? ' aria-current="page"' : ""}>${I[k]}${n}</button>`).join("");
  $("#app").innerHTML = { over: vOver, act: vAct, bills: vBills, plan: vPlan, set: vSet }[tab]();
  wire($("#app"));
}
const redraw = () => { const y = scrollY; render(); scrollTo(0, y); };
act.tab = k => { tab = k; off = 0; q = ""; render(); scrollTo(0, 0); };
document.addEventListener("click", e => { if (e.target === $("#sheet")) return closeSheet(); const b = e.target.closest("[data-a]"); if (!b) return; const [f, ...a] = b.dataset.a.split(":"); act[f](...a, b); });
document.addEventListener("input", e => { const f = e.target.dataset.i; if (f) { const [n, ...a] = f.split(":"); act[n](e.target.value, ...a, e.target); } });

let sheetDone = null;
function sheet(title, body, onclose) {
  const d = $("#sheet"); sheetDone = onclose || null;
  d.innerHTML = `<div class="sh"><h2>${esc(title)}</h2><button class="ic" data-a="close" aria-label="Close">${I.x}</button></div><div class="sb">${body}</div>`;
  if (!d.open) d.showModal(); d.scrollTop = 0; wire(d);
}
const closeSheet = () => { if ($("#sheet").open) $("#sheet").close(); };
$("#sheet").addEventListener("close", () => { const f = sheetDone; sheetDone = null; document.body.append($("#toast")); if (f) f(); });
act.close = closeSheet;
let toastT;
function toast(text, undo) {
  const t = $("#toast"); clearTimeout(toastT); t.innerHTML = `<span>${esc(text)}</span>${undo ? "<button>Undo</button>" : ""}`;
  ($("#sheet").open ? $("#sheet") : document.body).append(t); t.hidden = false;
  if (undo) $("button", t).onclick = () => { t.hidden = true; undo(); };
  toastT = setTimeout(() => { t.hidden = true; document.body.append(t); }, undo ? 6000 : Math.max(3500, text.length * 90));
}
const press = b => $$("button", b.parentNode).forEach(x => x.setAttribute("aria-pressed", x === b));
const field = (id, label, v = "", ph = "") => `<h3>${label}</h3><input class="in" id="${id}" inputmode="decimal" value="${v}" placeholder="${ph}" aria-label="${label}">`;
const euro = c => c ? (c / 100).toFixed(2).replace(/\.00$/, "") : "";

/* ---------- Overzicht ---------- */
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${cnt(Math.round(m / 1440), "day", "days")} ago`; };
function notes() {
  if (S.demo) return `<div class="note"><strong>This is sample data</strong><p class="soft">Load a file from ING to see your own account.</p><div class="btns two"><button class="btn main" data-a="file">Load a file</button><button class="btn" data-a="nodemo">Clear sample</button></div></div>`;
  if (S.wait) return `<div class="note"><strong>Finish connecting</strong><p class="soft">Approved it at your bank? Copy the code on that page and paste it here.</p><div class="btns two"><button class="btn main" data-a="paste">Paste code</button><button class="btn" data-a="connect">Start again</button></div></div>`;
  const files = S.accounts.filter(a => a.csv && !a.saving), at = files.reduce((m, a) => a.at > m ? a.at : m, "");
  if (at && !S.token && between(at, today()) > 10) return `<div class="note"><strong>Time for a new file</strong><p class="soft">Your last transactions are from ${date(at, { day: "numeric", month: "long" })}, so your balance is out of date.</p><div class="btns"><button class="btn main" data-a="file">Load a file from ING</button></div></div>`;
  const left = S.until ? Math.floor((new Date(S.until) - Date.now()) / 864e5) : 99;
  if (S.accounts.some(a => !a.csv) && (!S.token || left <= 10)) return `<div class="note"><strong>${!S.token || left < 0 ? "Your bank connection has ended" : `Your bank connection ends in ${cnt(left, "day", "days")}`}</strong><p class="soft">Renewing takes a minute. Everything in the app stays.</p><div class="btns"><button class="btn main" data-a="connect">Renew connection</button></div></div>`;
  const s = salary(); if (s && !S.dayAsked) { const d = Math.min(28, +s.last.slice(8)); if (d !== S.day) return `<div class="note"><strong>Start your month on payday?</strong><p class="soft">Your income from ${esc(s.name)} last arrived on the ${ord(d)}. Counting from then shows what you can spend until the next one.</p><div class="btns two"><button class="btn main" data-a="payday:${d}">Use the ${ord(d)}</button><button class="btn" data-a="payday:0">Keep ${ord(S.day)}</button></div></div>`; }
  return "";
}
const ord = n => n + (n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th");
act.payday = d => { if (+d) S.day = +d; S.dayAsked = true; save(); redraw(); };
act.nodemo = () => { const t = S.theme; S = fresh(); S.theme = t; save(); render(); };
act.demo = () => { S = demo(); save(); tab = "over"; render(); scrollTo(0, 0); };

function vOver() {
  if (!S.accounts.length) return `<div class="head"><h1>Purse</h1></div>${notes() || `<p>See what you can spend until your next payday, what your fixed costs are and where your money goes.</p><div class="btns"><button class="btn main" data-a="file">Load a file from ING</button><button class="btn" data-a="connect">Connect your bank automatically</button><button class="btn" data-a="demo">Look around with sample data</button></div><p class="soft small" style="margin:12px 4px 0">Your transactions stay on this phone. Purse can’t make payments.</p>`}`;
  const p = period(), now = today(), l = inRange(p.from, p.to), up = upcoming(p.to), due = up.reduce((a, b) => a + b.a, 0), free = have() - due, left = between(now, p.to) + 1;
  const prev = period(-1), cut = plus(prev.from, Math.min(between(p.from, now), prev.days - 1)), sNow = -total(spend(l)), sPrev = -total(spend(inRange(prev.from, cut))), cmp = all().some(t => t.d <= prev.from) ? sNow - sPrev : null;
  const m = money(have()), c = byCat(l).slice(0, 6), mx = c.length ? c[0][1] : 1, h = history(90), dots = m.lastIndexOf(".");
  return `<div class="head"><div><p class="soft">In your account</p><p class="tot amt">${m.slice(0, dots)}<small>${m.slice(dots)}</small></p><p class="soft small">${syncing ? "Updating" : S.token || S.demo ? "Updated " + ago(S.synced) : "Up to " + date(S.accounts.reduce((m, a) => (a.at || "") > m ? a.at : m, "") || dk(new Date(S.synced || Date.now())), { weekday: "long", day: "numeric", month: "long" })}</p></div><div class="acts"><button class="ic" data-a="blur" aria-label="${S.blur ? "Show" : "Hide"} amounts">${I.eye}</button>${S.demo ? "" : `<button class="ic${syncing ? " spin" : ""}" data-a="${S.token ? "sync" : "file"}" aria-label="Update">${I.sync}</button>`}</div></div>${notes()}
  <div class="free"><p class="lead">${free >= 0 ? "Free to spend" : "Short"} until ${date(plus(p.to, 1), { weekday: "long", day: "numeric", month: "long" })}</p><b class="amt">${money(free)}</b><p>${free > 0 ? `About <span class="amt" style="font:inherit">${money(Math.floor(free / left / 100) * 100, { round: true })}</span> a day for ${cnt(left, "day", "days")}` : "Your upcoming fixed costs are higher than your balance"}${due ? `, after <span class="amt" style="font:inherit">${money(due)}</span> in fixed costs` : ""}.</p></div>
  <h2>Everyday spending</h2>${strip(p, l, up)}
  ${cmp === null ? "" : `<p class="soft small" style="margin:8px 4px 0">You spent <span class="amt" style="font:inherit">${money(sNow)}</span> in total, ${Math.abs(cmp) < 100 ? "the same as" : `<span class="amt" style="font:inherit">${money(Math.abs(cmp))}</span> ${cmp > 0 ? "more" : "less"} than`} at this point last month.</p>`}
  ${up.length ? `<h2>Coming up</h2><div class="list">${up.slice(0, 4).map(billRow).join("")}</div>` : ""}
  ${c.length ? `<h2>Where it went</h2><div class="list">${c.map(([k, v]) => `<button class="cat" data-a="cat:${k}:0"><div><span>${esc(catName(k))}</span>${A(v)}</div><div class="meter"><i style="width:${Math.max(1, v / mx * 100)}%"></i></div></button>`).join("")}</div>` : ""}
  ${h.length > 7 ? `<h2>Balance</h2>${chart(h)}` : ""}
  <h2>Accounts</h2><div class="list">${S.accounts.map(a => `<button class="row" data-a="account:${a.id}"><div class="g">${esc(a.name || "Account")}<span>${a.last4 ? "Ends in " + esc(a.last4) : ""}${a.saving ? (a.last4 ? ", " : "") + "not counted as spending money" : ""}</span></div>${A(a.bal || 0)}<i class="chev"></i></button>`).join("")}</div>`;
}
act.blur = () => { S.blur = !S.blur; save(); redraw(); };
act.account = id => { const a = S.accounts.find(x => x.id === id); sheet("Account", `<h3 style="margin-top:0">Name</h3><input class="in" value="${esc(a.name)}" maxlength="40" data-i="aname:${id}" aria-label="Name">${a.csv ? field("ab", "Balance now, in euros", euro(a.bal)) : ""}<div class="list" style="margin-top:16px"><button class="row" role="switch" aria-checked="${!a.saving}" data-a="asave:${id}"><div class="g">Count as spending money<span>Turn this off for savings</span></div><i class="sw"></i></button></div>`, render); if (a.csv) $("#ab").onchange = e => { const v = toCents(e.target.value.replace("−", "-")); if (v !== null) { a.bal = v; delete a.ask; save(); } }; };
act.aname = (v, id) => { S.accounts.find(x => x.id === id).name = v; save(); };
act.asave = (id, b) => { const a = S.accounts.find(x => x.id === id); a.saving = !a.saving; b.setAttribute("aria-checked", !a.saving); save(); };

/* Dagen van de maand: staven zijn dagelijkse uitgaven, stippen zijn vaste lasten die nog komen */
function strip(p, l, up) {
  const by = {}; everyday(l).forEach(t => by[t.d] = (by[t.d] || 0) - t.a);
  const W = 330, H = 104, bw = W / p.days, now = today(), mx = Math.max(2000, ...Object.values(by)), D = []; let s = "";
  for (let i = 0; i < p.days; i++) { const k = plus(p.from, i), v = Math.max(0, by[k] || 0), h = v / mx * 74, fut = k > now, b = up.filter(x => x.next === k);
    D.push({ d: date(k, { weekday: "short", day: "numeric", month: "short" }), l: fut ? (b.length ? b.map(x => `${x.name} ${money(x.a)}`).join(", ") : "Still to come") : money(v), f: fut ? 1 : 0 });
    s += `<rect data-k="${i}" class="${fut ? "f" : ""}" x="${(i * bw + 1).toFixed(2)}" y="${(84 - Math.max(h, 2)).toFixed(2)}" width="${(bw - 2).toFixed(2)}" height="${Math.max(h, 2).toFixed(2)}" rx="1.500"/>${b.length ? `<circle class="bill" cx="${((i + .5) * bw).toFixed(2)}" cy="75" r="3.200"/>` : ""}`; }
  const ti = between(p.from, now), sum = Object.values(by).reduce((a, b) => a + b, 0), x = (ti + .5) * bw;
  return `<div class="chart days" data-d='${esc(JSON.stringify(D))}'><p><b class="amt">${money(sum)}</b><span class="soft small">without fixed costs</span></p><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Spending per day">${s}<path d="M${x - 4} 91h8l-4-5z" fill="var(--ink)"/>${ti > 3 ? `<text x="0" y="102">${date(p.from)}</text>` : ""}<text x="${Math.min(W - 16, Math.max(16, x))}" y="102" text-anchor="middle" style="fill:var(--ink)">today</text>${ti < p.days - 5 ? `<text x="${W}" y="102" text-anchor="end">${date(p.to)}</text>` : ""}</svg></div>`;
}
function chart(h) {
  const W = 330, Ht = 140, R = 46, T = 8, B = 20, vs = h.map(x => x.v / 100); let lo = Math.min(...vs), hi = Math.max(...vs); const st = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000].find(x => (hi - lo || 1) / x <= 4) || 50000;
  lo = Math.floor(lo / st) * st; hi = Math.ceil(hi / st) * st; if (hi === lo) hi += st;
  const X = i => 3 + i / (h.length - 1) * (W - R - 6), Y = v => T + (hi - v) / (hi - lo) * (Ht - T - B); let g = "", path = "";
  for (let v = lo; v <= hi; v += st) g += `<line x1="0" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${v === 0 && lo < 0 ? "var(--ink)" : "var(--line)"}"/><text class="amt" x="${W}" y="${Y(v) + 4}" text-anchor="end">${v.toLocaleString("en-GB")}</text>`;
  const P = h.map((x, i) => ({ x: +X(i).toFixed(1), y: +Y(x.v / 100).toFixed(1), l: money(x.v), d: date(x.d, { day: "numeric", month: "short" }) })), e = P[P.length - 1];
  P.forEach((c, i) => path += i ? `H${c.x}V${c.y}` : `M${c.x} ${c.y}`);
  return `<div class="chart" data-p='${esc(JSON.stringify(P))}'><p><b class="amt">${e.l}</b><span class="soft small">${e.d}</span></p><svg viewBox="0 0 ${W} ${Ht}" role="img" aria-label="Balance over ${h.length} days">${g}<path d="${path}" fill="none" stroke="var(--chart)" stroke-width="2"/><line class="cx" y1="${T}" y2="${Ht - B}" x1="${e.x}" x2="${e.x}" stroke="var(--soft)" opacity="0"/><circle cx="${e.x}" cy="${e.y}" r="5" fill="var(--chart)" stroke="var(--face)" stroke-width="2"/><text x="0" y="${Ht - 3}">${P[0].d}</text><text x="${W - R}" y="${Ht - 3}" text-anchor="end">${e.d}</text></svg></div>`;
}
function wire(root) {
  $$(".chart[data-p]", root).forEach(c => { const P = JSON.parse(c.dataset.p), e = P[P.length - 1], show = (p, on) => { $("p b", c).textContent = p.l; $("p span", c).textContent = p.d; $("circle", c).setAttribute("cx", p.x); $("circle", c).setAttribute("cy", p.y); const x = $(".cx", c); x.setAttribute("x1", p.x); x.setAttribute("x2", p.x); x.setAttribute("opacity", on ? 1 : 0); };
    scrub(c, x => show(P.reduce((a, p) => Math.abs(p.x - x) < Math.abs(a.x - x) ? p : a), 1), () => show(e, 0)); });
  $$(".days", root).forEach(c => { const D = JSON.parse(c.dataset.d), b = $("p b", c), s = $("p span", c), o = [b.textContent, s.textContent], r = $$("rect", c); const clear = () => r.forEach(x => x.classList.remove("on"));
    scrub(c, x => { const i = Math.max(0, Math.min(D.length - 1, Math.floor(x / 330 * D.length))); clear(); r[i].classList.add("on"); b.textContent = D[i].f ? "" : D[i].l; s.textContent = D[i].f ? `${D[i].d}: ${D[i].l}` : D[i].d; }, () => { clear(); b.textContent = o[0]; s.textContent = o[1]; }); });
}
function scrub(c, move, end) { const f = e => { const b = $("svg", c).getBoundingClientRect(); move((e.clientX - b.left) / b.width * 330); }; c.onpointerdown = f; c.onpointermove = f; c.onpointerup = c.onpointerleave = c.onpointercancel = end; }

/* ---------- Transacties ---------- */
const txRow = t => `<button class="row${t.p ? " pend" : ""}" data-a="tx:${esc(t.id)}"><div class="g">${esc(nameOf(t))}<span>${esc(catName(catOf(t)))}${t.p ? ", pending" : ""}${S.over[t.id]?.note ? ", " + esc(S.over[t.id].note) : ""}</span></div><span class="amt${t.a > 0 ? " pos" : ""}">${money(t.a, { plus: true })}</span></button>`;
function days(l) { const g = {}; l.forEach(t => (g[t.d] ||= []).push(t)); const t = today(); return Object.entries(g).map(([d, x]) => `<div class="day"><span>${d === t ? "Today" : d === plus(t, -1) ? "Yesterday" : date(d, { weekday: "long", day: "numeric", month: "long" })}</span></div><div class="list">${x.map(txRow).join("")}</div>`).join(""); }
function actList() {
  const s = q.trim().toLowerCase(); let l;
  if (s) { l = all().filter(t => (nameOf(t) + " " + t.t + " " + catName(catOf(t)) + " " + (S.over[t.id]?.note || "") + " " + (Math.abs(t.a) / 100).toFixed(2)).toLowerCase().includes(s.replace(",", "."))); return l.length ? `<p class="soft small" style="margin:14px 4px 0">${cnt(l.length, "result", "results")}, ${A(total(l))}</p>${days(l.slice(0, 200))}` : '<p class="soft" style="margin:20px 4px">Nothing found.</p>'; }
  const p = period(off); l = inRange(p.from, p.to); const i = l.filter(t => catOf(t) === "in").reduce((a, t) => a + t.a, 0), o = -total(spend(l)), first = all().length ? all()[all().length - 1].d : today();
  return `<div class="pn"><button class="ic" data-a="off:-1" aria-label="Previous month"${p.from <= first ? " disabled" : ""}>${I.left}</button><strong>${date(p.from)} to ${date(p.to)}<span>${money(i, { round: true })} in, ${money(o, { round: true })} out</span></strong><button class="ic" data-a="off:1" aria-label="Next month"${off >= 0 ? " disabled" : ""}>${I.right}</button></div>${l.length ? days(l) : '<p class="soft" style="margin:20px 4px">No transactions in this month.</p>'}`;
}
const vAct = () => `<div class="head"><h1>Activity</h1></div><input class="in" type="search" placeholder="Search name, amount or category" value="${esc(q)}" data-i="find" aria-label="Search transactions"><div id="al">${actList()}</div>`;
act.find = v => { q = v; $("#al").innerHTML = actList(); };
act.off = d => { off += +d; render(); };
act.cat = (k, o) => { const p = period(+o), l = inRange(p.from, p.to).filter(t => catOf(t) === k); sheet(catName(k), `<p class="soft" style="margin:0 4px">${date(p.from)} to ${date(p.to)}, ${A(-total(l))}</p>${days(l)}`, redraw); };
act.tx = (...a) => { a.pop(); const id = a.join(":");
  const t = S.tx.find(x => x.id === id), c = catOf(t), k = mkey(rawName(t)), same = S.tx.filter(x => mkey(rawName(x)) === k).length;
  sheet(nameOf(t), `<p class="tot amt" style="font-size:48px;margin:0 4px 6px">${money(t.a)}</p><p class="soft" style="margin:0 4px">${date(t.d, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}${t.p ? ", still pending" : ""}</p>
  <h3>Category</h3><select class="in" id="tc" aria-label="Category">${cats().map(([v, n]) => `<option value="${v}"${v === c ? " selected" : ""}>${esc(n)}</option>`).join("")}</select>${same > 1 ? `<label class="row list" style="margin-top:8px"><div class="g">Use for all ${same} from ${esc(nameOf(t))}</div><input type="checkbox" id="ta" checked style="width:24px;height:24px;accent-color:var(--chart)"></label>` : ""}
  <h3>Note</h3><input class="in" id="tn" value="${esc(S.over[id]?.note || "")}" maxlength="80" placeholder="Optional" aria-label="Note">${t.t ? `<h3>From your bank</h3><p class="code">${esc(t.t)}</p>` : ""}<div class="btns"><button class="btn main" id="ts">Save</button></div>`);
  $("#ts").onclick = () => { const v = $("#tc").value, n = $("#tn").value.trim(), o = { ...S.over[id] }; if (n) o.note = n; else delete o.note;
    if (v !== c) { if ($("#ta")?.checked) { S.rules[k] = v; delete o.cat; S.tx.forEach(x => { if (x.id !== id && mkey(rawName(x)) === k && S.over[x.id]) { delete S.over[x.id].cat; if (!Object.keys(S.over[x.id]).length) delete S.over[x.id]; } }); } else o.cat = v; }
    if (Object.keys(o).length) S.over[id] = o; else delete S.over[id]; save(); closeSheet(); redraw(); };
};

/* ---------- Vaste lasten ---------- */
const every = b => b.every === 1 ? "monthly" : b.every === 3 ? "every 3 months" : "yearly";
const billRow = b => `<button class="row" data-a="bill:${esc(b.key)}"><div class="g">${esc(b.name)}<span>${b.next < today() ? "Expected " : ""}${date(b.next, { weekday: "short", day: "numeric", month: "short" })}${b.every > 1 ? ", " + every(b) : ""}${b.was ? `, was ${money(b.was)}` : ""}</span></div>${A(b.a)}<i class="chev"></i></button>`;
function vBills() {
  const l = bills(), m = l.reduce((a, b) => a + perMonth(b), 0), i = income(), ig = Object.keys(S.hide).length;
  return `<div class="head"><div><h1>Fixed costs</h1></div></div>${l.length ? `<div class="stats"><div><b class="amt">${money(m, { round: true })}</b><span>per month</span></div><div><b class="amt">${money(l.reduce((a, b) => a + b.a * 12 / b.every, 0), { round: true })}</b><span>per year</span></div>${i ? `<div><b>${Math.round(m / i * 100)}%</b><span>of your income</span></div>` : ""}</div><div class="list">${l.map(billRow).join("")}</div>` : `<p class="soft" style="margin:0 4px">Payments that return every month, quarter or year show up here by themselves. It takes at least two payments to spot one.</p>`}
  <div class="btns"><button class="btn" data-a="addbill">Add one yourself</button>${ig ? `<button class="btn" data-a="unhide">Show ${cnt(ig, "hidden item", "hidden items")}</button>` : ""}</div>`;
}
act.bill = (...a) => { a.pop(); const k = a.join(":"), b = bills().find(x => x.key === k); if (!b) return; const l = all().filter(t => b.ids.includes(t.id));
  if (b.manual) return act.addbill(k);
  sheet(b.name, `<div class="stats"><div><b class="amt">${money(b.a)}</b><span>${every(b)}</span></div><div><b class="amt">${money(Math.round(b.a * 12 / b.every), { round: true })}</b><span>per year</span></div><div><b>${date(b.next)}</b><span>next</span></div></div>${b.was ? `<p class="soft" style="margin:0 4px 14px">The last payment went from ${money(b.was)} to ${money(b.a)}.</p>` : ""}<div class="list">${l.slice(0, 12).map(t => `<div class="row"><div class="g">${date(t.d, { day: "numeric", month: "long", year: "numeric" })}</div>${A(-t.a)}</div>`).join("")}</div><div class="btns"><button class="btn bad" id="hb">This isn’t a fixed cost</button></div>`);
  $("#hb").onclick = () => { S.hide[k] = b.name; save(); closeSheet(); redraw(); toast(`${b.name} hidden`, () => { delete S.hide[k]; save(); redraw(); }); }; };
act.unhide = () => { S.hide = {}; save(); redraw(); };
act.addbill = id => { const b = S.bills.find(x => x.id === id);
  sheet(b ? "Edit fixed cost" : "Add fixed cost", `<form id="bf"><h3 style="margin-top:0">Name</h3><input class="in" id="bn" value="${esc(b?.name || "")}" maxlength="40" required aria-label="Name">${field("ba", "Amount per month, in euros", euro(b?.a))}<h3>Day of the month</h3><input class="in" id="bd" type="number" inputmode="numeric" min="1" max="31" value="${b?.day || 1}" aria-label="Day of the month"><div class="btns"><button class="btn main">Save</button>${b ? '<button type="button" class="btn bad" id="bx">Delete</button>' : ""}</div></form>`);
  $("#bf").onsubmit = e => { e.preventDefault(); const a = toCents($("#ba").value), d = +$("#bd").value; if (!(a > 0)) return $("#ba").focus(); const o = { id: b?.id || "m" + uid(), name: $("#bn").value.trim(), a, day: Math.max(1, Math.min(31, d || 1)) }; S.bills = S.bills.filter(x => x.id !== o.id).concat(o); save(); closeSheet(); redraw(); };
  if (b) $("#bx").onclick = () => { S.bills = S.bills.filter(x => x.id !== b.id); save(); closeSheet(); redraw(); toast(`${b.name} deleted`, () => { S.bills.push(b); save(); redraw(); }); }; };

/* ---------- Plan ---------- */
function vPlan() {
  const i = income(), f = bills().reduce((a, b) => a + perMonth(b), 0), bu = Object.entries(S.budgets), bt = bu.reduce((a, x) => a + x[1], 0), g = S.goals.reduce((a, x) => a + (x.saved < x.target ? x.month || 0 : 0), 0), left = i - f - bt - g;
  const p = period(), l = everyday(inRange(p.from, p.to)), used = {}; l.forEach(t => used[catOf(t)] = (used[catOf(t)] || 0) - t.a); const pos = (between(p.from, today()) + 1) / p.days * 100, w = v => i ? Math.max(0, v / Math.max(i, f + bt + g) * 100) : 0;
  const line = (c, n, v, s) => `<div class="row"><i class="sw1 ${c}"></i><div class="g">${n}${s ? `<span>${s}</span>` : ""}</div>${A(v)}</div>`;
  return `<div class="head"><h1>Plan</h1></div><div class="list"><button class="row" data-a="income"><div class="g">Income per month<span>${S.income ? "Entered by you" : i ? "From your account" : "Tap to enter"}</span></div>${A(i)}<i class="chev"></i></button></div>
  <div style="height:16px"></div><div class="split" role="img" aria-label="How your income is divided"><i class="c1" style="width:${w(f)}%"></i><i class="c2" style="width:${w(bt)}%"></i><i class="c3" style="width:${w(g)}%"></i></div>
  <div class="list">${line("c1", "Fixed costs", f)}${line("c2", "Budgets", bt)}${line("c3", "Savings goals", g)}${line("c4", left >= 0 ? "Left to divide" : "Over your income", left, left < 0 ? "Lower a budget or goal to make it fit" : "")}</div>
  <h2>Budgets</h2>${bu.length ? `<div class="list">${bu.map(([k, v]) => { const u = Math.max(0, used[k] || 0); return `<button class="cat" data-a="budget:${k}"><div><span>${esc(catName(k))}</span>${A(u, { round: true })}</div><div class="meter${u > v ? " over" : ""}"><i style="width:${Math.min(100, u / v * 100)}%"></i><u style="left:${pos}%"></u></div><div class="sub">${u > v ? `${money(u - v)} over` : `${money(v - u)} left`} of ${money(v, { round: true })}</div></button>`; }).join("")}</div><p class="soft small" style="margin:8px 4px 0">The line shows how far you are into the month. Fixed costs aren’t counted here.</p>` : '<p class="soft" style="margin:0 4px">Set a limit per month for things like groceries or eating out.</p>'}<div class="btns"><button class="btn" data-a="budget">Add budget</button></div>
  <h2>Savings goals</h2>${S.goals.length ? `<div class="list">${S.goals.map(x => { const r = x.target - x.saved, mo = x.month ? Math.ceil(r / x.month) : 0; return `<button class="cat" data-a="goal:${x.id}"><div><span>${esc(x.name)}</span>${A(x.saved, { round: true })}</div><div class="meter"><i style="width:${Math.min(100, x.saved / x.target * 100)}%"></i></div><div class="sub">${r <= 0 ? "Reached" : `${money(r, { round: true })} to go${mo ? `, done in ${pd(addMonths(today(), mo, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric" })} at ${money(x.month, { round: true })} a month` : ""}`}</div></button>`; }).join("")}</div>` : '<p class="soft" style="margin:0 4px">Save for something specific and see when you’ll get there.</p>'}<div class="btns"><button class="btn" data-a="goal">Add goal</button></div>`;
}
act.income = () => { sheet("Income per month", `<form id="nf"><input class="in bigin" id="ni" inputmode="decimal" value="${euro(income())}" aria-label="Income in euros"><div class="btns"><button class="btn main">Save</button>${S.income ? '<button type="button" class="btn" id="nx">Use my account instead</button>' : ""}</div></form>`);
  $("#nf").onsubmit = e => { e.preventDefault(); const v = toCents($("#ni").value); if (!(v > 0)) return $("#ni").select(); S.income = v; save(); closeSheet(); redraw(); }; if (S.income) $("#nx").onclick = () => { S.income = null; save(); closeSheet(); redraw(); }; };
act.budget = k => { const e = typeof k === "string" && S.budgets[k], free = cats().filter(c => !NOSPEND.has(c[0]) && !S.budgets[c[0]]), pv = id => { const t = [1, 2, 3].map(o => period(-o)).filter(p => all().some(x => x.d <= p.from)).map(p => -total(everyday(inRange(p.from, p.to)).filter(x => catOf(x) === id))); return t.length ? Math.round(t.reduce((a, b) => a + b, 0) / t.length) : 0; };
  const hint = id => { const v = pv(id); return v > 0 ? `You spend about ${money(v, { round: true })} a month on this.` : ""; }, c0 = e ? k : free[0][0];
  sheet(e ? catName(k) : "Add budget", `<form id="uf">${e ? "" : `<h3 style="margin-top:0">Category</h3><select class="in" id="uc" aria-label="Category">${free.map(c => `<option value="${c[0]}">${esc(c[1])}</option>`).join("")}</select>`}${field("ua", "Limit per month, in euros", euro(e))}<p class="soft small" id="uh" style="margin:8px 4px 0">${hint(c0)}</p><div class="btns"><button class="btn main">Save</button>${e ? `<button type="button" class="btn" data-a="cat:${k}:0">See transactions</button><button type="button" class="btn bad" id="ux">Delete</button>` : ""}</div></form>`);
  if (!e) $("#uc").onchange = () => $("#uh").textContent = hint($("#uc").value);
  $("#uf").onsubmit = x => { x.preventDefault(); const v = toCents($("#ua").value); if (!(v > 0)) return $("#ua").focus(); S.budgets[e ? k : $("#uc").value] = v; save(); closeSheet(); redraw(); };
  if (e) $("#ux").onclick = () => { delete S.budgets[k]; save(); closeSheet(); redraw(); toast("Budget deleted", () => { S.budgets[k] = e; save(); redraw(); }); }; };
act.goal = id => { const g = S.goals.find(x => x.id === id);
  sheet(g ? g.name : "Add goal", `<form id="gf">${g ? `<h3 style="margin-top:0">Add or take out money</h3><div style="display:flex;gap:8px"><input class="in" id="gp" inputmode="decimal" placeholder="50 or -50" aria-label="Amount"><button type="button" class="btn main" id="gb" style="width:110px;min-height:50px">Add</button></div>` : ""}<h3>Name</h3><input class="in" id="gn" value="${esc(g?.name || "")}" maxlength="40" required aria-label="Name">${field("gt", "Target, in euros", euro(g?.target))}${field("gs", "Saved so far, in euros", euro(g?.saved), "0")}${field("gm", "Set aside per month, in euros", euro(g?.month), "0")}<div class="btns"><button class="btn${g ? "" : " main"}">Save</button>${g ? '<button type="button" class="btn bad" id="gx">Delete</button>' : ""}</div></form>`);
  $("#gf").onsubmit = e => { e.preventDefault(); const t = toCents($("#gt").value); if (!(t > 0)) return $("#gt").focus(); const o = { id: g?.id || uid(), name: $("#gn").value.trim(), target: t, saved: Math.max(0, toCents($("#gs").value || "0") || 0), month: Math.max(0, toCents($("#gm").value || "0") || 0) }; if (g) Object.assign(g, o); else S.goals.push(o); save(); closeSheet(); redraw(); };
  if (!g) return; $("#gb").onclick = () => { const v = toCents($("#gp").value.replace("−", "-")); if (!v) return $("#gp").focus(); g.saved = Math.max(0, g.saved + v); save(); closeSheet(); redraw(); toast(`${money(Math.abs(v))} ${v > 0 ? "added to" : "taken from"} ${g.name}`); };
  $("#gx").onclick = () => { const i = S.goals.indexOf(g); S.goals.splice(i, 1); save(); closeSheet(); redraw(); toast(`${g.name} deleted`, () => { S.goals.splice(i, 0, g); save(); redraw(); }); }; };

/* ---------- Bank ---------- */
const MSG = { NOT_SET_UP: "The bank connection isn’t set up in Vercel yet.", WRONG_PASSCODE: "That passcode isn’t right.", BAD_KEY: "The private key in Vercel isn’t complete. Paste the whole file, including the BEGIN and END lines.", UNAUTHORIZED_ACCESS: "Enable Banking doesn’t accept the app ID or key. Check both in Vercel.", REDIRECT_URI_NOT_ALLOWED: "The return address isn’t registered in Enable Banking. Add the address shown in Settings.", BANK_NOT_FOUND: "Enable Banking doesn’t list this bank.", ASPSP_RATE_LIMIT_EXCEEDED: "Your bank limits how often data can be fetched. Try again in a few hours.", ASPSP_ERROR: "Your bank has a problem right now. Try again later.", ASPSP_TIMEOUT: "Your bank took too long to answer. Try again.", UNREACHABLE: "Enable Banking can’t be reached. Try again later.", OFFLINE: "No internet connection.", BAD_TOKEN: "That code isn’t valid.", NO_ACCOUNTS_ADDED: "Link your account in Enable Banking first." };
const ENDED = ["EXPIRED_SESSION", "CLOSED_SESSION", "REVOKED_SESSION", "SESSION_DOES_NOT_EXIST", "WRONG_SESSION_STATUS", "BAD_TOKEN"];
const STEP = { start: "starting the connection", accounts: "reading the code", balance: "fetching your balance", transactions: "fetching your transactions", disconnect: "disconnecting" };
const say = e => MSG[e.code] || `Something went wrong${STEP[e.step] ? " while " + STEP[e.step] : ""}. ${e.message || e.code || "Try again."}`;
async function api(action, o = {}, pass = S.pass) {
  let r, d; try { r = await fetch("/api/bank", { method: "POST", headers: { "content-type": "application/json", "x-passcode": encodeURIComponent(pass) }, body: JSON.stringify({ action, ...o }) }); } catch (e) { throw { code: "OFFLINE" }; }
  try { d = await r.json(); } catch (e) { throw { code: r.status === 404 || r.status === 405 || r.status === 501 ? "NOT_SET_UP" : "SERVER_ERROR" }; }
  if (!r.ok) throw { code: d.error, missing: d.missing, message: d.message, step: action }; return d;
}
act.connect = () => {
  sheet("Connect your bank", `<form id="cf"><ol class="steps"><li>Enter the passcode you chose in Vercel.</li><li>Approve read access in your bank’s app.</li><li>Copy the code you get and paste it in Purse.</li></ol><h3>Passcode</h3><input class="in" id="cp" type="password" autocomplete="current-password" value="${esc(S.pass)}" required aria-label="Passcode"><p id="ce" class="small" role="alert" style="color:var(--bad);margin:8px 4px 0"></p><div class="btns"><button class="btn main" id="cb">Go to bank</button><button type="button" class="btn" data-a="address">Set up for the first time</button></div></form>`);
  $("#cf").onsubmit = async e => { e.preventDefault(); const p = $("#cp").value.trim(), b = $("#cb"); b.disabled = true; b.textContent = "Connecting";
    try { const r = await api("start", {}, p); if (S.demo) { const t = S.theme; S = fresh(); S.theme = t; } S.pass = p; S.wait = Date.now(); save(); location.href = r.url; setTimeout(() => { closeSheet(); render(); }, 1200); }
    catch (x) { if (!$("#ce")) return toast(say(x)); $("#ce").textContent = say(x) + (x.missing ? " Missing: " + x.missing.join(", ") + "." : ""); b.disabled = false; b.textContent = "Go to bank"; } };
};
act.address = () => { const u = location.origin + "/"; sheet("First-time setup", `<p>Purse reads your account through Enable Banking, a licensed service. Register your own app there and put these three values in Vercel, under Environment Variables.</p><ul class="steps" style="margin-top:12px"><li><strong>EB_APP_ID</strong>: the application ID</li><li><strong>EB_PRIVATE_KEY</strong>: everything in the .pem file</li><li><strong>APP_PASSCODE</strong>: a passcode of at least 12 characters that you make up</li></ul><h3>Return address to register</h3><p class="code">${esc(u)}</p><div class="btns"><button class="btn main" id="cu">Copy address</button></div>`); $("#cu").onclick = async () => { try { await navigator.clipboard.writeText(u); toast("Address copied"); } catch (e) { toast("Press and hold the address to copy it"); } }; };
act.paste = async () => { let t = ""; try { t = (await navigator.clipboard.readText()).trim(); } catch (e) {} if (/^[\w-]{80,}$/.test(t)) return take(t);
  sheet("Paste code", `<form id="pf"><textarea class="in" id="pt" rows="4" placeholder="Paste the code from the bank page" aria-label="Code"></textarea><div class="btns"><button class="btn main">Connect</button></div></form>`); $("#pf").onsubmit = e => { e.preventDefault(); const v = $("#pt").value.trim(); if (v) { closeSheet(); take(v); } }; };
async function take(token) {
  try { const r = await api("accounts", { token }); if (S.demo) { const o = S; S = fresh(); S.theme = o.theme; S.pass = o.pass; }
    S.token = token; S.until = r.until || ""; S.wait = 0; /* dezelfde rekening niet dubbel tellen */ { const dup = S.accounts.filter(a => a.csv && r.accounts.some(x => x.last4 === a.last4)).map(a => a.id); S.tx = S.tx.filter(t => !dup.includes(t.acc)); } S.accounts = r.accounts.map(a => { const o = S.accounts.find(x => x.id === a.id); return { bal: 0, saving: a.type === "SVGS", ...a, ...(o && { bal: o.bal, name: o.name, saving: o.saving, from: o.from }) }; }); try { localStorage.removeItem(INBOX); } catch (e) {} save(); tab = "over"; render(); act.sync(); }
  catch (x) { toast(say(x)); if (x.code === "WRONG_PASSCODE") act.connect(); }
}
function inbox() { try { const o = JSON.parse(localStorage.getItem(INBOX)); if (o && o.token && o.token !== S.token && S.pass && Date.now() - o.t < 864e5) { localStorage.removeItem(INBOX); take(o.token); return true; } } catch (e) {} return false; }

/* Per rekening pas opslaan als alle pagina's binnen zijn */
act.sync = async quiet => {
  if (syncing || !S.token) return; syncing = true; if (tab === "over") redraw(); let n = 0; const token = S.token;
  try {
    for (let i = 0; i < S.accounts.length; i++) { const a = S.accounts[i], from = a.from ? plus(a.from, -14) : null, l = []; let next = null, g = 0, ask = from;
      const b = await api("balance", { token, index: i });
      do { const r = await api("transactions", { token, index: i, from: ask, next }); l.push(...r.tx); next = r.next; ask = r.used; } while (next && ++g < 60);
      if (S.token !== token) return; n += merge(a.id, l, from); if (b.balance !== null) a.bal = b.balance; a.from = today(); save(); }
    S.synced = Date.now(); save(); if (quiet !== true) toast(n ? cnt(n, "new transaction", "new transactions") : "Up to date");
  } catch (x) { if (S.token === token && ENDED.includes(x.code)) { S.token = ""; save(); } if (quiet !== true || x.code !== "OFFLINE") toast(ENDED.includes(x.code) ? "Your bank connection has ended. Renew it to update." : say(x)); }
  finally { syncing = false; if (!$("#sheet").open) redraw(); }
};
/* ---------- Bestand laden ---------- */
act.file = () => sheet("Load a file from ING", `<ol class="steps"><li>Log in to Mijn ING in your browser. The ING app can’t do this.</li><li>Go to Service, Overzichten en downloads, Af- en bijschrijvingen downloaden.</li><li>Choose your account and a period. Take the longest one the first time.</li><li>Choose CSV, with commas or semicolons, and download it.</li></ol><div class="btns"><label class="btn main">Choose file<input type="file" id="ingf" multiple accept=".csv,text/csv,text/comma-separated-values,application/csv,application/vnd.ms-excel,text/plain"></label><a class="btn" href="https://mijn.ing.nl" target="_blank" rel="noopener" style="color:inherit;text-decoration:none">Open Mijn ING</a></div><p class="soft small" style="margin:12px 4px 0">Transactions you already have are skipped, so periods may overlap. The file is read on this phone and isn’t sent anywhere.</p>`);
const FILE = { NOT_ING: "This isn’t a CSV file with transactions from ING. Choose CSV when you download, not PDF.", EMPTY: "There are no transactions in this file." };
async function loadFiles(files) {
  let n = 0, same = 0, bad = 0; const keep = JSON.stringify(S);
  try {
    if (S.demo) { const o = S; S = fresh(); S.theme = o.theme; S.pass = o.pass; }
    for (const f of files) { const buf = await f.arrayBuffer(); let t; try { t = new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder("windows-1252").decode(buf); } const r = readIng(t), x = addFile(r); n += x.n; same += x.same; bad += r.bad; }
  } catch (e) { S = JSON.parse(keep); cache = {}; return toast(FILE[e.code] || "This file can’t be read."); }
  S.synced = Date.now(); save(); closeSheet(); tab = "over"; render(); scrollTo(0, 0);
  toast(n ? `${cnt(n, "transaction", "transactions")} added${bad ? `, ${cnt(bad, "line", "lines")} skipped` : ""}` : "Nothing new in this file", n ? () => { S = JSON.parse(keep); save(); render(); } : null);
  const a = S.accounts.find(x => x.ask); if (a) act.account(a.id);
}
document.addEventListener("change", e => { if (e.target.id === "ingf" && e.target.files.length) loadFiles([...e.target.files]); });
const auto = () => { if (S.demo || inbox()) return; if (S.token && Date.now() - S.synced > 6 * 36e5) act.sync(true); };

/* ---------- Instellingen ---------- */
function vSet() {
  const on = S.token && !S.demo, r = Object.keys(S.rules).length;
  return `<div class="head"><h1>Settings</h1></div><h2 style="margin-top:0">Bank</h2><div class="list"><button class="row" data-a="file"><div class="g">Load a file from ING<span>Download it from Mijn ING yourself</span></div><i class="chev"></i></button><button class="row" data-a="connect"><div class="g">${on ? "Renew connection" : "Connect automatically"}<span>${on && S.until ? "Connected until " + new Date(S.until).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "Through Enable Banking, read only"}</span></div><i class="chev"></i></button>${S.wait ? '<button class="row" data-a="paste"><div class="g">Paste code</div><i class="chev"></i></button>' : ""}<button class="row" data-a="address"><div class="g">First-time setup</div><i class="chev"></i></button>${on ? '<button class="row" data-a="unlink"><div class="g" style="color:var(--bad)">Disconnect bank</div></button>' : ""}</div>
  <h2>Your month</h2><div class="list"><div class="row"><div class="g">Starts on day<span>Use the day your salary arrives</span></div><div class="stp"><button data-a="day:-1" aria-label="Earlier">−</button><b>${S.day}</b><button data-a="day:1" aria-label="Later">+</button></div></div></div>
  <h2>Categories</h2><div class="list">${S.cats.map(c => `<div class="row"><div class="g">${esc(c.name)}</div><button class="ic" data-a="delcat:${c.id}" aria-label="Delete ${esc(c.name)}">${I.x}</button></div>`).join("")}<button class="row" data-a="newcat"><div class="g">Add a category</div><i class="chev"></i></button>${r ? `<button class="row" data-a="rules"><div class="g">Your rules<span>${cnt(r, "shop", "shops")} with a category you chose</span></div><i class="chev"></i></button>` : ""}</div>
  <h2>Appearance</h2><div class="seg">${[["auto", "Auto"], ["light", "Light"], ["dark", "Dark"]].map(([k, n]) => `<button data-a="theme:${k}" aria-pressed="${S.theme === k}">${n}</button>`).join("")}</div>
  <h2>Data</h2><div class="list"><button class="row" data-a="export"><div class="g">Export backup<span>${S.backup ? "Last one on " + date(dk(new Date(S.backup))) : "Not done yet"}. Your passcode isn’t included</span></div></button><label class="row"><div class="g">Restore backup<span>Replaces what’s in the app now</span></div><input type="file" accept=".json,application/json" id="imp"></label><button class="row" data-a="csv"><div class="g">Export transactions for Excel</div></button><button class="row" data-a="wipe"><div class="g" style="color:var(--bad)">Erase everything</div></button></div>
  <p class="soft small" style="margin:12px 4px 0">Your transactions are stored on this device only. The server passes them on from your bank and keeps nothing.</p>`;
}
act.day = d => { S.day = (S.day - 1 + +d + 28) % 28 + 1; S.dayAsked = true; save(); redraw(); };
act.newcat = () => { sheet("Add a category", `<form id="kf"><input class="in" id="kn" maxlength="30" required aria-label="Name" placeholder="Name"><div class="btns"><button class="btn main">Save</button></div></form>`); $("#kn").focus(); $("#kf").onsubmit = e => { e.preventDefault(); const n = $("#kn").value.trim(); if (!n) return; S.cats.push({ id: "c" + uid(), name: n }); save(); closeSheet(); redraw(); }; };
act.delcat = id => { const o = JSON.stringify([S.cats, S.rules, S.over, S.budgets]); S.cats = S.cats.filter(c => c.id !== id); for (const k in S.rules) if (S.rules[k] === id) delete S.rules[k]; for (const k in S.over) if (S.over[k].cat === id) delete S.over[k].cat; delete S.budgets[id]; save(); redraw(); toast("Category deleted", () => { [S.cats, S.rules, S.over, S.budgets] = JSON.parse(o); save(); redraw(); }); };
act.rules = () => { sheet("Your rules", `<div class="list">${Object.entries(S.rules).map(([k, c]) => `<div class="row"><div class="g" style="text-transform:capitalize">${esc(k)}<span style="text-transform:none">${esc(catName(c))}</span></div><button class="ic" data-r="${esc(k)}" aria-label="Delete rule">${I.x}</button></div>`).join("")}</div>`, redraw); $$("[data-r]").forEach(b => b.onclick = () => { delete S.rules[b.dataset.r]; save(); b.closest(".row").remove(); }); };
function setTheme() { const r = document.documentElement; if (S.theme === "auto") delete r.dataset.theme; else r.dataset.theme = S.theme; $$('meta[name="theme-color"]').forEach((m, i) => m.content = (S.theme === "auto" ? i : S.theme === "dark") ? "#000000" : "#E8EBEE"); }
act.theme = (k, b) => { S.theme = k; save(); setTheme(); press(b); };
act.unlink = () => { sheet("Disconnect bank?", `<p class="soft pad">Purse stops reading your account. What’s already in the app stays.</p><div class="btns"><button class="btn bad" id="dx">Disconnect</button><button class="btn" data-a="close">Cancel</button></div>`); $("#dx").onclick = async () => { const b = $("#dx"); b.disabled = true; try { await api("disconnect", { token: S.token }); } catch (x) { if (!ENDED.includes(x.code)) { b.disabled = false; return toast(say(x)); } } S.token = ""; S.until = ""; save(); closeSheet(); redraw(); toast("Bank disconnected"); }; };
act.wipe = () => { sheet("Erase everything?", `<p class="soft pad">Your transactions, budgets, goals and passcode are deleted from this device. This can’t be undone.${S.token ? " The bank connection is closed too." : ""}</p><div class="btns"><button class="btn bad" id="wx">Erase everything</button><button class="btn" data-a="close">Cancel</button></div>`); $("#wx").onclick = async () => { const t = S.token; $("#wx").disabled = true; if (t) try { await api("disconnect", { token: t }); } catch (x) {} S = fresh(); save(); setTheme(); closeSheet(); tab = "over"; render(); toast("Everything erased"); }; };

async function give(name, text, type) {
  const f = new File([text], name, { type });
  if (navigator.canShare && navigator.canShare({ files: [f] }) && matchMedia("(pointer: coarse)").matches) try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === "AbortError") return false; }
  const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); return true;
}
act.export = async () => { const d = { ...S, pass: "", token: "", until: "", wait: 0 }; if (await give(`purse-backup-${today()}.json`, JSON.stringify({ app: "purse", saved: today(), data: d }), "application/json")) { S.backup = Date.now(); save(); redraw(); toast("Backup saved"); } };
act.csv = () => { const c = (1.5).toLocaleString().includes(","), x = v => `"${String(v).replace(/"/g, '""').replace(/^([=+@-])(?!\d)/, "'$1")}"`; give("purse-transactions.csv", "\ufeff" + [["Date", "Name", "Amount", "Category", "Note", "Description"], ...all().map(t => [t.d, nameOf(t), (t.a / 100).toFixed(2).replace(".", c ? "," : "."), catName(catOf(t)), S.over[t.id]?.note || "", t.t])].map(r => r.map(x).join(c ? ";" : ",")).join("\r\n"), "text/csv"); };
document.addEventListener("change", async e => { if (e.target.id !== "imp" || !e.target.files[0]) return; let d; try { d = JSON.parse(await e.target.files[0].text()); } catch (x) {}
  if (!d || d.app !== "purse" || !d.data || !Array.isArray(d.data.tx)) return toast("This isn’t a Purse backup"); const o = S; S = { ...fresh(), ...d.data, pass: o.pass, token: o.token, until: o.until, wait: o.wait }; save(); setTheme(); render(); toast("Backup restored", () => { S = o; save(); setTheme(); render(); }); });

/* ---------- Start ---------- */
load(); setTheme(); render(); auto();
document.addEventListener("visibilitychange", () => { if (!document.hidden && !$("#sheet").open) { redraw(); auto(); } });
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
