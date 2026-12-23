/* Sicherung aller Daten in eine Datei. Aufruf: node backup.mjs
   Braucht TURSO_URL und TURSO_TOKEN als Umgebungsvariablen. Die Datei enthält Kontodaten: gut verwahren, nie weitergeben. */
import { writeFileSync } from "node:fs"; import { openDb } from "./db.mjs";
const db = await openDb({ url: process.env.TURSO_URL, token: process.env.TURSO_TOKEN, file: process.env.DB_FILE || "./riffgarten.db" }), out = {};
for (const t of ["users", "mail", "listings", "trades", "reports", "log"]) out[t] = await db.all(`SELECT * FROM ${t}`, []);
const f = `sicherung-${new Date().toISOString().slice(0, 10)}.json`; writeFileSync(f, JSON.stringify(out), { mode: 0o600 }); console.log(`${out.users.length} Konten gesichert in ${f}`); await db.close();
