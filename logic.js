/* Opslag en rekenwerk. Alle bedragen zijn hele centen. */
const KEY = "purse-v1", INBOX = "purse-inbox";
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const fresh = () => ({ v: 1, accounts: [], tx: [], over: {}, rules: {}, budgets: {}, goals: [], bills: [], hide: {}, cats: [], day: 1, dayAsked: false, income: null, pass: "", token: "", until: "", wait: 0, synced: 0, demo: false, theme: "auto", blur: false, backup: 0 });
let S, cache = {};
function load() { try { const r = localStorage.getItem(KEY); S = r ? { ...fresh(), ...JSON.parse(r) } : fresh(); } catch (e) { S = fresh(); } }
let saveFailed = false;
function save() { cache = {}; try { localStorage.setItem(KEY, JSON.stringify(S)); saveFailed = false; } catch (e) { if (!saveFailed) { saveFailed = true; toast("Couldn’t save. Your phone may be out of space."); } } }
const memo = (k, f) => k in cache ? cache[k] : cache[k] = f();

/* Datums als jjjj-mm-dd */
const pad = n => String(n).padStart(2, "0");
const dk = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const pd = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d, 12); };
const plus = (k, n) => { const d = pd(k); d.setDate(d.getDate() + n); return dk(d); };
const between = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
const today = () => dk(new Date());
const addMonths = (k, n, day) => { const [y, m, d] = k.split("-").map(Number), t = new Date(y, m - 1 + n, 1, 12), last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); t.setDate(Math.min(day || d, last)); return dk(t); };
/* Periode van betaaldag tot betaaldag; off 0 = nu, -1 = vorige */
function period(off = 0, at = today()) {
  const [y, m, d] = at.split("-").map(Number), base = new Date(y, m - 1 + off - (d < S.day ? 1 : 0), S.day, 12), from = dk(base), to = plus(addMonths(from, 1, S.day), -1);
  return { from, to, days: between(from, to) + 1 };
}

const money = (c, o = {}) => { const r = o.round || (o.short && Math.abs(c) >= 100000); return (c < 0 ? "−" : o.plus && c > 0 ? "+" : "") + "€" + (Math.abs(c) / 100).toLocaleString("en-GB", { minimumFractionDigits: r ? 0 : 2, maximumFractionDigits: r ? 0 : 2 }); };
/* Leest zowel 1.234,56 als 1,234.56 */
function toCents(s) {
  s = String(s).replace(/[€\s]/g, ""); if (!/^-?[\d.,]+$/.test(s)) return null;
  const i = Math.max(s.lastIndexOf(","), s.lastIndexOf(".")), dec = i >= 0 && s.length - i - 1 <= 2;
  const n = dec ? Number(s.slice(0, i).replace(/[.,]/g, "") + "." + (s.slice(i + 1) || "0")) : Number(s.replace(/[.,]/g, ""));
  return isFinite(n) ? Math.round(n * 100) : null;
}

/* ---------- Namen ---------- */
function rawName(t) {
  let n = t.n; if (!n) { const m = /Naam:\s*(.+?)(?=\s+(?:Omschrijving|IBAN|Kenmerk|Pasvolgnr|Datum\/Tijd|Valutadatum):|$)/i.exec(t.t || ""); n = m ? m[1] : (t.t || t.code || "Unknown").slice(0, 40); }
  return n;
}
function nice(n) {
  n = n.replace(/^(bck|ccv|sumup|zettle|pay\.nl|zttl|mollie|sq|nyx|paypal|cm\.com|adyen)[\s_]*\*+\s*/i, "").replace(/\s+(via|by)\s+(mollie|adyen|stripe|buckaroo|pay\.nl|multisafepay).*$/i, "").replace(/\b(stichting\s+)?(derdengelden|mollie payments)\b/gi, "")
    .replace(/\s+(nld|nl)$/i, "").replace(/\s+#?\d{3,}.*$/, "").replace(/\s+\d{2}$/, "").replace(/[\s,;:*-]+$/, "").replace(/\s+/g, " ").trim() || n.trim();
  if (n === n.toUpperCase()) n = n.toLowerCase().replace(/(^|[\s\-/.'(])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\b(Ns|Ing|Hema|Anwb|Cz|Kpn|Bv|B\.V\.|Ikea|Kfc|Duo|Abn|Ah)\b/g, x => x.toUpperCase());
  return n.slice(0, 60);
}
const mkey = n => nice(n).toLowerCase().replace(/[\d]+/g, "").replace(/[^\p{L}]+/gu, " ").trim() || "unknown";

/* ---------- Categorieën ---------- */
const CATS = [["food", "Groceries"], ["out", "Eating out"], ["car", "Car and fuel"], ["move", "Public transport"], ["home", "Housing and energy"], ["ins", "Insurance"], ["subs", "Subscriptions"], ["phone", "Phone and internet"], ["shop", "Shopping"], ["health", "Health and care"], ["fun", "Fun and hobbies"], ["sport", "Sport"], ["trip", "Travel"], ["friends", "Friends and Tikkie"], ["cash", "Cash"], ["fees", "Bank and taxes"], ["other", "Other"], ["save", "Savings and investing"], ["in", "Income"], ["skip", "Ignore"]];
const NOSPEND = new Set(["save", "in", "skip"]);
const cats = () => [...CATS.slice(0, 16), ...S.cats.map(c => [c.id, c.name]), ...CATS.slice(16)];
const catName = id => (cats().find(c => c[0] === id) || [0, "Other"])[1];
const RX = [
  ["save", /spaarrekening|oranje sparen|\bsparen\b|trading ?212|degiro|\bbux\b|\bmeesman|brand new day|bitvavo|coinbase|flatex/],
  ["friends", /tikkie|betaalverzoek|payconiq|wiebetaaltwat/],
  ["cash", /geldautomaat|geldmaat|\batm\b|geldopname/],
  ["food", /albert heijn|\bah (to go|xl)\b|^ah\b|jumbo|\blidl|\baldi\b|\bplus (supermarkt|van|\w+)|supermarkt|\bdirk\b|hoogvliet|\bvomar|dekamarkt|\bspar\b|\bcoop\b|picnic|\becoplaza|nettorama|poiesz|flink|gorillas|bakker|slager|groente/],
  ["out", /mcdonald|burger king|\bkfc\b|subway|domino|new york pizza|thuisbezorgd|uber ?eats|deliveroo|starbucks|restaurant|\bcafe\b|café|eetcafe|snackbar|cafetaria|\bbar\b|lunch|pizz|sushi|grill|kebab|shoarma|febo|la place|koffie|coffee|bagels|ijssalon|brasserie|tapas|five guys|taco/],
  ["car", /\bshell\b|\bbp\b|\besso\b|tinq|\btango\b|texaco|\btotal ?energies|\bq8\b|tamoil|\bgulf\b|\bok tank|argos tank|firezone|tankstation|parkeren|parking|parkmobile|yellowbrick|q-park|easypark|anwb|kwik ?fit|euromaster|halfords|autobedrijf|garage|\brdw\b|\bapk\b|carwash|wasstraat|winparts|autodoc|motorrijtuigen/],
  ["move", /\bns\b|ns groep|ns reizigers|ov-?chip|ovpay|\bgvb\b|\bret\b|\bhtm\b|arriva|connexxion|qbuzz|keolis|translink|\buber\b|\bbolt\b|felyx|\bcheck\b.*(scooter|mobility)|swapfiets/],
  ["phone", /\bkpn\b|vodafone|ziggo|odido|t-mobile|\btele2|\bsimyo|\bben nederland|\bbudget (mobiel|thuis)|simpel|lebara|hollandsnieuwe|youfone|delta fiber/],
  ["home", /\bhuur\b|hypotheek|woning|ymere|de alliantie|goede stede|vattenfall|essent|eneco|greenchoice|energie|vitens|waternet|waterbedrijf|dunea|\bpwn\b|gemeente|waterschap|vve\b/],
  ["ins", /verzeker|zilveren kruis|\bvgz\b|\bcz\b|menzis|ohra|\bfbto|interpolis|centraal beheer|inshared|\bunive|univé|\basr\b|a\.s\.r|allianz|aegon|nationale.nederlanden|independer|\bditzo|\bdsw\b|\bonvz/],
  ["subs", /netflix|spotify|disney|videoland|hbo|\bmax\.com|prime video|amazon prime|apple\.com|\bapple (services|music)|icloud|google (one|play|youtube|storage)|youtube|openai|chatgpt|anthropic|claude|adobe|microsoft|xbox|playstation|nintendo|viaplay|nlziet|patreon|dropbox|canva|github|vercel/],
  ["sport", /basic.?fit|sportcity|anytime fitness|trainmore|fit ?for ?free|\bgym\b|fitness|sportschool|decathlon|zweef|sportvereniging|myprotein|body ?& ?fit/],
  ["health", /apotheek|huisarts|tandarts|ziekenhuis|kruidvat|etos|\bda drogist|holland.?&? ?barrett|kapper|barber|fysio|specsavers|hans anders|pearle/],
  ["trip", /booking\.com|airbnb|hotel|transavia|\bklm\b|easyjet|ryanair|vueling|corendon|\btui\b|sunweb|schiphol|hostel|eurostar/],
  ["fun", /pathe|pathé|kinepolis|vue cinema|bioscoop|steam ?games|steampowered|roblox|epic games|ticketmaster|ticketswap|efteling|walibi|casino|toto|loterij|escape ?room|bowling|karting|museum/],
  ["shop", /bol\.com|\bbol\b|amazon|coolblue|mediamarkt|media markt|zalando|h&m|\bzara\b|primark|\bhema\b|action|ikea|praxis|gamma|karwei|hornbach|wehkamp|aliexpress|temu|shein|vinted|marktplaats|nike|adidas|jd sports|foot ?locker|bever|blokker|xenos|klarna|riverty|paypal|ebay|3dprint|bambu/],
  ["fees", /belastingdienst|\bcjib\b|\bduo\b|kosten (oranje|betaal)|\brente\b|bankkosten|ing bank|kvk|kamer van koophandel/]
];
function autoCat(t) {
  const s = (rawName(t) + " " + (t.t || "")).toLowerCase(), n = rawName(t).toLowerCase();
  if (t.a > 0 && /salaris|\bloon\b|salary|payroll|uwv|toeslag|studiefinanciering/.test(s)) return "in";
  for (const [c, r] of RX) if (r.test(n)) return c === "save" || t.a < 0 || c === "friends" || c === "food" || c === "shop" ? c : t.a > 0 && /belastingdienst|rente/.test(n) ? "in" : c;
  if (/oranje spaarrekening|naar spaar|van spaar/.test(s)) return "save";
  if (/tikkie|betaalverzoek/.test(s)) return "friends";
  if (/geldautomaat|geldmaat/.test(s)) return "cash";
  return t.a > 0 ? "in" : "other";
}
const seenCat = new WeakMap(), auto1 = t => { let c = seenCat.get(t); if (!c) seenCat.set(t, c = autoCat(t)); return c; };
const catOf = t => (S.over[t.id] && S.over[t.id].cat) || S.rules[mkey(rawName(t))] || auto1(t);
const nameOf = t => nice(rawName(t));
const all = () => memo("all", () => [...S.tx].sort((a, b) => a.d < b.d ? 1 : a.d > b.d ? -1 : 0));
const inRange = (f, t) => all().filter(x => x.d >= f && x.d <= t);
const spend = l => l.filter(t => !NOSPEND.has(catOf(t)));
const total = l => l.reduce((a, t) => a + t.a, 0);
const byCat = l => { const m = {}; spend(l).forEach(t => m[catOf(t)] = (m[catOf(t)] || 0) - t.a); return Object.entries(m).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]); };

/* ---------- Vaste lasten herkennen ---------- */
function series(l) {
  /* l: oud naar nieuw, zelfde winkel. Geeft het ritme in maanden terug als het klopt. */
  if (l.length < 2) return 0;
  const g = []; for (let i = 1; i < l.length; i++) g.push(between(l[i - 1].d, l[i].d));
  const fits = (a, b) => g.every(x => x >= a && x <= b), am = l.slice(-4).map(t => Math.abs(t.a)), lo = Math.min(...am), hi = Math.max(...am), same = hi - lo <= hi * .02, near = hi <= lo * 1.3;
  if (fits(24, 38)) return same || (near && l.length >= 3) ? 1 : 0;
  if (fits(84, 98)) return near ? 3 : 0;
  if (fits(350, 380)) return hi <= lo * 1.5 ? 12 : 0;
  return 0;
}
function recurring(sign) {
  const m = {}; [...all()].reverse().forEach(t => { if (t.p || Math.sign(t.a) !== sign) return; const c = catOf(t); if (sign < 0 ? NOSPEND.has(c) || c === "friends" || c === "cash" : c !== "in") return; (m[mkey(rawName(t))] ||= []).push(t); });
  const out = [], now = today();
  for (const [k, l] of Object.entries(m)) {
    const add = (x, key) => { const every = series(x); if (!every) return false; const z = x[x.length - 1], next = addMonths(z.d, every); if (next < plus(now, -12)) return true;
      const p = x[x.length - 2]; out.push({ key, name: nameOf(z), a: Math.abs(z.a), every, last: z.d, next, cat: catOf(z), ids: x.map(t => t.id), was: p && Math.abs(Math.abs(z.a) - Math.abs(p.a)) > Math.abs(p.a) * .02 ? Math.abs(p.a) : 0 }); return true; };
    if (add(l, k)) continue;
    const s = {}; l.forEach(t => (s[t.a] ||= []).push(t)); for (const [a, x] of Object.entries(s)) if (x.length >= 2) add(x, k + "|" + a);
  }
  return out;
}
const bills = () => memo("bills", () => {
  const n = today(), man = S.bills.map(b => { let next = addMonths(n, 0, b.day); if (next < n) next = addMonths(next, 1, b.day); return { key: b.id, manual: true, name: b.name, a: b.a, every: 1, next, cat: b.cat || "other", ids: [] }; });
  return [...recurring(-1).filter(b => !S.hide[b.key]), ...man].sort((a, b) => a.next < b.next ? -1 : 1);
});
const perMonth = b => Math.round(b.a / b.every);
const billIds = () => memo("billIds", () => new Set(bills().flatMap(b => b.ids)));
const everyday = l => spend(l).filter(t => !billIds().has(t.id));
const upcoming = to => bills().filter(b => b.next <= to);

/* Salaris: komt maandelijks van dezelfde betaler, maar het bedrag mag wisselen (uurloon). Toeslagen en rente tellen niet als salaris */
const BENEFIT = /belastingdienst|toeslag|\brente\b|\bduo\b|gemeente|\bsvb\b/i;
const salary = () => memo("salary", () => {
  const m = {}; [...all()].reverse().forEach(t => { const n = rawName(t); if (!t.p && t.a >= 10000 && catOf(t) === "in" && !BENEFIT.test(n + " " + t.t)) (m[mkey(n)] ||= []).push(t); });
  let best = null;
  for (const l of Object.values(m)) {
    const pay = l.filter(t => /salaris|\bloon\b|salary|payroll/i.test(t.t)), x = pay.length >= 2 ? pay : l, z = x[x.length - 1]; let ok = 0; for (let i = 1; i < x.length; i++) { const g = between(x[i - 1].d, x[i].d); if (g >= 20 && g <= 40) ok++; }
    if (!ok || ok < (x.length - 1) / 2 || between(z.d, today()) > 45) continue;
    const s = x.slice(-3), a = Math.round(s.reduce((p, t) => p + t.a, 0) / s.length), score = a * (pay.length >= 2 ? 10 : 1); if (!best || score > best.score) best = { name: nameOf(z), key: mkey(rawName(z)), a, last: z.d, score };
  }
  return best;
});
/* Gemiddeld salaris plus vaste toeslagen */
function income() { if (S.income) return S.income; const s = salary(), r = recurring(1).filter(b => !s || b.key.split("|")[0] !== s.key).reduce((a, b) => a + perMonth(b), 0); if (s) return s.a + r; const p = period(-1), l = inRange(p.from, p.to).filter(t => catOf(t) === "in").reduce((a, t) => a + t.a, 0); return Math.max(l, r); }
const spendable = () => S.accounts.filter(a => !a.saving);
const have = () => spendable().reduce((a, x) => a + (x.bal || 0), 0);
/* Saldo per dag, teruggerekend vanaf het saldo van nu */
function history(days) {
  const ids = new Set(spendable().map(a => a.id)), by = {}; S.tx.forEach(t => { if (ids.has(t.acc) && !t.p) by[t.d] = (by[t.d] || 0) + t.a; });
  const first = all().length ? all()[all().length - 1].d : today(), out = []; let b = have();
  for (let i = 0, k = today(); i < days && k >= first; i++, k = plus(k, -1)) { out.push({ d: k, v: b }); b -= by[k] || 0; }
  return out.reverse();
}

/* ---------- Transacties van de bank verwerken ---------- */
function hash(s) { let a = 0x811c9dc5, b = 0x1000193; for (let i = 0; i < s.length; i++) { a = Math.imul(a ^ s.charCodeAt(i), 16777619); b = Math.imul(b ^ s.charCodeAt(i), 2246822519); } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }
/* Alles vanaf `from` wordt vervangen door wat de bank nu teruggeeft; zo blijven er geen dubbele of vervallen regels over */
function merge(acc, list, from) {
  const seen = {}, got = new Map();
  for (const t of list) { if (from && t.d < from) continue; let id; if (t.ref) id = acc + "|" + t.ref; else { const k = [acc, t.d, t.a, t.n, t.t].join("|"); seen[k] = (seen[k] || 0) + 1; id = hash(k) + "-" + seen[k]; } got.set(id, { id, acc, d: t.d, a: t.a, n: t.n, t: t.t, i: t.i, ...(t.p && { p: 1 }) }); }
  const old = new Set(S.tx.map(t => t.id)); let fresh = 0; got.forEach((_, id) => { if (!old.has(id)) fresh++; });
  S.tx = S.tx.filter(t => t.acc !== acc || (from && t.d < from && !got.has(t.id))).concat([...got.values()]); cache = {}; return fresh;
}

/* ---------- Bestand van ING inlezen ---------- */
function parseCsv(s) {
  s = s.replace(/^\ufeff/, ""); const head = s.slice(0, (s + "\n").indexOf("\n")), sep = [";", ",", "\t"].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows = []; let r = [], f = "", quoted = false;
  for (let i = 0; i < s.length; i++) { const c = s[i];
    if (quoted) { if (c !== '"') f += c; else if (s[i + 1] === '"') { f += c; i++; } else quoted = false; }
    else if (c === '"') quoted = true; else if (c === sep) { r.push(f); f = ""; } else if (c === "\n") { r.push(f); rows.push(r); r = []; f = ""; } else if (c !== "\r") f += c; }
  if (f || r.length) { r.push(f); rows.push(r); } return rows.filter(x => x.some(y => y.trim()));
}
function csvDate(s) { s = s.trim(); let m = /^(\d{4})-?(\d\d)-?(\d\d)$/.exec(s), d = m && [m[1], m[2], m[3]]; if (!d && (m = /^(\d\d)[-/](\d\d)[-/](\d{4})$/.exec(s))) d = [m[3], m[2], m[1]]; if (!d) return null; const k = d.join("-"); return dk(pd(k)) === k ? k : null; }
/* Geeft per rekening de transacties terug, of gooit een foutcode */
function readIng(text) {
  const rows = parseCsv(text), h = (rows.shift() || []).map(x => x.trim().toLowerCase()), col = (...n) => h.findIndex(x => n.some(y => x === y || x.startsWith(y + " (")));
  const C = { d: col("datum", "date"), n: col("naam / omschrijving", "name / description", "omschrijving", "description"), r: col("rekening", "account"), i: col("tegenrekening", "counterparty"), s: col("af bij", "debit/credit"), a: col("bedrag", "amount"), k: col("mutatiesoort", "transaction type"), t: col("mededelingen", "notifications"), b: col("saldo na mutatie", "resulting balance"), rn: col("rekening naam", "account name") };
  if ([C.d, C.n, C.s, C.a].some(x => x < 0)) throw { code: "NOT_ING" };
  const out = {}; let bad = 0; const g = (r, c) => c < 0 ? "" : (r[c] || "").trim();
  for (const r of rows) {
    const d = csvDate(g(r, C.d)), v = toCents(g(r, C.a)), side = g(r, C.s).toLowerCase(); if (!d || v === null || !/^(af|bij|debit|credit)$/.test(side)) { bad++; continue; }
    const acc = g(r, C.r).replace(/\s/g, "") || "ING", o = out[acc] ||= { acc, name: g(r, C.rn), saving: C.rn >= 0, tx: [] }, kind = g(r, C.k), b = g(r, C.b), t = g(r, C.t).replace(/\s+/g, " ");
    o.tx.push({ d, a: (side === "af" || side === "debit" ? -1 : 1) * Math.abs(v), n: g(r, C.n).replace(/\s+/g, " "), t: (/geldautomaat|cash machine/i.test(kind) ? "Geldautomaat " : "") + t, i: g(r, C.i), b: b ? toCents(b) : null });
  }
  const list = Object.values(out); if (!list.length) throw { code: rows.length ? "NOT_ING" : "EMPTY" };
  return { list, bad };
}
/* Voegt alleen toe wat er nog niet is. Het saldo na de transactie maakt elke regel uniek, ook bij twee gelijke aankopen */
function addFile(f) {
  let n = 0, same = 0;
  for (const o of f.list) {
    const id = "csv" + hash(o.acc), last4 = o.acc.slice(-4), up = o.tx.every((t, i) => !i || t.d <= o.tx[i - 1].d), down = o.tx.every((t, i) => !i || t.d >= o.tx[i - 1].d);
    /* Nieuwste regel: bij één dag wijst het saldo de volgorde aan */
    let first = up; if (up && down && o.tx.length > 1 && o.tx[0].b !== null) first = o.tx[0].b - o.tx[0].a === o.tx[1].b;
    const top = first ? o.tx[0] : o.tx[o.tx.length - 1], newest = o.tx.reduce((m, t) => t.d > m ? t.d : m, ""), have = new Set(S.tx.map(t => t.id)), seen = {};
    for (const t of o.tx) { const k = t.b !== null ? [id, t.d, t.a, "b", t.b].join("|") : [id, t.d, t.a, t.n, t.t].join("|"); seen[k] = (seen[k] || 0) + 1; const x = id + "|" + hash(k) + "-" + seen[k]; if (have.has(x)) { same++; continue; } S.tx.push({ id: x, acc: id, d: t.d, a: t.a, n: t.n, t: t.t.slice(0, 400), i: t.i }); n++; }
    let a = S.accounts.find(x => x.id === id); if (!a) S.accounts.push(a = { id, csv: true, name: o.name || (o.saving ? "Savings account" : "Current account"), last4, bal: 0, cur: "EUR", saving: o.saving, at: "" });
    if (newest >= (a.at || "")) { a.at = newest; if (top.b !== null && top.d === newest) a.bal = top.b; else a.ask = true; }
  }
  cache = {}; return { n, same };
}

/* ---------- Voorbeeldgegevens ---------- */
function demo() {
  const s = fresh(); s.demo = true; s.day = 25; s.dayAsked = true; s.theme = S.theme; s.synced = Date.now(); s.accounts = [{ id: "demo", name: "Current account", last4: "0123", bal: 0, cur: "EUR" }, { id: "demo2", name: "Savings account", last4: "0456", bal: 284000, cur: "EUR", saving: true }];
  let r = 7, n = 0; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, now = today(), add = (d, a, nm, t = "") => { if (d <= now) s.tx.push({ id: "demo" + n++, acc: "demo", d, a: -Math.round(a * 100), n: nm, t, i: "" }); };
  for (let m = -5; m <= 0; m++) { const M = (day) => addMonths(now.slice(0, 8) + "01", m, day);
    add(M(25), -2140, "Employer BV", "Salaris"); add(M(1), 495, "Woningstichting", "Huur"); add(M(2), 142.5, "Zilveren Kruis"); add(M(3), m > -2 ? 12.99 : 11.99, "Spotify"); add(M(5), 27.5, "Odido Netherlands"); add(M(12), 24.99, "Basic-Fit Nederland"); add(M(20), 68.4, "Centraal Beheer"); add(M(28), 15.99, "Netflix International"); add(M(26), 200, "Oranje Spaarrekening", "Naar spaarrekening"); }
  const shops = [["Albert Heijn 1521", 8, 45, .5], ["Jumbo Almere", 12, 60, .2], ["Shell 4410", 45, 75, .1], ["McDonald's 77", 9, 18, .12], ["Thuisbezorgd.nl", 18, 34, .07], ["bol.com", 15, 80, .07], ["Kruidvat 3320", 5, 22, .06], ["Pathe Almere", 14, 28, .04], ["NS Reizigers", 6, 21, .08], ["Tikkie", 5, 25, .07], ["Action 1092", 6, 25, .06]];
  for (let i = 165; i >= 0; i--) for (const [nm, lo, hi, p] of shops) if (rnd() < p) add(plus(now, -i), lo + rnd() * (hi - lo), nm);
  s.accounts[0].bal = 118420; s.budgets = { food: 32000, out: 9000, car: 15000, shop: 8000 }; s.goals = [{ id: "g1", name: "Holiday", target: 120000, saved: 45000, month: 15000 }, { id: "g2", name: "Buffer", target: 300000, saved: 184000, month: 5000 }];
  return s;
}
