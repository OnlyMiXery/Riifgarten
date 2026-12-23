/* Sicherung aller Daten in eine Datei:      node backup.mjs
   Sicherung in eine LEERE Datenbank laden:  node backup.mjs zurueck sicherung-2026-12-23.json
   Braucht TURSO_URL und TURSO_TOKEN als Umgebungsvariablen. Die Datei enthält Kontodaten: gut verwahren, nie weitergeben. */
import { readFileSync, writeFileSync } from "node:fs"; import { openDb } from "./db.mjs";
const db = await openDb({ url: process.env.TURSO_URL, token: process.env.TURSO_TOKEN, file: process.env.DB_FILE || "./riffgarten.db" }), T = ["users", "mail", "listings", "trades", "reports", "log", "meta", "hearts"];
if (process.argv[2] === "zurueck") {
  if ((await db.one("SELECT COUNT(*) n FROM users WHERE id NOT LIKE 'b07b07b0%'", [])).n) { console.error("Abgebrochen: In dieser Datenbank gibt es schon Konten."); process.exit(1); }
  const d = JSON.parse(readFileSync(process.argv[3], "utf8")); await db.tx(T.map(t => [`DELETE FROM ${t}`, []]));
  for (const t of T) for (let i = 0; i < (d[t] || []).length; i += 10) await db.tx(d[t].slice(i, i + 10).map(r => { const k = Object.keys(r).filter(k => /^\w+$/.test(k)); return [`INSERT INTO ${t}(${k.join(",")}) VALUES(${k.map(() => "?").join(",")})`, k.map(x => r[x])]; }));
  console.log(`${d.users.length} Konten zurückgespielt`);
} else {
  const out = {}; for (const t of T) out[t] = await db.all(`SELECT * FROM ${t}`, []);
  const f = `sicherung-${new Date().toISOString().slice(0, 10)}.json`; writeFileSync(f, JSON.stringify(out), { mode: 0o600 }); console.log(`${out.users.length} Konten gesichert in ${f}`);
}
await db.close();
