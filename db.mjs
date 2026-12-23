/* Datenbank: Turso (online, über HTTPS) oder eine lokale Datei zum Ausprobieren.
   Alle Werte gehen getrennt vom SQL-Text an die Datenbank, das verhindert SQL-Einschleusung. */
const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,name TEXT NOT NULL,lname TEXT NOT NULL UNIQUE,pw TEXT NOT NULL,rec TEXT NOT NULL,role TEXT NOT NULL DEFAULT '',ban INTEGER NOT NULL DEFAULT 0,created INTEGER NOT NULL,seen INTEGER NOT NULL,ver INTEGER NOT NULL DEFAULT 1,state TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS sessions(h TEXT PRIMARY KEY,uid TEXT NOT NULL,created INTEGER NOT NULL,exp INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS s_uid ON sessions(uid)",
  "CREATE TABLE IF NOT EXISTS mail(id TEXT PRIMARY KEY,uid TEXT NOT NULL,body TEXT NOT NULL,created INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS m_uid ON mail(uid)",
  "CREATE TABLE IF NOT EXISTS listings(id TEXT PRIMARY KEY,uid TEXT NOT NULL,sp TEXT NOT NULL,price INTEGER NOT NULL,fish TEXT NOT NULL,created INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS l_uid ON listings(uid)",
  "CREATE INDEX IF NOT EXISTS l_new ON listings(created)",
  "CREATE INDEX IF NOT EXISTS l_price ON listings(price)",
  "CREATE TABLE IF NOT EXISTS trades(id TEXT PRIMARY KEY,a TEXT NOT NULL,b TEXT NOT NULL,give TEXT NOT NULL,gc INTEGER NOT NULL,ws TEXT NOT NULL,wc INTEGER NOT NULL,mask TEXT NOT NULL,created INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS t_a ON trades(a)", "CREATE INDEX IF NOT EXISTS t_b ON trades(b)",
  "CREATE TABLE IF NOT EXISTS reports(id TEXT PRIMARY KEY,target TEXT NOT NULL,by_uid TEXT NOT NULL,created INTEGER NOT NULL,UNIQUE(target,by_uid))",
  "CREATE TABLE IF NOT EXISTS log(id TEXT PRIMARY KEY,created INTEGER NOT NULL,kind TEXT NOT NULL,uid TEXT NOT NULL,info TEXT NOT NULL)",
  "CREATE INDEX IF NOT EXISTS g_c ON log(created)",
  "CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY,v INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS hearts(week INTEGER NOT NULL,voter TEXT NOT NULL,target TEXT NOT NULL,PRIMARY KEY(week,voter,target))",
  "CREATE INDEX IF NOT EXISTS h_t ON hearts(week,target)",
  /* Wächter: schlägt fehl, wenn eine Änderung nicht genau eine Zeile getroffen hat */
  "CREATE TABLE IF NOT EXISTS guard(ok INTEGER NOT NULL)"
];
const GUARD = "INSERT INTO guard(ok) SELECT CASE WHEN changes()=1 THEN 1 END";
export class Conflict extends Error {}
export async function openDb({ url, token, file }) {
  let all, tx, close = async () => {};
  if (url) {
    const base = url.trim().replace(/^(libsql|turso):\/\//, "https://").replace(/\/+$/, "");
    if (!/^https:\/\//.test(base) && !/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(base + "/")) throw new Error("TURSO_URL muss mit libsql:// oder https:// beginnen");
    const enc = v => v === null || v === undefined ? { type: "null" } : typeof v === "number" ? (Number.isInteger(v) ? { type: "integer", value: String(v) } : { type: "float", value: v }) : { type: "text", value: String(v) };
    const dec = v => v.type === "null" ? null : v.type === "integer" ? Number(v.value) : v.value;
    const send = async requests => {
      const r = await fetch(base + "/v2/pipeline", { method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ baton: null, requests: [...requests, { type: "close" }] }), signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error("Datenbank antwortet mit " + r.status + " " + (await r.text().catch(() => "")).replace(/eyJ[\w.-]+/g, "***").slice(0, 200));
      const j = await r.json(), o = j.results && j.results[0]; if (!o || o.type !== "ok") throw new Error("Datenbankfehler: " + (o && o.error && o.error.message)); return o.response.result;
    };
    const stmt = (sql, args = [], rows = false) => ({ sql, args: args.map(enc), want_rows: rows });
    all = async (sql, args) => { const r = await send([{ type: "execute", stmt: stmt(sql, args, true) }]), c = r.cols.map(x => x.name); return r.rows.map(w => Object.fromEntries(w.map((v, i) => [c[i], dec(v)]))); };
    tx = async list => {
      const steps = [{ stmt: stmt("BEGIN IMMEDIATE") }]; const add = s => steps.push({ stmt: s, condition: { type: "ok", step: steps.length - 1 } });
      for (const [sql, args, one] of list) { add(stmt(sql, args)); if (one) add(stmt(GUARD)); } add(stmt("DELETE FROM guard")); add(stmt("COMMIT"));
      const last = steps.length - 1; steps.push({ stmt: stmt("ROLLBACK"), condition: { type: "not", cond: { type: "ok", step: last } } });
      const r = await send([{ type: "batch", batch: { steps } }]), e = r.step_errors.slice(0, last + 1).find(Boolean);
      if (e) { if (/guard|constraint/i.test(e.message)) throw new Conflict(e.message); throw new Error("Datenbankfehler: " + e.message); }
      if (!r.step_results[last]) throw new Error("Datenbank hat nicht gespeichert");
    };
  } else {
    const { DatabaseSync } = await import("node:sqlite"); const d = new DatabaseSync(file); d.exec("PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;PRAGMA busy_timeout=4000");
    all = async (sql, args = []) => d.prepare(sql).all(...args).map(r => ({ ...r }));
    tx = async list => { d.exec("BEGIN IMMEDIATE"); try { for (const [sql, args = [], one] of list) { const r = d.prepare(sql).run(...args.map(v => v === undefined ? null : v)); if (one && Number(r.changes) !== 1) throw new Conflict("nicht genau eine Zeile"); } d.exec("COMMIT"); } catch (e) { d.exec("ROLLBACK"); if (/constraint/i.test(e.message) && !(e instanceof Conflict)) throw new Conflict(e.message); throw e; } };
    close = async () => d.close();
  }
  await tx(SCHEMA.map(s => [s, []]));
  return { all, tx, close, one: async (s, a) => (await all(s, a))[0] || null };
}
