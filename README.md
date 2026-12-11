# DropChat Dashboard Dev

Basis ist das frühere Dashboard, angebunden an die neue App (Supabase-Projekt dropchat-dev, `egrepwynlnfkkrlnessa`).
`config.js` zeigt auf dieses Projekt, mit `apiVersion: 2`. Plan und Fortschritt: `/Users/hsg/Desktop/DropChat Prozesse/Version-6.md`.

Statische Seite ohne Server und ohne Service-Key. Anmeldung per E-Mail-Code (Supabase Auth).
Ob jemand etwas sieht, entscheidet allein die Datenbank: nur wer in `dashboard_admin` steht
(`dashboard_ich`, `_dashboard_pruefen`). `config.js` enthält nur öffentliche Werte
(Projekt-URL und Publishable-Key des jeweils konfigurierten Backends). **Nie** einen Service-Key eintragen.

## Datenbank (App-Repo `supabase/migrations`)

- `…29`–`…38`: Zugang, Nutzerliste, Support, Bestand, Registrierung, Nutzung, Retention, Onboarding, Bank-Ablauf.
- `…40_dashboard_notizen`: Notiz-Seiten (Overview, Rechtlich).
- `…41_dashboard_kosten`: finAPI-Preise und Nutzer je Monat.
- `…56_dashboard_dokumente`: privater Storage-Bucket `dashboard-dokumente` (Overview → Dokumente), nur Admins, bis 20 MB je Datei.

- `…44_wartungsmodus`: `app_config` (für alle lesbar, Realtime) und `dashboard_setze_wartungsmodus`. Die App zeigt bei aktivem Modus sofort die Wartungsseite (wie App Prod).
- `…64_senden_knopf`: `app_config.senden_ausgeloggt` / `senden_eingeloggt` und `dashboard_setze_senden` (Einstellungen → Senden-Knopf). Ist er für einen Zustand an, zeigt die App neben „Fordern“ auch „Senden“ (führt zu „Senden kommt bald“).

## Lokal starten

```bash
python3 -m http.server 8800 --bind 127.0.0.1 --directory "/Users/hsg/Desktop/DropChat Dashboard "
```

Dann <http://127.0.0.1:8800> öffnen.

## Einrichten (einmal, in dropchat-dev)

1. Supabase → Authentication → Email Templates → **Magic Link**: den Code einsetzen, z. B.
   `<p>Dein Anmeldecode: <strong>{{ .Token }}</strong></p>`
2. Supabase → Authentication → Users → **Invite user** mit deiner E-Mail.
3. Als Admin eintragen (Migration oder SQL):

   ```sql
   insert into public.dashboard_admin (auth_user_id, notiz)
   select id, 'Felix' from auth.users where email = 'deine@adresse.at'
   on conflict (auth_user_id) do nothing;
   ```

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html`, `app.js` | Login (E-Mail-Code), danach weiter zu `dashboard.html` |
| `dashboard.html`, `dashboard.js` | die Auswertungen |
| `sitzung.js` | prüft den Zugang, holt die Daten über Datenbankfunktionen (`dashboard_bestand`, `dashboard_kosten` …) |
| `finapiKosten.js` | Kostenrechnung; Preise aus `dashboard_finapi_preise` |
| `tracking-metriken.js` | Öffnungen und Verweildauer (Retention) |
| `funnel.js` | App-Dev-API 2: sechs beobachtete Registrierungsschritte, Versuchszähler, Messlücken und sichere Diagramm-/Tabellenansicht |
| `retention.js` | App-Dev-API 2: aggregierte Kalender-/Kohortenansicht, belegte Nenner, Messlücken/Abdeckung und App-Versionen |
| `wachstum.js` | App-Dev-API 2: belegte Registrierungen, serverseitige Chat-/Quellenfilter, unbekannte Altstände und stabile Tagesachse |
| `bestand.js` | App-Dev-API 2: aggregierte Ausgänge/Eingänge, Chatstruktur und aktiver Bankbestand ohne Rohdaten |
| `chathealth.js` | App-Dev-API 2: Chat Health → „Nachrichten gesendet / Nutzer“ je Tag seit Registrierung (`dashboard_chat_kohorte`, Migration 58) |
| `forderungen.js` | App-Dev-API 2: Chat Health → Forderung (Anzahl, pro Person, % durch Zahlung / manuell beglichen je Schuldner-Anteil; `dashboard_forderungen`, Migration 72) |
| `support.js` | App-Dev-API 2: paginierte Support-/Meldungslisten, unabhängige Fehlerzustände, offene Zähler und Bearbeitung |
| `notizen.js` | Notiz-Seiten (Overview, Strategie, Rechtlich), Text fett möglich (gespeichert als `**…**`, nie HTML); Datenbank: `dashboard_notiz*` aus `…40_dashboard_notizen.sql` und `…57_dashboard_notizen_strategie.sql`, `…71_dashboard_notizen_reihenfolge.sql` im App-Repo |
| `kalkulation.js` | Finanziell → Kalkulation: finAPI-Kostenrechner (aus dem Artefakt „finAPI Kostenrechner“); rechnet nur im Browser, Preise fest im Code, letzte Eingaben im Browser gemerkt |
| `haendler.js` | Händler → Alle Händler: alle Händler alphabetisch mit Icon (Google-Favicons, daher `img-src` in der CSP). Aufgeklappt oben Name, Kategorie und Domain/Icon bearbeitbar (KI-Fehler korrigieren; neue Kategorie stellt Ausgänge mit der alten Kategorie mit um), darunter kompakt die Kennzahlen (`dashboard_haendler`, `dashboard_haendler_aendern`, Migrationen 73 und 103) |
| `kategorie-pixel.js` | Pixel-Objekte je Kategorie wie in der App (übernommen aus App-Repo `src/ui/Pixel.tsx`); Händler ohne Logo zeigen dieses Objekt. `tests/kategorie-pixel.cjs` meldet, wenn die App andere Objekte hat |
| `kalender.js` | Kalender: Monatsraster (Handy: Liste), Events mit Titel, Datum, optional Uhrzeit/Notiz und Personen (nur Dashboard-Admins, „Alle auswählen“), Filter nach Person (`dashboard_kalender*`, Migrationen 101 und 102) |
| `dokumente.js` | Dokumente (Overview): hochladen, Text ansehen, herunterladen, löschen; Speicher über `window.dashboardDokumente` in `sitzung.js` |
| `config.js` | öffentliche Projekt-URL und Publishable-Key |

## Zugang entziehen

```sql
delete from public.dashboard_admin
 where auth_user_id = (select id from auth.users where email = 'name@adresse.at');
```

## Offen

- Veröffentlichen (GitHub Pages) ist nicht eingerichtet; die alte Action lag im Repo `drop-app`.
- Zusätzliche Messung (Bildschirm-Besuche, Bank-Ablauf im Detail) kommt in einer späteren Version.

## Verwaltungs-Integrationstests

Verwendet jsdom aus den bereits vorhandenen Entwicklungsabhängigkeiten der benachbarten App Dev (Ordner „DropChat App Dev ohne Map“). Im Dashboard-Ordner ausführen:

```bash
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/nutzerliste.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/support.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/bestand.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/chathealth.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/notizen.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/kalkulation.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/forderungen.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/haendler.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/kalender.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/kategorie-pixel.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/wachstum.cjs
node tests/sitzung.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/funnel.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/retention.cjs
NODE_PATH="../DropChat App Dev ohne Map/node_modules" node tests/dokumente.cjs
```

Die Tests verwenden das tatsächliche HTML, dashboard.js und support.js mit simulierten Datenantworten. Geprüft werden serverseitige Suche, Cursorseiten, verspätete Antworten, sichere Freitextanzeige, fehlende Abschlussdaten und die Unabhängigkeit von Fehlern beim Metrikladen. Es wird keine echte Supabase-Verbindung hergestellt.

Der Support-Test prüft zusätzlich unabhängige Fehlerzustände, vollständige offene Zähler trotz Cursorseiten, Gastanfragen, Bearbeitungsfehler und Schutz vor konkurrierenden Aktionen.

Der Bestandstest prüft zusätzlich Kennzahlen/Nenner, Kategorietexte, leere Kohorten, Fehler-/Cacheverhalten und das Ausbleiben alter Rohdatenabrufe in API 2. Der letzte bestätigte Stand bleibt auch bei einem Themewechsel nach Ladefehler erhalten.

Der Sitzungsbrückentest benötigt nur Node und prüft die echten RPC-Zuordnungen mit simuliertem Supabase-Client sowie das Ausbleiben von Datenabrufen ohne bestätigten Adminzugang. Die Wachstums-API und ihre API-2-Ansicht sind vorbereitet. Aktivierung zusammen mit dem neuen Backend nach Bereitstellung der kompatiblen Funktionen.

Der Wachstumstest prüft die echte Ansicht einschließlich dynamischer Chatfilter, Quellen, Antwortreihenfolge, unbekannter Altstände, stabiler Zeitachse und Datenerhalt bei Ladefehlern.

Die private Nutzungs-Datenschicht ist mit Migration 33 im App-Dev-Backend bereitgestellt. Der App-Client-Tracker ist inzwischen angeschlossen und mit 139 App-Tests geprüft. Migration 34 liefert geschützte Retention-Aggregate für Kalender/Kohorten mit belegten Nennern, Messabdeckung und tatsächlichen App-Versionen; POST /retention ist in der Verbindungsbrücke angeschlossen. Ohne instrumentierte Konten sind Mittelwerte null. Die sichtbare API-2-Retention-Ansicht ist mit beiden Modi, Filtern, Tabellen, Versionsübersicht und unabhängigen Fehlerzuständen angeschlossen. tests/retention.cjs prüft unter anderem null gegenüber echter Nullnutzung, Abdeckung, Filterrennen, unsichere Versionstexte, Cache und Sichtbarkeit; zusätzlich mit markierten synthetischen Testdaten im lokalen Browser geprüft. config.js bleibt bis zur Gesamtanbindung unverändert. Ein vorbereiteter Serverendpunkt bedeutet noch keine aufgezeichnete Nutzung oder Geräteabnahme.


Migration 35 bereitet den Registrierungs-Funnel mit privaten Versuchen/Schritten, sicherer Verknüpfung zur verifizierten Auth-Identität und serverseitig beobachtetem Bankabschluss vor. Die Erstanlage ist ausschließlich über service_role möglich und atomar begrenzt. Der begrenzte Edge-Proxy onboarding-messung ist in Dev bereitgestellt und verlangt eine serverseitig verifizierte (vor SMS ggf. anonyme) Sitzung. Täglich wechselnder HMAC der bestätigten Auth-ID als Begrenzungsquelle; keine IP-/Identitätsheader als Vertrauensgrundlage. App-Erfassung ist inzwischen in Telefon/Code/Passwort und konkreter Bankwahl angeschlossen; Migration 36 und funnel.js schließen jetzt die aggregierte API-2-Funnelansicht an; der Serverstand allein bedeutet noch keine aktive Funnel-Messung. Bestehende Logins/Resets und historische fehlende Schritte werden nicht nachträglich als neue Registrierung gezählt.


Der Funnel-Endpunkt ist mit 38 neuen Tests und dem vollständigen Edge-Testlauf (11 Dateien) geprüft. Live wurden nur ungültige/unauthentifizierte Anfragen und Preflight geprüft; keine Messversuche erzeugt. Die App-Anbindung nutzt einen eigenen anonymen Statistik-Client, damit optionale Messung und primärer Login getrennt bleiben. Stabiler Offlinepuffer, lokale Nummernbindung und gepinnte Haupttoken sind mit 26 neuen App-Tests geprüft; gesamte App-Serie 165 Tests/17 Suiten erfolgreich. Die sichtbare API-2-Funnel-Anbindung ist mit Grafik, Tabelle, Messlücken und unbekannten historischen Ständen umgesetzt. Geräte-/SMS-/Bankabnahme steht noch aus.


Die Funnel-Auswertung liefert nur Admin-Aggregate über GET /onboarding.json. Anteile beziehen sich auf alle erfassten Versuche; Beobachtungslücken werden nicht aufgefüllt und nicht als sichere Abbrüche interpretiert. Testkonten ausgeschlossen, Konten ohne Messversuch separat ausgewiesen. tests/funnel.cjs und die vollständigen sieben Dashboard-Tests bestanden; lokale Browserprüfung ausschließlich mit markierten synthetischen Daten. config.js bleibt bis zur Gesamtanbindung unverändert.


Migration 37 bereitet Bank Health mit privaten Flow-/Verbindungsereignissen und nullable Ursprungs-/Durchlaufverweisen vor. Neue tatsächliche Bankzustandsänderungen werden serverseitig beobachtet; alte Durchläufe nicht rekonstruiert. Nur ausgewählte nutzbare Konten bestätigen Bankerfolg, Freigabeablauf und echte Trennung sind getrennte Ereignisse. 71 SQL-Prüfungen zur Grundlage; Migration 38 ergänzt mit 20 weiteren Prüfungen das unveränderliche Erneuerungsziel. Vollständiger Stand: 1008 SQL-Tests. Die finapi-Serverbrücke ist in Dev bereitgestellt und mit 29 neuen Router-/Messhelfertests sowie der vollständigen Edge-Serie (12 Dateien) geprüft. Optionale eigene Flow-ID, private Formularwiederaufnahme, echte Kontowahl und atomarer frischer Bankstand sind angeschlossen; unbekannte alte Flows bleiben unbekannt. App-Flow-IDs und die Bank-Health-Aggregatansicht folgen noch; keine vorzeitige Aktivierung.
