/**
 * Inner Space — LICENSE: unlock codes for Inner Space Plus, with no outside service.
 *
 * A code looks like  IS-Y7K2M-9QF4T-B3XNC  and is made of three parts:
 *   1 letter   the plan: M (monthly pass), Y (yearly pass), L (lifetime)
 *   7 letters  random
 *   7 letters  a signature of the first eight, made with LICENSE_SECRET (HMAC-SHA256)
 * So the server can tell a real code from a guess without keeping a list, and nobody can make codes without the secret.
 *
 * What the server remembers (one small file on the disk, DATA_DIR/licenses.json):
 *   - when each code was first used: a monthly pass runs 31 days from then, a yearly pass 366 days
 *   - which devices use it (a random number the app makes up; never a name or an address): at most LICENSE_DEVICES
 *   - codes the owner switched off
 *
 * Environment:
 *   LICENSE_SECRET      long random text. Without it every check answers "not set up" (503) and nothing can be unlocked.
 *   LICENSE_DEVICES     how many devices may share one code (default 3)
 *   ADMIN_TOKEN         the owner's key for /api/license/make, /list, /revoke (the same one the other owner pages use)
 *   Google Play (only when the app is in the Play Store; see PAYMENTS.md):
 *   PLAY_PACKAGE_NAME, GOOGLE_SERVICE_ACCOUNT_JSON
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : __dirname;
const FILE = path.join(DATA_DIR, "licenses.json");
const ABC = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";            /* no I, L, O, U: nothing that looks like another letter */
const PLAN = { M: { id: "monthly", days: 31 }, Y: { id: "yearly", days: 366 }, L: { id: "lifetime", days: 0 } };
const LETTER = { monthly: "M", yearly: "Y", lifetime: "L" };
const DAY = 864e5;

const secret = () => (process.env.LICENSE_SECRET || "").trim();
export const licenseConfigured = () => secret().length >= 16;
const maxDevices = () => { const n = parseInt(process.env.LICENSE_DEVICES || "", 10); return Number.isFinite(n) && n > 0 ? Math.min(n, 50) : 3; };

/* ---------- the little file ---------- */
let db = null, dirty = false, timer = null;
function load() { if (db) return db; try { db = JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { db = {}; }
  if (!db || typeof db !== "object") db = {}; db.codes = db.codes && typeof db.codes === "object" ? db.codes : {}; db.revoked = Array.isArray(db.revoked) ? db.revoked : []; db.made = Number(db.made) || 0; return db; }
function save() { dirty = true; if (timer) return; timer = setTimeout(() => { timer = null; if (!dirty) return; dirty = false;
    try { fs.mkdirSync(DATA_DIR, { recursive: true }); const tmp = FILE + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(db)); fs.renameSync(tmp, FILE); } catch (e) { console.log("[license] could not save:", e.message); } }, 400); }

/* ---------- codes ---------- */
function b32(buf, n) { let bits = 0, v = 0, out = ""; for (const b of buf) { v = (v << 8) | b; bits += 8; while (bits >= 5 && out.length < n) { out += ABC[(v >>> (bits - 5)) & 31]; bits -= 5; } } return out; }
function sign(body) { return b32(crypto.createHmac("sha256", secret()).update("inner-space-plus:" + body).digest(), 7); }
/** what a person typed → the 15 letters, or "" */
export function tidyCode(raw) {
  let c = String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.startsWith("IS") && c.length === 17) c = c.slice(2);
  if (c.length !== 15) return "";
  const head = c[0]; if (!PLAN[head]) return "";          /* the plan letter is kept as typed: L means lifetime here */
  const rest = c.slice(1).replace(/O/g, "0").replace(/[IL]/g, "1").replace(/U/g, "V");
  return head + rest;
}
export function pretty(c) { return "IS-" + c.slice(0, 5) + "-" + c.slice(5, 10) + "-" + c.slice(10, 15); }
export function makeCodes(plan, count) {
  if (!licenseConfigured()) throw new Error("LICENSE_SECRET is not set");
  const letter = LETTER[plan]; if (!letter) throw new Error("plan must be monthly, yearly or lifetime");
  const n = Math.max(1, Math.min(500, Number(count) || 1)), out = [];
  for (let i = 0; i < n; i++) { const body = letter + b32(crypto.randomBytes(8), 7); out.push(pretty(body + sign(body))); }
  const d = load(); d.made += n; save(); return out;
}
function real(c) { if (!c) return false; const a = Buffer.from(sign(c.slice(0, 8))), b = Buffer.from(c.slice(8)); return a.length === b.length && crypto.timingSafeEqual(a, b); }

/* ---------- a fair number of tries per person ---------- */
const tries = new Map();
function allow(ip) { const now = Date.now(); let t = (tries.get(ip) || []).filter(x => now - x < 600e3); if (t.length >= 12) { tries.set(ip, t); return false; } t.push(now); tries.set(ip, t); if (tries.size > 20000) tries.clear(); return true; }

/** the check the app asks for: { code, device } → { ok, plan, until } or { ok:false, why } */
export function checkCode(raw, device, ip) {
  if (!licenseConfigured()) return { status: 503, body: { ok: false, why: "not-set-up" } };
  if (!allow(ip)) return { status: 429, body: { ok: false, why: "slow-down" } };
  const c = tidyCode(raw);
  if (!real(c)) return { status: 200, body: { ok: false, why: "unknown" } };
  const d = load(); if (d.revoked.includes(c)) return { status: 200, body: { ok: false, why: "revoked" } };
  const plan = PLAN[c[0]], now = Date.now(); let rec = d.codes[c];
  if (!rec) { rec = d.codes[c] = { first: now, devices: [] }; save(); console.log(`[license] first use of a ${plan.id} code`); }
  const until = plan.days ? rec.first + plan.days * DAY : 0;
  if (until && until < now) return { status: 200, body: { ok: false, why: "expired" } };
  const dev = String(device || "").replace(/[^a-z0-9]/gi, "").slice(0, 40);
  if (dev && !rec.devices.includes(dev)) { if (rec.devices.length >= maxDevices()) return { status: 200, body: { ok: false, why: "limit" } }; rec.devices.push(dev); save(); }
  rec.last = now; save();
  return { status: 200, body: { ok: true, plan: plan.id, until } };
}

/* ---------- the owner's side ---------- */
export function listCodes() { const d = load(), now = Date.now();
  return { configured: licenseConfigured(), made: d.made, devicesPerCode: maxDevices(), playConfigured: playConfigured(),
    used: Object.entries(d.codes).map(([c, r]) => { const p = PLAN[c[0]]; const until = p.days ? r.first + p.days * DAY : 0; return { code: pretty(c), plan: p.id, first: r.first, until, devices: (r.devices || []).length, live: !until || until > now, revoked: d.revoked.includes(c) }; }).sort((a, b) => b.first - a.first).slice(0, 2000),
    revoked: d.revoked.map(pretty) }; }
export function revokeCode(raw, back) { const c = tidyCode(raw); if (!real(c)) return { ok: false, why: "unknown" }; const d = load();
  if (back) d.revoked = d.revoked.filter(x => x !== c); else if (!d.revoked.includes(c)) d.revoked.push(c); save(); return { ok: true, code: pretty(c), revoked: !back }; }

/* ---------- Google Play (the app installed from the Play Store): ask Google whether the purchase is real ----------
   Needs PLAY_PACKAGE_NAME and GOOGLE_SERVICE_ACCOUNT_JSON (the whole key file as one line). Never tested against
   the real store from here: buy once with a licence-tester account before launch (PAYMENTS.md, step by step). */
const PLAY_API = () => (process.env.PLAY_API_BASE || "https://androidpublisher.googleapis.com").replace(/\/$/, "");
const TOKEN_URL = () => process.env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token";
function account() { try { const j = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON || ""); return j && j.client_email && j.private_key ? j : null; } catch { return null; } }
export const playConfigured = () => !!(process.env.PLAY_PACKAGE_NAME && account());
let gTok = null;
async function googleToken() { if (gTok && gTok.exp > Date.now() + 60e3) return gTok.t; const a = account(); const now = Math.floor(Date.now() / 1000);
  const enc = o => Buffer.from(JSON.stringify(o)).toString("base64url");
  const head = enc({ alg: "RS256", typ: "JWT" }) + "." + enc({ iss: a.client_email, scope: "https://www.googleapis.com/auth/androidpublisher", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3000 });
  const jwt = head + "." + crypto.createSign("RSA-SHA256").update(head).sign(a.private_key, "base64url");
  const r = await fetch(TOKEN_URL(), { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=" + encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + jwt });
  const j = await r.json(); if (!r.ok || !j.access_token) throw new Error("google token " + r.status); gTok = { t: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3000) * 1000 }; return gTok.t; }
export async function checkPlay(sku, token, ip) {
  if (!playConfigured()) return { status: 503, body: { ok: false, why: "not-set-up" } };
  if (!allow(ip)) return { status: 429, body: { ok: false, why: "slow-down" } };
  sku = String(sku || ""); token = String(token || ""); if (!/^plus_(monthly|yearly|lifetime)$/.test(sku) || token.length < 20 || token.length > 2000) return { status: 200, body: { ok: false, why: "unknown" } };
  const pkg = encodeURIComponent(process.env.PLAY_PACKAGE_NAME), tk = encodeURIComponent(token), auth = { authorization: "Bearer " + await googleToken() }, base = `${PLAY_API()}/androidpublisher/v3/applications/${pkg}/purchases`;
  if (sku === "plus_lifetime") {
    const r = await fetch(`${base}/products/${sku}/tokens/${tk}`, { headers: auth }); if (!r.ok) return { status: 200, body: { ok: false, why: "unknown" } };
    const j = await r.json(); if (j.purchaseState !== 0) return { status: 200, body: { ok: false, why: "nothing" } };
    if (j.acknowledgementState !== 1) await fetch(`${base}/products/${sku}/tokens/${tk}:acknowledge`, { method: "POST", headers: Object.assign({ "content-type": "application/json" }, auth), body: "{}" }).catch(() => {});
    return { status: 200, body: { ok: true, plan: "lifetime", until: 0 } };
  }
  const r = await fetch(`${base}/subscriptionsv2/tokens/${tk}`, { headers: auth }); if (!r.ok) return { status: 200, body: { ok: false, why: "unknown" } };
  const j = await r.json(); const item = (j.lineItems || []).find(x => x.productId === sku) || (j.lineItems || [])[0];
  const live = j.subscriptionState === "SUBSCRIPTION_STATE_ACTIVE" || j.subscriptionState === "SUBSCRIPTION_STATE_IN_GRACE_PERIOD" || j.subscriptionState === "SUBSCRIPTION_STATE_CANCELED";
  const until = item && item.expiryTime ? Date.parse(item.expiryTime) : 0;
  if (!live || !until || until < Date.now()) return { status: 200, body: { ok: false, why: until && until < Date.now() ? "expired" : "nothing" } };
  if (j.acknowledgementState === "ACKNOWLEDGEMENT_STATE_PENDING") await fetch(`${base}/subscriptions/${encodeURIComponent(item.productId || sku)}/tokens/${tk}:acknowledge`, { method: "POST", headers: Object.assign({ "content-type": "application/json" }, auth), body: "{}" }).catch(() => {});
  return { status: 200, body: { ok: true, plan: (item.productId || sku).replace("plus_", ""), until } };
}
