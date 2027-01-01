/* Leest saldo en transacties via Enable Banking. Alleen lezen: er zit geen enkele betaalfunctie in.
   Er wordt niets opgeslagen en niets gelogd. De sleutel blijft in de instellingen van Vercel. */
import crypto from "node:crypto";

const API = process.env.EB_API_URL || "https://api.enablebanking.com";
/* Maakt van elke geplakte vorm weer een geldige sleutel, ook als regeleinden of de BEGIN- en END-regel ontbreken */
function pem(s) {
  const rsa = /BEGIN RSA PRIVATE KEY/.test(s), b = s.replace(/\\[rn]/g, "").replace(/-----[^-]*-----/g, "").replace(/[^A-Za-z0-9+/=]/g, ""), n = rsa ? "RSA PRIVATE KEY" : "PRIVATE KEY";
  return b ? `-----BEGIN ${n}-----\n${b.match(/.{1,64}/g).join("\n")}\n-----END ${n}-----` : "";
}
const env = () => ({ app: (/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/i.exec(process.env.EB_APP_ID || "") || [(process.env.EB_APP_ID || "").trim()])[0], key: pem(process.env.EB_PRIVATE_KEY || ""), pass: (process.env.APP_PASSCODE || "").trim() });
const BANK = (process.env.BANK_NAME || "ING").trim(), COUNTRY = (process.env.BANK_COUNTRY || "NL").trim();

const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
class Fail extends Error { constructor(code, status = 400, detail) { super(code); this.code = code; this.status = status; this.detail = detail; } }

/* Versleutelde codes, alleen leesbaar voor deze server */
const secret = e => crypto.createHash("sha256").update("purse|" + e.key).digest();
function seal(o, e) { const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", secret(e), iv), b = Buffer.concat([c.update(JSON.stringify(o)), c.final()]); return Buffer.concat([iv, c.getAuthTag(), b]).toString("base64url"); }
function open(s, e, kind) {
  try { const b = Buffer.from(String(s), "base64url"), d = crypto.createDecipheriv("aes-256-gcm", secret(e), b.subarray(0, 12)); d.setAuthTag(b.subarray(12, 28)); const o = JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()])); if (o.k !== kind) throw 0; return o; }
  catch { throw new Fail(kind === "state" ? "BAD_STATE" : "BAD_TOKEN", 400); }
}

function jwt(e) {
  const b = o => Buffer.from(JSON.stringify(o)).toString("base64url"), now = Math.floor(Date.now() / 1000);
  const h = b({ typ: "JWT", alg: "RS256", kid: e.app }) + "." + b({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat: now, exp: now + 300 });
  try { return h + "." + crypto.sign("sha256", Buffer.from(h), e.key).toString("base64url"); } catch { throw new Fail("BAD_KEY", 500); }
}
async function eb(e, method, path, { body, psu } = {}) {
  let r;
  try { r = await fetch(API + path, { method, headers: { authorization: "Bearer " + jwt(e), ...(body && { "content-type": "application/json" }), ...psu }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(50000) }); }
  catch (x) { if (x instanceof Fail) throw x; throw new Fail("UNREACHABLE", 502); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Fail(d.error || (r.status === 401 ? "UNAUTHORIZED_ACCESS" : "BANK_ERROR"), r.status === 401 ? 502 : r.status, `HTTP ${r.status}${typeof d.message === "string" ? ": " + d.message : d.detail ? ": " + JSON.stringify(d.detail) : ""}${/application/i.test(d.message || "") ? ` (app ID in Vercel: ${e.app.slice(0, 8)}…, ${e.app.length} characters)` : ""}`.slice(0, 300));
  return d;
}

async function checkPass(req, e) {
  const h = s => crypto.createHash("sha256").update(s).digest();
  let p = ""; try { p = decodeURIComponent(req.headers.get("x-passcode") || ""); } catch {}
  if (crypto.timingSafeEqual(h(p), h(e.pass))) return;
  await new Promise(r => setTimeout(r, 1000)); throw new Fail("WRONG_PASSCODE", 401);
}

const cents = s => { const m = /^([+-]?)(\d+)(?:\.(\d{1,2})\d*)?$/.exec(String(s).trim()); return m ? (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 100 + Number((m[3] || "").padEnd(2, "0"))) : 0; };
/* Alleen wat de app nodig heeft gaat door naar de telefoon */
function slim(t) {
  const out = t.credit_debit_indicator === "DBIT", other = out ? t.creditor : t.debtor, acc = out ? t.creditor_account : t.debtor_account;
  return { ref: t.entry_reference || null, d: t.booking_date || t.transaction_date || t.value_date, a: (out ? -1 : 1) * Math.abs(cents(t.transaction_amount?.amount)), c: t.transaction_amount?.currency || "EUR",
    n: other?.name || "", t: (t.remittance_information || []).filter(Boolean).join(" ").slice(0, 400), i: acc?.iban || "", code: t.bank_transaction_code?.description || "", p: t.status === "PDNG" || t.status === "HOLD" };
}
const PREFER = ["ITAV", "CLAV", "XPCD", "ITBD", "CLBD", "FWAV", "OPAV", "OPBD"];

const actions = {
  async check() { return { ok: true }; },

  async start(b, e, req) {
    const list = (await eb(e, "GET", `/aspsps?country=${encodeURIComponent(COUNTRY)}`)).aspsps || [];
    const bank = list.find(x => x.name.toLowerCase() === BANK.toLowerCase()) || list.find(x => x.name.toLowerCase().split(/\W+/).includes(BANK.toLowerCase()));
    if (!bank) throw new Fail("BANK_NOT_FOUND", 404);
    const secs = Math.min(bank.maximum_consent_validity || 90 * 86400, 180 * 86400) - 600;
    const until = new Date(Date.now() + secs * 1000).toISOString();
    const r = await eb(e, "POST", "/auth", { body: { access: { valid_until: until, balances: true, transactions: true }, aspsp: { name: bank.name, country: bank.country }, state: seal({ k: "state", t: Date.now() }, e), redirect_url: origin(req) + "/", psu_type: "personal" } });
    return { url: r.url };
  },

  /* Komt van de terugkeerpagina. De versleutelde state bewijst dat de koppeling met de toegangscode is gestart. */
  async finish(b, e) {
    const s = open(b.state, e, "state"); if (Date.now() - s.t > 30 * 60000) throw new Fail("BAD_STATE");
    const r = await eb(e, "POST", "/sessions", { body: { code: String(b.code || "") } });
    const acc = (r.accounts || []).filter(a => a.uid).map(a => ({ u: a.uid, h: a.identification_hash || a.account_id?.iban || a.uid, n: a.name || a.product || a.details || "", i: (a.account_id?.iban || "").slice(-4), ty: a.cash_account_type || "", c: a.currency || "EUR" }));
    if (!acc.length) throw new Fail("NO_ACCOUNTS_ADDED");
    return { token: seal({ k: "token", s: r.session_id, a: acc, until: r.access?.valid_until }, e) };
  },

  async accounts(b, e) {
    const s = open(b.token, e, "token");
    return { until: s.until, accounts: s.a.map(a => ({ id: crypto.createHash("sha256").update(a.h).digest("hex").slice(0, 16), name: a.n, last4: a.i, type: a.ty, cur: a.c })) };
  },

  async balance(b, e, req) {
    const a = pick(b, e), l = (await call(e, req, `/accounts/${encodeURIComponent(a.u)}/balances`)).balances || [];
    const x = PREFER.map(t => l.find(y => y.balance_type === t)).find(Boolean) || l[0];
    return { balance: x ? cents(x.balance_amount.amount) : null };
  },

  async transactions(b, e, req) {
    const a = pick(b, e), q = new URLSearchParams();
    if (b.from) { if (!/^\d{4}-\d\d-\d\d$/.test(b.from)) throw new Fail("WRONG_REQUEST_PARAMETERS"); q.set("date_from", b.from); } else q.set("strategy", "longest");
    if (b.next) q.set("continuation_key", String(b.next));
    const path = `/accounts/${encodeURIComponent(a.u)}/transactions?`; let r, used = b.from || null;
    try { r = await call(e, req, path + q); }
    catch (x) { /* de bank geeft de hele geschiedenis niet: dan de laatste 89 dagen */
      if (b.from || b.next || !["ASPSP_ERROR", "ASPSP_TIMEOUT", "WRONG_TRANSACTIONS_PERIOD", "WRONG_REQUEST_PARAMETERS", "BANK_ERROR"].includes(x.code)) throw x;
      used = new Date(Date.now() - 89 * 864e5).toISOString().slice(0, 10); r = await call(e, req, path + "date_from=" + used); }
    return { used, next: r.continuation_key || null, tx: (r.transactions || []).filter(t => !["RJCT", "CNCL", "SCHD"].includes(t.status)).map(slim).filter(t => t.d && t.c === a.c) };
  },

  async disconnect(b, e) { const s = open(b.token, e, "token"); try { await eb(e, "DELETE", `/sessions/${encodeURIComponent(s.s)}`); } catch (x) { if (!/SESSION/.test(x.code)) throw x; } return { ok: true }; }
};
function pick(b, e) { const a = open(b.token, e, "token").a[Number(b.index) || 0]; if (!a) throw new Fail("ACCOUNT_DOES_NOT_EXIST", 404); return a; }
/* Meld aan de bank dat de gebruiker er zelf bij is; kan dat niet, dan zonder */
async function call(e, req, path) {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim(), psu = ip ? { "psu-ip-address": ip, "psu-user-agent": req.headers.get("user-agent") || "Purse" } : undefined;
  try { return await eb(e, "GET", path, { psu }); } catch (x) { if (psu && /^PSU_HEADER/.test(x.code)) return eb(e, "GET", path); throw x; }
}
const origin = req => { const h = req.headers.get("x-forwarded-host") || req.headers.get("host") || new URL(req.url, "http://x").host; return (/^(localhost|127\.)/.test(h) ? "http://" : "https://") + h; };

export async function POST(req) {
  try {
    const e = env(), miss = [!e.app && "EB_APP_ID", !e.key && "EB_PRIVATE_KEY", e.pass.length < 12 && "APP_PASSCODE"].filter(Boolean);
    if (miss.length) return json({ error: "NOT_SET_UP", missing: miss }, 503);
    const b = await req.json().catch(() => ({})), f = Object.hasOwn(actions, b.action) && actions[b.action];
    if (!f) throw new Fail("WRONG_REQUEST_PARAMETERS");
    if (b.action !== "finish") await checkPass(req, e);
    return json(await f(b, e, req));
  } catch (x) { return x instanceof Fail ? json({ error: x.code, message: x.detail }, x.status) : json({ error: "SERVER_ERROR" }, 500); }
}
