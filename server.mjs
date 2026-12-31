/* Tanktown-Server. Braucht nur Node.js, keine fremden Pakete. */
import http from "node:http";
import { readFileSync, readdirSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { randomBytes, randomUUID, createHash, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
process.env.TZ = process.env.TZ && process.env.TZ !== "UTC" ? process.env.TZ : "Europe/Berlin";
/* Startfehler verständlich melden, damit man sie im Render-Protokoll sofort findet */
const stopp = m => { console.error("\n==============================\nTANKTOWN STOPP: " + m + "\n==============================\n"); process.exit(1); };
const { existsSync } = await import("node:fs");
/* Die drei Seiten dürfen im Ordner public oder direkt neben server.mjs liegen */
const seite = f => [new URL("./" + f, import.meta.url), new URL("./public/" + f, import.meta.url)].find(u => existsSync(u));
{ const v = process.versions.node.split(".").map(Number); if (v[0] < 22) stopp(`Node.js ${process.versions.node} ist zu alt. Setze bei Render unter Environment NODE_VERSION auf 22.`); const weg = [...["engine.mjs", "db.mjs", "rules.js"].filter(f => !existsSync(new URL("./" + f, import.meta.url))), ...["index.html", "impressum.html", "datenschutz.html"].filter(f => !seite(f))]; if (weg.length) stopp("Bei GitHub fehlen diese Dateien neben server.mjs: " + weg.join(", ")); }
const { loadGame } = await import("./engine.mjs"), { openDb, Conflict } = await import("./db.mjs");
/* Leerzeichen, Zeilenumbrüche, Anführungszeichen und mitkopierte Feldnamen entfernen */
const E = { ...process.env }; for (const k of ["TURSO_URL", "TURSO_TOKEN", "ADMIN_USER", "ADMIN_CODE"]) if (E[k]) E[k] = E[k].trim().replace(/^[A-Z_]+\s*=\s*/, "").replace(/^["'`]+|["'`]+$/g, "").trim();
for (const k of ["TURSO_URL", "TURSO_TOKEN"]) if (E[k]) E[k] = E[k].replace(/\s+/g, "");
if (/^(libsql|https|turso):\/\//.test(E.TURSO_TOKEN || "") && !/:\/\//.test(E.TURSO_URL || "")) [E.TURSO_URL, E.TURSO_TOKEN] = [E.TURSO_TOKEN, E.TURSO_URL];
if (E.TURSO_URL && !/:\/\//.test(E.TURSO_URL) && /^[\w.-]+\.turso\.io\/?$/.test(E.TURSO_URL)) E.TURSO_URL = "libsql://" + E.TURSO_URL;
const PROD = !!(E.RENDER || E.NODE_ENV === "production"), PORT = +E.PORT || 3000, here = f => new URL(f, import.meta.url);
if (PROD && !(E.TURSO_URL && E.TURSO_TOKEN)) stopp(`${[!E.TURSO_URL && "TURSO_URL", !E.TURSO_TOKEN && "TURSO_TOKEN"].filter(Boolean).join(" und ")} ist leer. Trag den Wert bei Render unter Environment ein.`);
const scrypt = promisify(scryptCb), DAY = 864e5, SESS = 30 * DAY, LIST_MAX = 3, OFFER_MAX = 5, MIN_LV = 2, PRICE_MAX = 5_000_000, OFFER_DAYS = 7;
const html = readFileSync(seite("index.html"), "utf8").replace(/\r\n/g, "\n"), game = loadGame(html, readFileSync(here("./rules.js"), "utf8")), SPECIES = new Set(game.species());
const db = await (async () => {
  for (let i = 1; ; i++) try { return await openDb({ url: E.TURSO_URL, token: E.TURSO_TOKEN, file: E.DB_FILE || new URL("./riffgarten.db", import.meta.url).pathname }); }
  catch (e) { const m = String(e.message || e) + " " + String(e.cause && (e.cause.code || e.cause.message) || "");
    if (/ 40[13]\b/.test(m)) stopp("Turso lehnt das Token ab. Erstelle bei genau dieser Datenbank ein neues Token mit Lese- und Schreibrecht und trag es als TURSO_TOKEN ein. (" + m.trim() + ")");
    if (/ENOTFOUND| 404\b|Invalid URL|muss mit libsql/.test(m)) stopp("Die Adresse in TURSO_URL stimmt nicht. Sie muss so aussehen: libsql://name.turso.io (" + m.trim() + ")");
    if (i >= 4) stopp("Die Datenbank antwortet nicht richtig: " + m.trim()); console.error(`Datenbank, Versuch ${i}: ${m.trim()}`); await new Promise(r => setTimeout(r, 2000 * i)); }
})();
const id = () => randomBytes(8).toString("hex"), sha = s => createHash("sha256").update(s).digest("hex"), T = () => Date.now();

/* ---------- Seiten: einmal vorbereiten, mit strenger Inhaltsrichtlinie ---------- */
const app = existsSync(here("./app.mjs")) ? await import("./app.mjs") : (console.error("Hinweis: app.mjs fehlt bei GitHub. Das Spiel läuft, aber ohne App-Knopf."), { ASSETS: {}, HEADTAGS: "" });
/* Google AdSense: Nachweis, dass die Seite zum Werbekonto gehört. Es wird dabei noch nichts von Google geladen. */
const ADS = "pub-8570148838758839", ADSTXT = Buffer.from(`google.com, ${ADS}, DIRECT, f08c47fec0942fa0\n`);
const page = html.replace('<html lang="de">', '<html lang="de" data-online="1">').replace("</title>", `</title><meta name="google-adsense-account" content="ca-${ADS}">` + app.HEADTAGS), script = page.match(/<script>([\s\S]*)<\/script>/)[1];
/* Werbung: 'strict-dynamic' erlaubt nur Skripte, die das Spiel selbst nachlädt (AdSense), Bilder, Verbindungen und Rahmen nur von Google */
const GOOGLE = ["googlesyndication.com", "doubleclick.net", "google.com", "google.de", "gstatic.com", "googleadservices.com", "adtrafficquality.google"].map(d => "https://*." + d).join(" ");
const CSP = `default-src 'none';script-src 'sha256-${createHash("sha256").update(script).digest("base64")}' 'strict-dynamic';frame-src ${GOOGLE};style-src 'unsafe-inline';img-src 'self' data: blob: ${GOOGLE};font-src data: https://fonts.gstatic.com;connect-src 'self' ${GOOGLE};manifest-src 'self';worker-src 'self';base-uri 'none';form-action 'self';frame-ancestors 'none';object-src 'none'`;
const PLAIN = "default-src 'none';style-src 'unsafe-inline';base-uri 'none';form-action 'none';frame-ancestors 'none'";
const mk = (t, csp) => { const b = Buffer.from(t); return { b, z: gzipSync(b, { level: 9 }), tag: `"${sha(b).slice(0, 24)}"`, csp }; };
const PAGES = { "/": mk(page, CSP), "/impressum": mk(readFileSync(seite("impressum.html"), "utf8"), PLAIN), "/datenschutz": mk(readFileSync(seite("datenschutz.html"), "utf8"), PLAIN) };
{ const n = seite("nutzungsbedingungen.html"); if (n) PAGES["/nutzungsbedingungen"] = mk(readFileSync(n, "utf8"), PLAIN); else console.warn("nutzungsbedingungen.html fehlt bei GitHub"); }
PAGES["/spielen"] = PAGES["/"];
const DOMAIN = E.SPIEL_DOMAIN ?? "tanktown.online";
/* Öffentliche Startseite: steht unter "/" für alle, die nicht angemeldet sind. Das Spiel selbst liegt unter /spielen. Sie kommt ohne Skripte und ohne Google aus.
   Fehlt start.html, zeigt "/" wie früher direkt das Spiel */
const BILDER = {}, SEITE = "https://" + (DOMAIN || "tanktown.online");
{ const n = seite("start.html"), START = "default-src 'none';style-src 'unsafe-inline';img-src 'self' data:;font-src data:;manifest-src 'self';base-uri 'none';form-action 'none';frame-ancestors 'none'";
  if (n) {
    const werte = { URL: SEITE, SCHRIFT: (html.match(/^@font-face\{font-family:RG;.*$/gm) || []).join("\n"), LOGO: (html.match(/<svg class="logo"[\s\S]*?<\/svg>/) || ["<strong>Tanktown</strong>"])[0], ARTEN: String(SPECIES.size) };
    const t = readFileSync(n, "utf8").replace(/\{\{(\w+)\}\}/g, (m, k) => werte[k] ?? m).replace("</title>", `</title><meta name="google-adsense-account" content="ca-${ADS}">` + app.HEADTAGS);
    PAGES["/"] = { ...mk(t, START), start: true };
  } else console.warn("start.html fehlt bei GitHub, die Startseite zeigt direkt das Spiel");
  const ordner = here("./start/"); if (existsSync(ordner)) for (const f of readdirSync(ordner)) { const type = { webp: "image/webp", jpg: "image/jpeg", png: "image/png" }[f.split(".").pop()]; if (type) BILDER["/start/" + f] = { type, cache: "public, max-age=86400", b: readFileSync(new URL(f, ordner)) }; }
  BILDER["/sitemap.xml"] = { type: "application/xml; charset=utf-8", cache: "public, max-age=3600", b: Buffer.from(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${SEITE}/</loc></url></urlset>`) };
  BILDER["/robots.txt"] = { type: "text/plain; charset=utf-8", cache: "public, max-age=3600", b: Buffer.from(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${SEITE}/sitemap.xml\n`) }; }
const angemeldet = q => new RegExp("(?:^|;\\s*)" + COOKIE + "=[\\w-]{43}(?:;|$)").test(q.headers.cookie || "");
const HEAD = { "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Resource-Policy": "same-origin", "Permissions-Policy": "camera=(),microphone=(),geolocation=(),payment=()", ...(PROD ? { "Strict-Transport-Security": "max-age=31536000" } : {}) };

/* ---------- Bremsen gegen Ausprobieren und Überlastung ---------- */
const buckets = new Map();
function brake(key, max, perMs) { const n = T(); let b = buckets.get(key); if (!b) { if (buckets.size > 50000) buckets.delete(buckets.keys().next().value); buckets.set(key, b = { v: max, t: n, max, perMs }); } b.v = Math.min(max, b.v + (n - b.t) / perMs * max); b.t = n; if (b.v < 1) return false; b.v--; return true; }
setInterval(() => { const n = T(); for (const [k, b] of buckets) if (n - b.t > b.perMs) buckets.delete(k); }, 6e4).unref();
class Bad extends Error { constructor(m, s = 400) { super(m); this.status = s; } }
const slow = () => { throw new Bad("Zu viele Versuche. Bitte warte ein paar Minuten.", 429); };

/* ---------- Passwörter ---------- */
let hashing = 0, waiting = 0;
async function hash(pw, salt, N = 32768) { if (waiting > 24) throw new Bad("Gerade ist sehr viel los. Bitte versuch es gleich noch einmal.", 503); waiting++; try { while (hashing >= 2) await new Promise(r => setTimeout(r, 25)); } finally { waiting--; } hashing++; try { return await scrypt(pw.normalize("NFKC"), salt, 32, { N, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }); } finally { hashing--; } }
const makeHash = async pw => { const s = randomBytes(16); return `s1$${s.toString("hex")}$${(await hash(pw, s)).toString("hex")}`; };
const DUMMY = await makeHash(randomUUID());
async function check(pw, stored) { const [, s, h] = (stored || DUMMY).split("$"), a = await hash(pw, Buffer.from(s, "hex")), ok = timingSafeEqual(a, Buffer.from(h, "hex")); return ok && !!stored; }
const COMMON = /^(.)\1+$|^(1234567890|0123456789|12345678910|passwort\d*|password\d*|qwertz\w*|qwerty\w*|riffgarten\d*|tanktown\d*|hallo\w{0,2}\d*|iloveyou\d*|abcdefghij\w*)$/i;
const WEAK = /^(passwor[td]|qwert[zy]\w*|asdf\w*|yxcv\w*|abc\w{0,3}|hallo\w{0,4}|test\w{0,4}|admin\w{0,4}|login|geheim|schatz\w{0,3}|ichliebedich|iloveyou|letmein|welcome|willkommen|sommer|winter|herbst|fruehling|monkey|dragon|football|fussball|riffgarten|tanktown|aquarium|minecraft|fortnite|pokemon|superman|batman|master|sunshine|princess|prinzessin)+$/;
const bare = p => p.toLowerCase().replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/^[\d\W_]+|[\d\W_]+$/g, "").replace(/0/g, "o").replace(/[1!]/g, "i").replace(/3/g, "e").replace(/[4@]/g, "a").replace(/[5$]/g, "s");
function goodPw(pw, name) { if (typeof pw !== "string" || pw.length < 10 || pw.length > 128) throw new Bad("Das Passwort braucht 10 bis 128 Zeichen"); if (COMMON.test(pw) || WEAK.test(bare(pw)) || !bare(pw) && /^(\d{1,2}(\W?))\d{1,2}\2\d{2,4}$/.test(pw) || new Set(pw).size < 5 || pw.toLowerCase().includes(name.toLowerCase())) throw new Bad("Dieses Passwort ist zu leicht zu erraten"); return pw; }
const goodName = n => { if (typeof n !== "string" || !/^[A-Za-z0-9_]{3,16}$/.test(n)) throw new Bad("Der Nutzername braucht 3 bis 16 Zeichen: Buchstaben, Zahlen und _"); return n; };
const newRec = () => { const a = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", b = randomBytes(40); let s = ""; for (const x of b) { if (x < 248 && s.length < 20) s += a[x % 31]; } return s.length === 20 ? s.match(/.{5}/g).join("-") : newRec(); };
const cleanRec = r => String(r || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

/* ---------- Spieler im Speicher ---------- */
const users = new Map(), locks = new Map();
async function lock(keys, fn) { const ks = [...new Set(keys)].sort(), prev = ks.map(k => locks.get(k)), done = (async () => { await Promise.allSettled(prev); return fn(); })(), q = done.catch(() => {}); ks.forEach(k => locks.set(k, q)); q.then(() => ks.forEach(k => { if (locks.get(k) === q) locks.delete(k); })); return done; }
const splitKeys = json => { const o = JSON.parse(json), r = {}; for (const k in o) r[k] = JSON.stringify(o[k]); return r; }, glue = keys => "{" + Object.entries(keys).map(([k, v]) => JSON.stringify(k) + ":" + v).join(",") + "}";
async function player(uid) {
  let u = users.get(uid); if (u) { u.used = T(); return u; }
  const r = await db.one("SELECT id,name,role,ban,ver,state FROM users WHERE id=?", [uid]); if (!r) throw new Bad("Konto nicht gefunden", 401);
  u = { id: uid, name: r.name, role: r.role, ban: r.ban, dbv: r.ver, keys: splitKeys(r.state), rev: 1, epoch: id(), dirty: false, used: T(), last: null, mailAt: 0, mail: 0 }; if (users.size > 600) for (const [k, x] of users) if (!x.dirty && !locks.has(k)) { users.delete(k); break; } users.set(uid, u); return u;
}
const saveStmt = (u, keys) => ["UPDATE users SET state=?,ver=ver+1,seen=? WHERE id=? AND ver=?", [glue(keys), T(), u.id, u.dbv], true];
/* Schreibt den Stand und alles Zugehörige in einem Rutsch: entweder ganz oder gar nicht */
async function commit(u, keys, extra = []) { try { await db.tx([saveStmt(u, keys), ...extra]); } catch (e) { users.delete(u.id); if (e instanceof Conflict) throw new Bad("Das hat sich gerade geändert. Bitte versuch es noch einmal.", 409); throw e; } u.dbv++; u.dirty = false; }
function put(u, keys) { const p = {}; let ch = false; for (const k in keys) if (keys[k] !== u.keys[k]) { p[k] = 1; ch = true; } for (const k in u.keys) if (!(k in keys)) { p[k] = 0; ch = true; } u.keys = keys; if (ch) { u.rev++; u.dirty = true; } return p; }
const flushAll = async all => { for (const u of [...users.values()]) { if (u.dirty) await lock([u.id], async () => { if (u.dirty && users.get(u.id) === u) await commit(u, u.keys); }).catch(e => console.error("Speichern:", e.message)); if (!all && !u.dirty && T() - u.used > 15 * 6e4) users.delete(u.id); } };
let flushing = false; setInterval(async () => { if (flushing) return; flushing = true; try { await flushAll(false); } finally { flushing = false; } }, 12000).unref();
/* Post: Geld aus Verkäufen und Tiere aus Tauschen. Wird erst gelöscht, wenn es angekommen ist */
async function collect(u, force) {
  if (!force && T() - u.mailAt < 15000) return []; u.mailAt = T(); const l = await db.all("SELECT id,body FROM mail WHERE uid=? ORDER BY created LIMIT 25", [u.id]); let ev = [], left = 0;
  for (const m of l) { const b = JSON.parse(m.body), r = game.run(glue(u.keys), null, () => { const g = game.get(b.f, b.c, false); if (g.err) return g; if (b.x) game.xp(); if (b.d) game.prize(b.d); if (b.t) game.say(b.t); return g; }); if (r.err) { left++; continue; } await commit(u, r.keys, [["DELETE FROM mail WHERE id=?", [m.id], true]]); put(u, r.keys); u.dirty = false; ev.push(...r.ev); }
  u.mail = left; return ev;
}
const reply = (u, b, ev, before, patch) => { const base = { ver: u.epoch + ":" + u.rev, now: T(), ev, mail: u.mail }; if (b.ver !== before) return { ...base, full: "\u0001" }; const p = [], del = []; for (const k in patch) patch[k] ? p.push(k) : del.push(k); return { ...base, p, del }; };
/* baut die Antwort aus fertigen JSON-Stücken */
function render(u, o) { const { full, p, ...rest } = o; let s = JSON.stringify(rest).slice(0, -1); if (full) s += ',"full":' + glue(u.keys); else if (p) s += ',"p":{' + p.map(k => JSON.stringify(k) + ":" + u.keys[k]).join(",") + "}"; return s + "}"; }
async function step(u, b, ops, fn, extra) {
  const before = u.epoch + ":" + u.rev, patch = {}, add = p => { for (const k in p) patch[k] = p[k]; }; const old = u.keys, ev0 = await collect(u, !!b.hello || !!fn); for (const k in u.keys) if (u.keys[k] !== old[k]) patch[k] = 1;
  const r = game.run(glue(u.keys), ops, fn); if (r.bug) console.error("Regelfehler:", r.bug); if (r.err) { if (fn) throw new Bad(r.err); return { rep: reply(u, b, ev0, before, patch) }; }
  const ex = extra ? extra(r.r) : null; if (ex) { await commit(u, r.keys, ex); add(put(u, r.keys)); u.dirty = false; } else add(put(u, r.keys));
  return { rep: reply(u, b, [...ev0, ...r.ev], before, patch), r: r.r };
}
const logS = (kind, uid, info) => ["INSERT INTO log(id,created,kind,uid,info) VALUES(?,?,?,?,?)", [id(), T(), kind, uid, JSON.stringify(info).slice(0, 2000)]];
const mailS = (uid, body) => ["INSERT INTO mail(id,uid,body,created) VALUES(?,?,?,?)", [id(), uid, JSON.stringify(body), T()]];
const ready = u => { if (u.ban) throw new Bad("Dieses Konto ist gesperrt", 403); };
const num = (v, max, min = 0) => { if (!Number.isSafeInteger(v) || v < min || v > max) throw new Bad("Ungültige Zahl"); return v; };
const okId = v => { if (typeof v !== "string" || !/^[0-9a-f]{16}$/.test(v)) throw new Bad("Ungültige Anfrage"); return v; };

/* ---------- Anfragen ---------- */
const adminName = String(E.ADMIN_USER || "").toLowerCase();
const COOKIE = PROD ? "__Host-rg" : "rg";
const setCookie = (res, tok, age) => res.setHeader("Set-Cookie", `${COOKIE}=${tok}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${PROD ? "; Secure" : ""}`);
async function session(res, uid) { const t = randomBytes(32).toString("base64url"); await db.tx([["INSERT INTO sessions(h,uid,created,exp) VALUES(?,?,?,?)", [sha(t), uid, T(), T() + SESS]], ["DELETE FROM sessions WHERE uid=? AND h NOT IN (SELECT h FROM sessions WHERE uid=? ORDER BY created DESC LIMIT 8)", [uid, uid]]]); setCookie(res, t, SESS / 1000); }
/* Neue Konten: 0 = zu (privat), -1 = für alle offen, sonst offen bis zu diesem Zeitpunkt. Anfangs zu */
let reg = ((await db.one("SELECT v FROM meta WHERE k='reg'", [])) || { v: 0 }).v; const regOpen = () => reg === -1 || reg > Date.now();
/* Rechenaufgabe gegen Roboter: für Menschen unsichtbar, für Massen-Anmeldungen teuer. Jede gilt einmal und 10 Minuten */
const puzzles = new Map(), BITS = E.NODE_ENV === "test" ? 8 : 17;
function solved(p, n) { const t = typeof p === "string" ? puzzles.get(p) : 0; if (!t) return false; puzzles.delete(p); if (T() - t > 6e5 || !Number.isSafeInteger(n) || n < 0) return false; return createHash("sha256").update(p + ":" + n).digest().readUInt32BE(0) >>> (32 - BITS) === 0; }
setInterval(() => { const n = T(); for (const [k, t] of puzzles) if (n - t > 6e5) puzzles.delete(k); }, 6e4).unref();
const OPEN = {
  async puzzle(b, c) { if (!brake("pz" + c.ip, 30, 36e5)) slow(); if (puzzles.size > 5000) puzzles.delete(puzzles.keys().next().value); const p = randomBytes(12).toString("hex"); puzzles.set(p, T()); return { p, bits: BITS }; },
  async register(b, c) {
    if (b.website) throw new Bad("Das hat nicht geklappt"); if (b.ok !== true) throw new Bad("Bitte bestätige den Haken unten");
    const code = String(b.code || "").trim().slice(0, 100), same = x => !!x && timingSafeEqual(Buffer.from(sha(code)), Buffer.from(sha(x.trim()))), boss = !!adminName && String(b.name || "").toLowerCase() === adminName;
    if (boss && !same(E.ADMIN_CODE)) { if (!brake("inv" + c.ip, 8, 36e5) || !brake("invall", 40, 36e5)) slow(); throw new Bad(code ? "Der Admin-Code stimmt nicht" : "Für diesen Namen brauchst du den Admin-Code"); }
    const name = goodName(b.name), pw = goodPw(b.pw, name); if (game.rude(name) || !boss && /^(admin|moderator|support|riffgarten|tanktown|system)|_?bot$/i.test(name)) throw new Bad("Dieser Name ist nicht erlaubt");
    if (!boss && !regOpen()) throw new Bad("Tanktown ist zurzeit privat. Bitte frag die Person, die dir den Link gegeben hat.", 403);
    if (!solved(b.puz, b.non)) throw new Bad("Die Sicherheitsprüfung ist abgelaufen. Bitte versuch es noch einmal."); if (!brake("reg" + c.ip, 5, DAY) || !brake("regall", 200, DAY)) throw new Bad("Heute wurden schon zu viele Konten angelegt. Bitte versuch es morgen noch einmal.", 429); if (await db.one("SELECT 1 x FROM users WHERE lname=?", [name.toLowerCase()])) throw new Bad("Dieser Name ist schon vergeben");
    const rec = newRec(), uid = id();
    try { await db.tx([["INSERT INTO users(id,name,lname,pw,rec,role,created,seen,state) VALUES(?,?,?,?,?,?,?,?,?)", [uid, name, name.toLowerCase(), await makeHash(pw), await makeHash(cleanRec(rec)), "", T(), T(), game.create()]], logS("neu", uid, {})]); } catch (e) { if (e instanceof Conflict) throw new Bad("Dieser Name ist schon vergeben"); throw e; }
    await session(c.res, uid); return { rec };
  },
  async login(b, c) {
    const n = String(b.name || "").toLowerCase().slice(0, 32), pw = String(b.pw || "").slice(0, 128); if (!brake("in" + c.ip, 20, 9e5) || !brake("ina" + n + "@" + c.ip, 8, 9e5) || !brake("inb" + n, 60, 9e5)) slow();
    const u = await db.one("SELECT id,pw,ban FROM users WHERE lname=?", [n]); if (!await check(pw, u && u.pw)) throw new Bad("Name oder Passwort stimmt nicht", 403); if (u.ban) throw new Bad("Dieses Konto ist gesperrt", 403); await session(c.res, u.id); return {};
  },
  async recover(b, c) {
    const n = String(b.name || "").toLowerCase().slice(0, 32); if (!brake("re" + c.ip, 6, 36e5) || !brake("rea" + n, 5, 36e5)) slow();
    const u = await db.one("SELECT id,name,rec FROM users WHERE lname=?", [n]); if (!await check(cleanRec(b.rec), u && u.rec)) throw new Bad("Name oder Notfall-Code stimmt nicht", 403); const rec = newRec();
    await db.tx([["UPDATE users SET pw=?,rec=? WHERE id=?", [await makeHash(goodPw(b.pw, u.name)), await makeHash(cleanRec(rec)), u.id], true], ["DELETE FROM sessions WHERE uid=?", [u.id]], logS("pwreset", u.id, {})]); await session(c.res, u.id); return { rec };
  }
};
const isAdmin = u => !!adminName && u.name.toLowerCase() === adminName;
/* Kurzinfo über andere Spieler, 40 Sekunden zwischengespeichert */
const isBot = i => /^b07b07b0/.test(i);
const infos = new Map(); setInterval(() => { const n = T(); for (const [k, v] of infos) if (n - v.t > 4e4) infos.delete(k); }, 2e4).unref();
async function info(i, fresh) {
  const m = infos.get(i); if (m && !fresh && T() - m.t < 4e4) return m.x; const on = users.has(i);
  const x = await lock([i], async () => { let u; try { u = await player(i); } catch { return null; } if (u.ban) return null; const r = game.peek(glue(u.keys)), seen = JSON.parse(u.keys.seen || "0"); if (!on && !u.dirty) users.delete(i); return { name: u.name, ...r, live: !isBot(i) && T() - seen < 9e4 }; }); infos.set(i, { t: T(), x }); return x;
}
const listRow = q => ({ id: q.id, seller: q.name, price: q.price, fish: JSON.parse(q.fish) });
const AUTH = {
  sync: (b, c) => lock([c.uid], async () => { const u = await player(c.uid); ready(u); if (!Array.isArray(b.ops) || b.ops.length > 60) throw new Bad("Ungültige Anfrage"); const { rep } = await step(u, b, b.ops); if (b.hello) { rep.name = u.name; rep.role = isAdmin(u) ? "admin" : ""; if (rep.role) rep.reg = reg; } return [u, rep]; }),
  async market(b, c) {
    if (b.a === "list") { const o = { new: "l.created DESC", low: "l.price ASC", high: "l.price DESC" }[Object.hasOwn({ new: 1, low: 1, high: 1 }, b.sort) ? b.sort : "new"]; const q = "SELECT l.id,l.price,l.fish,u.name FROM listings l JOIN users u ON u.id=l.uid WHERE u.ban=0"; const [l, m] = [await db.all(`${q} ORDER BY ${o} LIMIT 48`, []), await db.all(`${q} AND l.uid=? ORDER BY l.created`, [c.uid])]; return { l: l.map(listRow), mine: m.map(listRow), max: LIST_MAX }; }
    if (b.a === "sell") return lock([c.uid], async () => {
      const u = await player(c.uid); ready(u); const p = num(b.p, PRICE_MAX, 1); if ((await db.one("SELECT COUNT(*) n FROM listings WHERE uid=?", [c.uid])).n >= LIST_MAX) throw new Bad(`Höchstens ${LIST_MAX} Angebote gleichzeitig`); const lid = id();
      const { rep } = await step(u, b, null, () => { if (game.level() < MIN_LV) return { err: `Der Markt öffnet ab Level ${MIN_LV}` }; const g = game.give([b.f], 0); if (g.err) return g; if (!g.fish.length) return { err: "Dieses Tier ist nicht mehr da" }; return game.keeps() || { json: JSON.stringify(g.fish[0]), sp: g.fish[0].sp }; }, r => [["INSERT INTO listings(id,uid,sp,price,fish,created) VALUES(?,?,?,?,?,?)", [lid, c.uid, r.sp, p, r.json, T()]], logS("angebot", c.uid, { lid, p, sp: r.sp })]); return [u, rep];
    });
    if (b.a === "back" || b.a === "buy") { const lid = okId(b.id); return lock([c.uid, "l" + lid], async () => {
      const u = await player(c.uid); ready(u); const q = await db.one("SELECT l.*,u.name,u.ban FROM listings l JOIN users u ON u.id=l.uid WHERE l.id=?", [lid]); if (!q || (q.ban && q.uid !== c.uid)) throw new Bad("Das Angebot ist schon weg"); const own = q.uid === c.uid; if ((b.a === "back") !== own) throw new Bad(own ? "Das ist dein eigenes Angebot" : "Das ist nicht dein Angebot"); const f = JSON.parse(q.fish);
      const { rep } = await step(u, b, null, () => { if (own) return game.get([f], 0, false); if (game.level() < MIN_LV) return { err: `Der Markt öffnet ab Level ${MIN_LV}` }; const g = game.give([], q.price); if (g.err) return g; const h = game.get([f], 0); if (h.err) return h; game.xp(); game.say(`${f.name} (${game.nameOf(f.sp)}) gehört jetzt dir`); return { ok: 1 }; }, () => [["DELETE FROM listings WHERE id=? AND price=?", [lid, q.price], true], ...(own ? [] : [mailS(q.uid, { f: [], c: q.price, x: 1, t: `${u.name} hat ${f.name} gekauft: +${q.price.toLocaleString("de-DE")} Münzen` })]), logS(own ? "zurueck" : "kauf", c.uid, { lid, p: q.price, von: q.uid, fisch: f.id })]); return [u, rep];
    }); }
    throw new Bad("Ungültige Anfrage");
  },
  async trade(b, c) {
    if (b.a === "list") { const old = await db.all("SELECT id FROM trades WHERE created<? LIMIT 20", [T() - OFFER_DAYS * DAY]); for (const o of old) await closeTrade(o.id, null).catch(() => {}); const q = "SELECT t.*,x.name an,y.name bn FROM trades t JOIN users x ON x.id=t.a JOIN users y ON y.id=t.b WHERE ", f = t => ({ id: t.id, from: t.an, to: t.bn, give: JSON.parse(t.give), gc: t.gc, ws: t.ws, wc: t.wc, mask: t.mask }); return { in: (await db.all(q + "t.b=? AND x.ban=0 ORDER BY t.created DESC LIMIT 20", [c.uid])).map(f), out: (await db.all(q + "t.a=? ORDER BY t.created DESC", [c.uid])).map(f) }; }
    if (b.a === "offer") { if (!brake("of" + c.uid, 20, 36e5)) slow(); const to = await db.one("SELECT id,name,ban FROM users WHERE lname=?", [String(b.to || "").toLowerCase().slice(0, 32)]); if (!to || to.ban) throw new Bad("Diesen Spieler gibt es nicht"); if (to.id === c.uid) throw new Bad("Mit dir selbst kannst du nicht tauschen"); if (isBot(to.id)) throw new Bad("Computer-Nachbarn tauschen nicht"); const wc = num(b.wc, PRICE_MAX), gc = num(b.c, PRICE_MAX), ws = b.ws === "" || SPECIES.has(b.ws) ? b.ws : ""; return lock([c.uid], async () => {
      const u = await player(c.uid); ready(u); if ((await db.one("SELECT COUNT(*) n FROM trades WHERE a=?", [c.uid])).n >= OFFER_MAX) throw new Bad(`Höchstens ${OFFER_MAX} offene Angebote`); if ((await db.one("SELECT COUNT(*) n FROM trades WHERE b=?", [to.id])).n >= 20) throw new Bad("Dieser Spieler hat gerade zu viele Angebote"); const tid = id();
      const { rep } = await step(u, b, null, () => { if (game.level() < MIN_LV) return { err: `Tauschen geht ab Level ${MIN_LV}` }; if (ws && !game.can(ws)) return { err: "Diese Art hast du noch nicht freigeschaltet" }; const g = game.give(b.mine, gc); if (g.err) return g; if (!g.fish.length && !g.coins) return { err: "Leg einen Fisch oder Münzen ins Angebot" }; return game.keeps() || { json: JSON.stringify([...g.fish]), mask: game.mask() }; }, r => [["INSERT INTO trades(id,a,b,give,gc,ws,wc,mask,created) VALUES(?,?,?,?,?,?,?,?,?)", [tid, c.uid, to.id, r.json, gc, ws, wc, r.mask, T()]], logS("tauschangebot", c.uid, { tid, an: to.id, gc, wc })]); return [u, rep];
    }); }
    const tid = okId(b.id); if (b.a === "close") { await closeTrade(tid, c.uid); return lock([c.uid], async () => { const u = await player(c.uid); return [u, (await step(u, { ...b, hello: 1 }, [])).rep]; }); }
    if (b.a === "accept") return lock([c.uid, "t" + tid], async () => {
      const u = await player(c.uid); ready(u); const t = await db.one("SELECT t.*,x.name an,x.ban FROM trades t JOIN users x ON x.id=t.a WHERE t.id=? AND t.b=?", [tid, c.uid]); if (!t || t.ban) throw new Bad("Das Angebot gibt es nicht mehr"); const pay = num(b.c, PRICE_MAX); if (pay < t.wc) throw new Bad(`${t.an} möchte ${t.wc} Münzen`); const keys = game.species();
      const { rep } = await step(u, b, null, () => { if (game.level() < MIN_LV) return { err: `Tauschen geht ab Level ${MIN_LV}` }; const g = game.give(b.mine, pay); if (g.err) return g; if (t.ws && !g.fish.some(f => f.sp === t.ws)) return { err: `${t.an} möchte: ${game.nameOf(t.ws)}` }; if (g.fish.some(f => t.mask[keys.indexOf(f.sp)] !== "1")) return { err: `${t.an} hat diese Art noch nicht freigeschaltet` }; const h = game.get(JSON.parse(t.give), t.gc); if (h.err) return h; const k = game.keeps(); if (k) return k; game.xp(); game.say("Tausch geglückt!"); return { json: JSON.stringify([...g.fish]) }; }, r => [["DELETE FROM trades WHERE id=?", [tid], true], mailS(t.a, { f: JSON.parse(r.json), c: pay, x: 1, t: `${u.name} hat deinen Tausch angenommen` }), logS("tausch", c.uid, { tid, mit: t.a, gegeben: JSON.parse(r.json).map(f => f.id), pay, bekommen: JSON.parse(t.give).map(f => f.id), gc: t.gc })]); return [u, rep];
    });
    throw new Bad("Ungültige Anfrage");
  },
  /* Echte Nachbarn: ansehen, in die Leiste holen, helfen */
  async nb(b, c) {
    const uidOk = v => { if (typeof v !== "string" || !/^[0-9a-f]{16}$/.test(v)) throw new Bad("Ungültige Anfrage"); return v; };
    if (b.a === "list") {
      const me = await lock([c.uid], () => player(c.uid)); ready(me); const f = [];
      for (const i of JSON.parse(me.keys.fr || "[]").slice(0, 8)) { const x = await info(i); if (x) f.push({ id: i, name: x.name, lv: x.lv, h: x.h, a: x.a, on: x.on, fish: x.fish, live: x.live }); }
      if (!b.o) return { f }; if (!brake("nl" + c.uid, 20, 6e4)) slow();
      const l = await db.all("SELECT id FROM users WHERE ban=0 AND id<>? ORDER BY id LIKE 'b07b07b0%',RANDOM() LIMIT 6", [c.uid]), o = []; for (const { id: i } of l) { const x = await info(i); if (x) o.push({ id: i, name: x.name, tank: x.tank }); } return { f, o };
    }
    /* Alle Konten: wer gerade spielt zuerst, Computer-Nachbarn zuletzt */
    if (b.a === "all") {
      if (!brake("nx" + c.uid, 40, 6e4)) slow(); const from = num(b.from, 1e6), s = String(b.s || "").toLowerCase().replace(/[^a-z0-9_]/g, "").slice(0, 16), w = "ban=0 AND (?='' OR instr(lname,?)>0)", nw = T();
      const l = await db.all(`SELECT id,name,seen,json_extract(state,'$.xp') xp FROM users WHERE ${w} ORDER BY id LIKE 'b07b07b0%',seen DESC,id LIMIT 31 OFFSET ?`, [s, s, from]), n = from ? 0 : (await db.one(`SELECT COUNT(*) n FROM users WHERE ${w}`, [s, s])).n;
      return { n, more: l.length > 30, l: l.slice(0, 30).map(r => { const u = users.get(r.id), bot = isBot(r.id), seen = Math.max(r.seen, u ? JSON.parse(u.keys.seen || "0") : 0); return { id: r.id, name: r.name, lv: game.lvOf(u ? u.keys.xp : r.xp), bot, me: r.id === c.uid, live: !bot && nw - seen < 9e4, ago: bot ? 0 : nw - seen }; }) };
    }
    if (b.a === "visit") { if (!brake("nv" + c.uid, 40, 6e4)) slow(); const i = uidOk(b.id), x = await info(i, true); if (!x) throw new Bad("Diesen Spieler gibt es nicht mehr"); return { id: i, name: x.name, tank: x.tank }; }
    if (b.a === "add" || b.a === "del") {
      if (!brake("na" + c.uid, 40, 36e5)) slow(); let t = null; if (b.a === "add") { t = b.id ? await db.one("SELECT id,name FROM users WHERE id=? AND ban=0", [uidOk(b.id)]) : await db.one("SELECT id,name FROM users WHERE lname=? AND ban=0", [String(b.name || "").toLowerCase().slice(0, 32)]); if (!t) throw new Bad("Diesen Spieler gibt es nicht"); if (t.id === c.uid) throw new Bad("Das bist du selbst"); }
      const i = t ? t.id : uidOk(b.id), rep = await lock([c.uid], async () => { const u = await player(c.uid); ready(u); return render(u, (await step(u, b, null, () => game.friend(i, b.a === "add"))).rep); }); return { name: t ? t.name : "", sync: JSON.parse(rep) };
    }
    if (b.a === "help") {
      const i = uidOk(b.id); if (i === c.uid || !Array.isArray(b.e) || !Array.isArray(b.c) || b.e.length > 40 || b.c.length > 25) throw new Bad("Ungültige Anfrage");
      return lock([c.uid, i], async () => {
        const u = await player(c.uid); ready(u); let t; try { t = await player(i); ready(t); } catch { throw new Bad("Diesen Spieler gibt es nicht mehr"); }
        /* nur Futter zählt, das der Helfer wirklich gestreut hat */
        const pool = {}; for (const q of JSON.parse(u.keys.fl || "[]")) pool[q[0]] = (pool[q[0]] || 0) + 1; const e = b.e.filter(q => Array.isArray(q) && pool[q[1]] > 0 && pool[q[1]]-- > 0);
        const h = game.help(glue(t.keys), e, b.c, u.name); if (h.keys) { put(t, h.keys); infos.delete(i); } const { rep } = await step(u, b, null, () => game.thanks(h.used, h.n, h.all, i, t.name)); return [u, rep];
      });
    }
    throw new Bad("Ungültige Anfrage");
  },
  /* Geschenk an einen Freund: beide Stände werden zusammen gespeichert */
  async gift(b, c) {
    if (!brake("gi" + c.uid, 20, 36e5)) slow(); const i = okId(b.id), g = num(b.g, game.greets() - 1), k = b.k; if (i === c.uid || typeof k !== "string" || !game.isGift(k)) throw new Bad("Ungültige Anfrage");
    return lock([c.uid, i], async () => {
      const u = await player(c.uid); ready(u); let t; try { t = await player(i); ready(t); } catch { throw new Bad("Diesen Spieler gibt es nicht mehr"); }
      const keys = game.recv(glue(t.keys), u.name, g, k); if (!keys) throw new Bad("Das geht gerade nicht");
      let rep; try { ({ rep } = await step(u, b, null, () => game.send(i, k), () => [saveStmt(t, keys)])); } catch (e) { if (!(e instanceof Bad) || e.status === 409) users.delete(i); throw e; } t.dbv++; put(t, keys); t.dirty = false; return [u, rep];
    });
  },
  async report(b, c) { if (!brake("rp" + c.uid, 10, DAY)) slow(); const t = await db.one("SELECT id FROM users WHERE lname=?", [String(b.name || "").toLowerCase().slice(0, 32)]); if (!t || t.id === c.uid) throw new Bad("Diesen Spieler gibt es nicht"); await db.tx([["INSERT INTO reports(id,target,by_uid,created) VALUES(?,?,?,?) ON CONFLICT DO NOTHING", [id(), t.id, c.uid, T()]]]); return { ok: 1 }; },
  async logout(b, c) { await db.tx([["DELETE FROM sessions WHERE h=?", [c.sh]]]); setCookie(c.res, "", 0); return {}; },
  async account(b, c) {
    if (b.a === "others") { await db.tx([["DELETE FROM sessions WHERE uid=? AND h<>?", [c.uid, c.sh]]]); return { ok: 1 }; }
    if (b.a === "export") return lock([c.uid], async () => { if (!brake("ex" + c.uid, 5, 36e5)) slow(); const u = await player(c.uid), q = await db.one("SELECT name,created,seen FROM users WHERE id=?", [c.uid]); return { data: { konto: q, spielstand: JSON.parse(glue(u.keys)), angebote: await db.all("SELECT price,fish,created FROM listings WHERE uid=?", [c.uid]), tausche: await db.all("SELECT give,gc,ws,wc,created FROM trades WHERE a=?", [c.uid]), herzen: (await db.one("SELECT COUNT(*) n FROM hearts WHERE voter=?", [c.uid])).n, protokoll: await db.all("SELECT created,kind,info FROM log WHERE uid=?", [c.uid]) } }; });
    if (!brake("ac" + c.uid, 6, 9e5)) slow(); const q = await db.one("SELECT name,pw FROM users WHERE id=?", [c.uid]); if (!await check(String(b.pw || "").slice(0, 128), q && q.pw)) throw new Bad("Das Passwort stimmt nicht", 403);
    if (b.a === "pw") { await db.tx([["UPDATE users SET pw=? WHERE id=?", [await makeHash(goodPw(b.neu, q.name)), c.uid], true], ["DELETE FROM sessions WHERE uid=? AND h<>?", [c.uid, c.sh]], logS("pwneu", c.uid, {})]); return { ok: 1 }; }
    if (b.a === "delete") { for (const t of await db.all("SELECT id FROM trades WHERE b=?", [c.uid])) await closeTrade(t.id, c.uid).catch(() => {}); return lock([c.uid], async () => { users.delete(c.uid); await db.tx(["users WHERE id", "sessions WHERE uid", "mail WHERE uid", "listings WHERE uid", "trades WHERE a", "trades WHERE b", "log WHERE uid", "reports WHERE target", "reports WHERE by_uid", "hearts WHERE voter", "hearts WHERE target"].map(w => [`DELETE FROM ${w}=?`, [c.uid]])); setCookie(c.res, "", 0); return { ok: 1 }; }); }
    throw new Bad("Ungültige Anfrage");
  },
  async admin(b, c) {
    const u = await player(c.uid); if (!isAdmin(u)) throw new Bad("Nicht erlaubt", 403); if (b.a === "reports") return { l: await db.all("SELECT u.name target,COUNT(*) n FROM reports r JOIN users u ON u.id=r.target WHERE u.ban=0 GROUP BY r.target ORDER BY n DESC LIMIT 50", []) };
    if (b.a === "reg") { const v = { zu: 0, stunde: T() + 36e5, offen: -1 }; if (!Object.hasOwn(v, b.v)) throw new Bad("Ungültige Anfrage"); await db.tx([["INSERT INTO meta(k,v) VALUES('reg',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v", [v[b.v]]], logS("anmeldung", c.uid, { v: b.v })]); reg = v[b.v]; return { reg }; }
    if (b.a === "backup") { if (!brake("bk" + c.uid, 5, 36e5)) slow(); const q = await db.one("SELECT pw FROM users WHERE id=?", [c.uid]); if (!await check(String(b.pw || "").slice(0, 128), q && q.pw)) throw new Bad("Das Passwort stimmt nicht", 403); await flushAll(true); const data = { stand: new Date().toISOString() }; for (const t of ["users", "mail", "listings", "trades", "reports", "log", "meta", "hearts"]) data[t] = await db.all(`SELECT * FROM ${t}`, []); await db.tx([logS("sicherung", c.uid, { konten: data.users.length })]); return { data }; }
    if (b.a !== "ban" && b.a !== "unban") throw new Bad("Ungültige Anfrage"); const t = await db.one("SELECT id FROM users WHERE lname=?", [String(b.name || "").toLowerCase().slice(0, 32)]); if (!t || t.id === c.uid) throw new Bad("Diesen Spieler gibt es nicht");
    return lock([t.id], async () => { const p = users.get(t.id); if (p && p.dirty) await commit(p, p.keys); await db.tx([["UPDATE users SET ban=? WHERE id=?", [b.a === "ban" ? 1 : 0, t.id], true], ["DELETE FROM sessions WHERE uid=?", [t.id]], logS(b.a, t.id, { von: c.uid })]); users.delete(t.id); return { ok: 1 }; });
  }
};
/* Angebot beenden: alles geht per Post an den Absender zurück */
async function closeTrade(tid, uid) { return lock(["t" + tid], async () => { const t = await db.one("SELECT * FROM trades WHERE id=?", [tid]); if (!t || (uid && t.a !== uid && t.b !== uid)) throw new Bad("Das Angebot gibt es nicht mehr"); await db.tx([["DELETE FROM trades WHERE id=?", [tid], true], mailS(t.a, { f: JSON.parse(t.give), c: t.gc, t: uid === t.a ? "Angebot zurückgezogen" : uid ? "Dein Tauschangebot wurde abgelehnt. Alles ist wieder da." : "Dein Tauschangebot ist abgelaufen. Alles ist wieder da." }), logS("tauschende", t.a, { tid })]); }); }

/* ---------- Webserver ---------- */
const ipOf = q => String(PROD ? q.headers["cf-connecting-ip"] || String(q.headers["x-forwarded-for"] || "").split(",").map(x => x.trim()).filter(x => x && !/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd])/i.test(x)).pop() || q.socket.remoteAddress : q.socket.remoteAddress).slice(0, 64).replace(/^((?:[0-9a-f]{0,4}:){4}).*$/i, "$1");
const body = (q, max) => new Promise((ok, no) => { let n = 0; const l = []; q.on("data", d => { n += d.length; if (n > max) { no(new Bad("Zu viele Daten", 413)); q.destroy(); } else l.push(d); }); q.on("end", () => { try { const o = JSON.parse(Buffer.concat(l).toString("utf8") || "{}"); if (!o || typeof o !== "object" || Array.isArray(o)) throw 0; ok(o); } catch { no(new Bad("Ungültige Anfrage")); } }); q.on("error", no); });
const out = (q, res, code, text) => { const h = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...HEAD }; if (text.length > 1400 && /\bgzip\b/.test(q.headers["accept-encoding"] || "")) { h["Content-Encoding"] = "gzip"; text = gzipSync(text, { level: 5 }); } res.writeHead(code, h).end(text); };
let busy = 0;
const server = http.createServer({ maxHeaderSize: 8192 }, async (q, res) => {
  try {
    const path = (q.url || "/").split("?")[0]; if (path === "/healthz") return res.writeHead(200, { "Content-Type": "text/plain", ...HEAD }).end("ok");
    /* Alte Render-Adresse: Seiten gehen auf die richtige Domain, laufende Spiele speichern dort noch fertig */
    if (DOMAIN && (q.method === "GET" || q.method === "HEAD") && Object.hasOwn(PAGES, path) && /\.onrender\.com$/i.test(q.headers.host || "")) return res.writeHead(302, { Location: "https://" + DOMAIN + path, "Cache-Control": "no-store", ...HEAD }).end();
    const ip = ipOf(q); if (!brake("ip" + ip, 240, 6e4)) return out(q, res, 429, JSON.stringify({ error: "Zu viele Anfragen" }));
    if (busy > 150) return out(q, res, 503, JSON.stringify({ error: "Gerade ist sehr viel los. Bitte versuch es gleich noch einmal." })); busy++; let once = true; res.on("close", () => { if (once) { once = false; busy--; } });
    if ((q.method === "GET" || q.method === "HEAD") && Object.hasOwn(BILDER, path)) { const a = BILDER[path]; return res.writeHead(200, { "Content-Type": a.type, "Cache-Control": a.cache, "Content-Length": a.b.length, ...HEAD, ...(path === "/start/teilen.jpg" ? { "Cross-Origin-Resource-Policy": "cross-origin" } : {}) }).end(q.method === "HEAD" ? undefined : a.b); }
    if (q.method === "GET" && q.headers["if-none-match"] === undefined && !brake("pg" + ip, 40, 6e4)) return res.writeHead(429, { "Content-Type": "text/plain; charset=utf-8", ...HEAD }).end("Zu viele Aufrufe. Bitte warte eine Minute.");
    if (q.method === "GET" || q.method === "HEAD") { const a = path === "/ads.txt" ? { type: "text/plain; charset=utf-8", cache: "public, max-age=3600", b: ADSTXT } : Object.hasOwn(app.ASSETS, path) ? app.ASSETS[path] : null; if (a) return res.writeHead(200, { "Content-Type": a.type, "Cache-Control": a.cache, "Content-Length": a.b.length, ...HEAD }).end(q.method === "HEAD" ? undefined : a.b); const p = Object.hasOwn(PAGES, path) ? PAGES[path].start && angemeldet(q) ? PAGES["/spielen"] : PAGES[path] : null; if (!p) return res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", ...HEAD }).end("Nicht gefunden"); const h = { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": p.csp, "Cache-Control": "no-cache", ...(reg === -1 ? {} : { "X-Robots-Tag": "noindex, nofollow" }), ETag: p.tag, Vary: path === "/" ? "Accept-Encoding, Cookie" : "Accept-Encoding", ...HEAD, "Referrer-Policy": "strict-origin-when-cross-origin" }; if (q.headers["if-none-match"] === p.tag) return res.writeHead(304, h).end(); const z = /\bgzip\b/.test(q.headers["accept-encoding"] || ""); if (z) h["Content-Encoding"] = "gzip"; return res.writeHead(200, h).end(q.method === "HEAD" ? undefined : z ? p.z : p.b); }
    if (q.method !== "POST" || !path.startsWith("/api/")) return res.writeHead(405, HEAD).end();
    /* Schutz gegen Anfragen, die eine fremde Webseite im Namen des Spielers schickt */
    let o = null; try { o = q.headers.origin && new URL(q.headers.origin).host; } catch { o = "?"; } if (q.headers["x-riff"] !== "1" || !/^application\/json\b/.test(q.headers["content-type"] || "") || (o !== null && o !== undefined && o !== q.headers.host)) throw new Bad("Nicht erlaubt", 403);
    const name = path.slice(5), b = await body(q, 48 * 1024), c = { ip, res };
    if (Object.hasOwn(OPEN, name)) return out(q, res, 200, JSON.stringify(await OPEN[name](b, c)));
    if (!Object.hasOwn(AUTH, name)) throw new Bad("Nicht gefunden", 404);
    const tok = (q.headers.cookie || "").split(/;\s*/).map(x => x.split("=")).find(x => x[0] === COOKIE)?.[1]; if (!tok || !/^[\w-]{43}$/.test(tok)) throw new Bad("Bitte melde dich an", 401);
    const sh = sha(tok), s = await db.one("SELECT uid,exp FROM sessions WHERE h=?", [sh]); if (!s || s.exp < T()) throw new Bad("Bitte melde dich an", 401); c.uid = s.uid; c.sh = sh; if (!brake("u" + s.uid, 150, 6e4)) slow();
    /* dieselbe Anfrage noch einmal (Netzfehler): alte Antwort schicken, nichts doppelt ausführen */
    const rid = typeof b.rid === "string" && /^\w{8,40}$/.test(b.rid) ? name + b.rid : null, mine = replies.get(s.uid) || [], seen = rid && mine.find(x => x.r === rid); if (seen) return out(q, res, 200, await seen.p);
    const job = (async () => { const r = await AUTH[name](b, c); return Array.isArray(r) ? (name === "sync" ? render(r[0], r[1]) : `{"sync":${render(r[0], r[1])}}`) : JSON.stringify(r); })(); if (rid) { const e = { r: rid, p: job, t: T() }; replies.set(s.uid, [...mine, e].slice(-4)); job.catch(() => replies.set(s.uid, (replies.get(s.uid) || []).filter(x => x !== e))); } out(q, res, 200, await job);
  } catch (e) { const known = e instanceof Bad; if (!known) console.error(new Date().toISOString(), q.url, e.stack || e); if (!res.headersSent) out(q, res, known ? e.status : 500, JSON.stringify({ error: known ? e.message : "Da ist etwas schiefgelaufen. Bitte versuch es gleich noch einmal." })); else res.destroy(); }
});
const replies = new Map(); setInterval(() => { const n = T(); for (const [k, v] of replies) if (!v.length || n - v[v.length - 1].t > 9e4) replies.delete(k); }, 2e4).unref();
/* Aufräumen: abgelaufene Anmeldungen, altes Protokoll, liegengebliebene Tauschangebote */
const tidy = async () => { try { await db.tx([["DELETE FROM sessions WHERE exp<?", [T()]], ["DELETE FROM log WHERE created<?", [T() - 90 * DAY]], /* alte Herzen der früheren Bestenliste laufen nach 8 Wochen aus */ ["DELETE FROM hearts WHERE week<?", [Math.floor((T() / DAY + 3) / 7) - 8]]]); for (const o of await db.all("SELECT id FROM trades WHERE created<? LIMIT 50", [T() - OFFER_DAYS * DAY])) await closeTrade(o.id, null).catch(() => {}); } catch (e) { console.error("Aufräumen:", e.message); } }; tidy(); setInterval(tidy, 6 * 36e5).unref();
/* Computer-Nachbarn anlegen und alle paar Stunden versorgen */
const botCare = async () => { for (const [i, name] of game.bots()) try {
  await lock([i], async () => { if (!await db.one("SELECT 1 x FROM users WHERE id=?", [i])) { if (await db.one("SELECT 1 x FROM users WHERE lname=?", [name.toLowerCase()])) return; await db.tx([["INSERT INTO users(id,name,lname,pw,rec,role,created,seen,state) VALUES(?,?,?,?,?,?,?,?,?)", [i, name, name.toLowerCase(), DUMMY, DUMMY, "", T(), T(), game.bot(null)]]]); return; }
    const u = await player(i); if (T() - JSON.parse(u.keys.seen || "0") > 5 * 36e5) { put(u, splitKeys(game.bot(glue(u.keys)))); infos.delete(i); } });
} catch (e) { console.error("Computer-Nachbarn:", e.message); } }; await botCare(); setInterval(botCare, 36e5).unref();
server.maxConnections = 1500; server.headersTimeout = 15000; server.requestTimeout = 20000; server.keepAliveTimeout = 65000; server.maxRequestsPerSocket = 500;
let ending = false; const end = async () => { if (ending) return; ending = true; server.close(); server.closeIdleConnections(); await flushAll(true); await db.close(); process.exit(0); }; process.on("SIGTERM", end); process.on("SIGINT", end);
process.on("unhandledRejection", e => console.error("Fehler:", e && e.message));
server.listen(PORT, () => console.log(`Tanktown läuft auf Port ${PORT}${PROD ? "" : ": http://localhost:" + PORT}`));
