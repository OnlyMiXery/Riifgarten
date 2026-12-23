# Riffgarten online stellen

Du brauchst drei kostenlose Konten: **GitHub** (Ablage für die Dateien), **Turso** (Datenbank) und **Render** (Server).
Plane etwa 30 bis 45 Minuten ein. Knöpfe auf den Webseiten können etwas anders heißen als hier.

**Wichtig:** Schick Passwörter und Schlüssel niemandem, auch nicht in einen Chat, und lade sie nie zu GitHub hoch.

## 1. Dateien vorbereiten
1. Entpacke die Zip-Datei.
2. Öffne `public/impressum.html` und `public/datenschutz.html` mit dem Editor und ersetze alles zwischen `<mark>` und `</mark>`.

## 2. GitHub
1. Auf github.com anmelden, oben rechts **+ > New repository**.
2. Name: `riffgarten`, **Private** wählen, **Create repository**.
3. Auf **uploading an existing file** klicken.
4. Den *Inhalt* des entpackten Ordners hineinziehen, auch den Ordner `public`. `server.mjs` und `render.yaml` müssen danach direkt auf der ersten Seite liegen.
5. **Commit changes**.

## 3. Turso (Datenbank)
1. Auf turso.tech ein Konto anlegen.
2. Eine neue Datenbank `riffgarten` erstellen, Standort in Europa.
3. Die Adresse kopieren. Sie beginnt mit `libsql://`.
4. Bei der Datenbank ein **Token** erstellen, mit Lese- und Schreibrecht und ohne Ablaufdatum. Es wird nur einmal gezeigt.

## 4. Render (Server)
1. Auf render.com anmelden, am einfachsten mit GitHub.
2. **New > Blueprint**, dein Repository `riffgarten` auswählen.
3. Render fragt nach vier Werten:

| Feld | Was hinein muss |
|---|---|
| `TURSO_URL` | die Adresse aus Schritt 3 |
| `TURSO_TOKEN` | das Token aus Schritt 3 |
| `ADMIN_USER` | dein Nutzername im Spiel |
| `INVITE_CODE` | ein Einladungs-Code für deine Freunde, z. B. drei zufällige Wörter |

4. **Apply** und warten, bis **Live** dasteht. Oben steht deine Adresse, z. B. `https://riffgarten-xxxx.onrender.com`.

## 5. Dein Admin-Konto
1. Bei Render im Dienst auf **Environment** gehen und den Wert von `ADMIN_CODE` ansehen.
2. Im Spiel **Neues Konto** wählen, als Namen genau dein `ADMIN_USER`, als Einladungs-Code den `ADMIN_CODE`.
3. Notfall-Code aufschreiben.
4. In den Einstellungen siehst du jetzt **Verwaltung**: Spieler sperren und Meldungen ansehen.

Deine Freunde bekommen nur die Adresse und den `INVITE_CODE`. Willst du das Spiel für alle öffnen, lösche `INVITE_CODE` bei Render.

## Gut zu wissen
- Kostenlose Render-Server schlafen nach 15 Minuten ohne Besucher ein. Der erste Aufruf danach dauert etwa eine Minute.
- Prüfe ab und zu bei Turso und Render, ob du unter den kostenlosen Grenzen bleibst.
- Turso wird gerade von Supabase übernommen. Laut Turso läuft alles weiter. Mach trotzdem regelmäßig eine Sicherung.
- **Sicherung:** `backup.mjs` schreibt alle Daten in eine Datei. Dafür muss Node.js auf deinem PC sein. Die Datei enthält Kontodaten, also gut verwahren.
- **Neue Spielversion:** nur die geänderten Dateien bei GitHub hochladen. Render startet dann von selbst neu.
- **Schutz deiner Konten:** Schalte bei GitHub, Turso und Render die Zwei-Faktor-Anmeldung ein. Wer dort hineinkommt, kommt an alles.

## Erst auf dem eigenen PC ausprobieren (freiwillig)
Node.js 22 oder neuer installieren, im Ordner `node server.mjs` eingeben und http://localhost:3000 öffnen.
`node test.mjs` prüft alle Schutzregeln.

## Wenn etwas nicht klappt
| Meldung | Lösung |
|---|---|
| `TURSO_URL und TURSO_TOKEN fehlen` | Werte bei Render unter **Environment** eintragen |
| `Datenbank antwortet mit 401` | Token ist falsch oder abgelaufen, neues erstellen |
| `Cannot find module server.mjs` | Dateien liegen bei GitHub in einem Unterordner |

Schick mir gern die Fehlermeldung, aber ohne Token.
