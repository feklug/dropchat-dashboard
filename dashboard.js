// DropChat Dashboard (dashboard_live) – Auswertungen.
// Daten kommen über dashboardFetch (sitzung.js) aus den Datenbankfunktionen
// (dashboard/sql/dashboard_lesen.sql, dashboard_schreiben.sql).
// Diagrammflächen ohne Diagramm oder ohne einen Wert über 0 zeigen „Noch keine Daten“ statt einer
// leeren Fläche (CSS .chart-leer). Einmal pro Sekunde geprüft – so braucht keine Seite eigenen Code dafür.
if (window.Chart?.getChart) {
  const wert = (v) => (v && typeof v === 'object' ? v.y ?? v.x : v);
  setInterval(() => {
    for (const canvas of document.querySelectorAll('.chart-card canvas')) {
      const chart = Chart.getChart(canvas);
      const leer = !chart || !chart.data.datasets.some((d) => (d.data || []).some((v) => Number(wert(v)) > 0));
      canvas.parentElement.classList.toggle('chart-leer', leer);
    }
  }, 1000);
}
const statusEl = document.getElementById('status-retention');
const statusWachstumEl = document.getElementById('status-wachstum');
const THEME_STORAGE_KEY = 'dropchat-dashboard-theme';
let themeState = localStorage.getItem(THEME_STORAGE_KEY) || 'system';
if (!['system', 'light', 'dark'].includes(themeState)) themeState = 'system';
function effektivesTheme() {
  if (themeState !== 'system') return themeState;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function aktualisiereThemeAttribute() {
  if (themeState === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = themeState;
  document.documentElement.dataset.bsTheme = effektivesTheme();
  document.documentElement.style.colorScheme = effektivesTheme();
}
aktualisiereThemeAttribute();

function zeigeFehler(nachricht) {
  statusEl.textContent = nachricht;
  statusEl.classList.add('error');
}

function zeigeSupportFehler(nachricht) {
  if (window.DASHBOARD_KONFIG?.apiVersion === 2) return;
  for (const id of ['support-data-status', 'meldungen-data-status']) {
    const el = document.getElementById(id);
    if (!el) continue;
    el.textContent = nachricht;
    el.classList.add('error');
  }
}

// ---------------------------------------------------------------
// Sections laut Anfangszustand im HTML ein-/ausklappbar machen. Generisch,
// damit später weitere Sektionen ohne zusätzlichen JS-Code dazukommen.
// ---------------------------------------------------------------
// Unterseiten je Instrument (03 Internes / 04 Externes Marketing).
document.querySelectorAll('[data-unterseiten]').forEach((nav) => {
  const body = nav.closest('.section-body');
  nav.querySelectorAll('[data-unterseite-ziel]').forEach((knopf) => {
    knopf.addEventListener('click', () => {
      const ziel = knopf.dataset.unterseiteZiel;
      nav.querySelectorAll('[data-unterseite-ziel]').forEach((k) => {
        const aktiv = k === knopf;
        k.classList.toggle('active', aktiv);
        k.setAttribute('aria-pressed', String(aktiv));
      });
      body.querySelectorAll(':scope > [data-unterseite]').forEach((seite) => {
        seite.hidden = seite.dataset.unterseite !== ziel;
      });
      // Diagramme, die versteckt gezeichnet wurden, an die Breite anpassen.
      aktualisiereChartGroessen();
    });
  });
});

document.querySelectorAll('[data-toggle-section]').forEach((header) => {
  function umschalten() {
    const section = header.closest('.dashboard-section');
    const eingeklappt = section.classList.toggle('collapsed');
    header.setAttribute('aria-expanded', String(!eingeklappt));
    if (!eingeklappt) aktualisiereChartGroessen();
  }
  header.addEventListener('click', umschalten);
  header.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); umschalten(); }
  });
});

// Rohdaten über dashboardFetch (sitzung.js) aus dashboard_tabelle – nur
// für Admins (dashboard/sql/dashboard_lesen.sql).
async function ladeRohdaten() {
  const res = await dashboardFetch('/data.json');
  if (!res.ok) {
    throw new Error(`Daten nicht geladen: ${(await res.json().catch(() => ({}))).error || res.status}`);
  }
  return res.json();
}

function formatiereSupportZeit(iso) {
  if (!iso) return '–';
  return new Date(iso).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' });
}

// "Als bearbeitet markieren" (siehe dashboard/sql/create_dashboard_bearbeitet_table.sql
// und dashboard_markiere_bearbeitet). Optimistisches
// UI-Update: Button -> Badge sofort, Server-Bestätigung im Hintergrund;
// schlägt der Request fehl, Button kommt zurück + Fehlermeldung.
async function markiereAlsBearbeitet(quelle, eintragId, button) {
  button.disabled = true;
  button.innerHTML = '<span class="spinner-border spinner-border-sm me-1" aria-hidden="true"></span>Speichere…';
  try {
    const res = await dashboardFetch('/markiere-bearbeitet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quelle, eintragId }),
    });
    if (!res.ok) throw new Error(`${res.status}`);
    const zeile = await res.json();
    rohdaten.bearbeiteteMap.set(`${quelle}:${eintragId}`, zeile.bearbeitet_am);
    button.replaceWith(baueBearbeitetBadge(zeile.bearbeitet_am));
    zeigeSupportOffen();
  } catch (err) {
    console.error('Konnte nicht als bearbeitet markieren:', err);
    button.disabled = false;
    button.innerHTML = '<i class="ti ti-check me-1" aria-hidden="true"></i>Als bearbeitet markieren';
    zeigeSupportFehler('Markieren fehlgeschlagen.');
  }
}

function baueBearbeitetBadge(bearbeitetAm) {
  const badge = document.createElement('span');
  badge.className = 'badge bg-green-lt bearbeitet-badge';
  const icon = document.createElement('i');
  icon.className = 'ti ti-check';
  icon.setAttribute('aria-hidden', 'true');
  badge.appendChild(icon);
  badge.appendChild(document.createTextNode(`Bearbeitet am ${formatiereSupportZeit(bearbeitetAm)}`));
  return badge;
}

// textContent statt innerHTML: report.text/audit_log-Felder sind
// Freitext von Nutzer:innen (Support-Anfragen) – nie ungeprüft als HTML
// einsetzen (siehe interaction.md "Labels are untrusted data").
function baueSupportEintrag({ accountId, email, zeit, inhalt, quelle, eintragId }) {
  const div = document.createElement('div');
  div.className = 'card support-eintrag';

  const kopf = document.createElement('div');
  kopf.className = 'card-header support-eintrag-kopf';
  const links = document.createElement('span');
  links.className = 'text-muted';
  links.textContent = `account_id: ${accountId || 'unbekannt'} · ${email || 'keine E-Mail hinterlegt'}`;
  const rechts = document.createElement('span');
  rechts.className = 'badge bg-secondary-lt';
  rechts.textContent = formatiereSupportZeit(zeit);
  kopf.appendChild(links);
  kopf.appendChild(rechts);
  div.appendChild(kopf);

  const text = document.createElement('div');
  text.className = 'card-body support-eintrag-text';
  text.textContent = inhalt || '(kein Text)';
  div.appendChild(text);

  const bearbeitetAm = rohdaten.bearbeiteteMap.get(`${quelle}:${eintragId}`);
  if (bearbeitetAm) {
    div.classList.add('ist-bearbeitet');
    div.appendChild(baueBearbeitetBadge(bearbeitetAm));
  } else {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-outline-primary btn-sm bearbeitet-btn';
    button.innerHTML = '<i class="ti ti-check me-1" aria-hidden="true"></i>Als bearbeitet markieren';
    button.addEventListener('click', () => markiereAlsBearbeitet(quelle, eintragId, button));
    div.appendChild(button);
  }

  return div;
}

function fuelleSupportListe(containerId, eintraege, baueFn) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = '';
  if (eintraege.length === 0) {
    const leer = document.createElement('p');
    leer.className = 'support-leer';
    leer.textContent = 'Keine Einträge.';
    container.appendChild(leer);
    return;
  }
  for (const eintrag of eintraege) container.appendChild(baueFn(eintrag));
}

// Zähler neben "Support" in der Seitenleiste und neben jedem Bereich: alle
// angezeigten Einträge, die noch nicht als bearbeitet markiert sind.
let supportEintraege = {}; // Bereich -> Schlüssel wie in bearbeiteteMap

function setzeSupportZaehler(id, offen) {
  const el = document.getElementById(id);
  el.textContent = String(offen);
  el.title = `${offen} noch nicht bearbeitet`;
  el.hidden = offen === 0;
}

function zeigeSupportOffen() {
  let support = 0;
  let meldungen = 0;
  for (const [bereich, schluessel] of Object.entries(supportEintraege)) {
    const offen = schluessel.filter((s) => !rohdaten.bearbeiteteMap.has(s)).length;
    setzeSupportZaehler(`support-offen-${bereich}`, offen);
    if (bereich === 'meldungen') meldungen += offen;
    else support += offen;
  }
  setzeSupportZaehler('support-offen', support);
  setzeSupportZaehler('meldungen-offen', meldungen);
  setzeSupportZaehler('betrieb-offen', support + meldungen);
}

function aktualisiereSupportDaten() {
  if (window.DASHBOARD_KONFIG?.apiVersion === 2) return;
  const supportStatus = document.getElementById('support-data-status');
  if (!supportStatus) return;

  const { reports, auditLog, accounts } = rohdaten;

  const accountById = new Map(accounts.map((a) => [a.account_id, a]));
  const accountByPersonId = new Map(accounts.map((a) => [a.person_id, a]));

  const nachTyp = { problem: [], hilfe: [], feedback: [] };
  for (const r of reports) {
    if (nachTyp[r.typ]) nachTyp[r.typ].push(r);
  }
  for (const liste of Object.values(nachTyp)) {
    liste.sort((a, b) => (b.zeit || '').localeCompare(a.zeit || ''));
  }

  const meldungen = auditLog
    .filter((a) => a.aktion === 'meldung')
    .sort((a, b) => (b.zeit || '').localeCompare(a.zeit || ''));

  const baueReportEintrag = (r) => {
    const acc = accountById.get(r.account_id);
    return baueSupportEintrag({
      accountId: r.account_id, email: acc?.email, zeit: r.zeit, inhalt: r.text,
      quelle: 'report', eintragId: r.report_id,
    });
  };

  fuelleSupportListe('support-liste-problem', nachTyp.problem, baueReportEintrag);
  fuelleSupportListe('support-liste-hilfe', nachTyp.hilfe, baueReportEintrag);
  fuelleSupportListe('support-liste-feedback', nachTyp.feedback, baueReportEintrag);
  fuelleSupportListe('support-liste-meldungen', meldungen, (m) => {
    const acc = accountByPersonId.get(m.person_id);
    const inhalt = `Aktion: ${m.aktion} · Objekt: ${m.objekt_typ || '–'} (${m.objekt_id || '–'})`;
    return baueSupportEintrag({
      accountId: acc?.account_id, email: acc?.email, zeit: m.zeit, inhalt,
      quelle: 'audit_log', eintragId: m.audit_id,
    });
  });

  const reportSchluessel = (liste) => liste.map((r) => `report:${r.report_id}`);
  supportEintraege = {
    problem: reportSchluessel(nachTyp.problem),
    hilfe: reportSchluessel(nachTyp.hilfe),
    feedback: reportSchluessel(nachTyp.feedback),
    meldungen: meldungen.map((m) => `audit_log:${m.audit_id}`),
  };
  zeigeSupportOffen();

  const gesamt = nachTyp.problem.length + nachTyp.hilfe.length + nachTyp.feedback.length;
  supportStatus.classList.remove('error');
  supportStatus.textContent = `${reports.length} Reports (${nachTyp.problem.length} Problem, ${nachTyp.hilfe.length} Hilfe, ${nachTyp.feedback.length} Feedback) · ${gesamt} Einträge angezeigt`;
  const meldungenStatus = document.getElementById('meldungen-data-status');
  if (meldungenStatus) {
    meldungenStatus.classList.remove('error');
    meldungenStatus.textContent = `${meldungen.length} Meldungen`;
  }
}

// ---------------------------------------------------------------
// Blatt "Overview": Nutzeranzahl und durchsuchbare Nutzerliste. Eigener
// Endpunkt (dashboard_nutzerliste), damit Telefonnummern nicht in rohdaten
// landen. Namen sind Freitext – deshalb textContent.
// ---------------------------------------------------------------
// Overview lädt unabhängig von den Metriken. API 2 verwendet serverseitige Suche und Cursorseiten.
let nutzerListe = [];
let nutzerCursor = null;
let nutzerGesamt = 0;
let nutzerStand = 0;
let nutzerLaedt = false;
const nutzerApiNeu = window.DASHBOARD_KONFIG?.apiVersion === 2;

function nutzerPasstZuSuche(nutzer, suche) {
  const begriff = suche.trim().toLowerCase();
  if (!begriff) return true;
  if ([nutzer.anzeigename, nutzer.drop_tag, nutzer.username, nutzer.email].some((v) => (v || '').toLowerCase().includes(begriff))) return true;
  if (!/^[+\d\s()/-]+$/.test(begriff)) return false;
  const ziffern = begriff.replace(/\D/g, '').replace(/^0+/, '');
  return !!ziffern && (nutzer.telefon || '').includes(ziffern);
}

function zeichneNutzerListe() {
  const treffer = nutzerApiNeu ? nutzerListe : nutzerListe.filter((n) => nutzerPasstZuSuche(n, document.getElementById('nutzer-suche').value));
  document.getElementById('nutzer-liste').replaceChildren(...treffer.map((n) => {
    const zeile = document.createElement('tr');
    const tag = n.drop_tag || n.username;
    const telefon = n.telefon && `+${n.telefon.replace(/^\+/, '')}`;
    for (const wert of [n.anzeigename, tag && `€${tag}`, n.email, telefon,
      formatiereSupportZeit(n.account_erstellt_am), formatiereSupportZeit(n.registriert_am)]) {
      zeile.insertCell().textContent = wert || '–';
    }
    return zeile;
  }));
  document.getElementById('nutzer-leer').hidden = nutzerLaedt || treffer.length > 0;
  document.getElementById('nutzer-status').textContent = `${treffer.length} von ${nutzerGesamt} Nutzern${nutzerApiNeu ? ' geladen' : ''}`;
  const mehr = document.getElementById('nutzer-mehr');
  mehr.hidden = !nutzerCursor;
  mehr.disabled = nutzerLaedt;
}

async function ladeNutzerListe(anhaengen, stand) {
  const status = document.getElementById('nutzer-status');
  const suche = document.getElementById('nutzer-suche').value.trim();
  nutzerLaedt = true;
  document.getElementById('nutzer-mehr').disabled = true;
  status.classList.remove('error');
  status.textContent = 'Lade Nutzer…';
  try {
    const res = nutzerApiNeu
      ? await dashboardFetch('/nutzerliste', {
        method: 'POST', body: JSON.stringify({ p_limit: 100, p_suche: suche,
          p_vor: anhaengen ? nutzerCursor?.zeit : null, p_vor_id: anhaengen ? nutzerCursor?.id : null }),
      })
      : await dashboardFetch('/nutzerliste.json');
    const daten = await res.json();
    if (stand !== nutzerStand) return;
    if (!res.ok) throw new Error(daten.error || String(res.status));
    const seite = nutzerApiNeu ? daten.eintraege : daten;
    if (!Array.isArray(seite) || (nutzerApiNeu && !Number.isInteger(daten.gesamt))) throw new Error('Ungültige Nutzerliste.');
    nutzerListe = anhaengen ? [...new Map([...nutzerListe, ...seite].map((n) => [n.account_id, n])).values()] : seite;
    nutzerCursor = nutzerApiNeu ? daten.naechster_cursor : null;
    nutzerGesamt = nutzerApiNeu ? daten.gesamt : seite.length;
    if (!suche) document.getElementById('stat-nutzer-anzahl').textContent = String(nutzerGesamt);
    nutzerLaedt = false;
    zeichneNutzerListe();
  } catch (err) {
    if (stand !== nutzerStand) return;
    console.error('Nutzerliste nicht geladen:', err);
    status.textContent = `Nutzerliste nicht geladen: ${err.message}`;
    status.classList.add('error');
    nutzerLaedt = false;
    document.getElementById('nutzer-mehr').disabled = false;
  }
}

function initialisiereNutzerListe() {
  let timer;
  document.getElementById('nutzer-suche').addEventListener('input', () => {
    if (!nutzerApiNeu) return zeichneNutzerListe();
    clearTimeout(timer);
    const stand = ++nutzerStand;
    nutzerCursor = null;
    nutzerListe = [];
    nutzerLaedt = true;
    zeichneNutzerListe();
    document.getElementById('nutzer-status').textContent = 'Suche…';
    timer = setTimeout(() => void ladeNutzerListe(false, stand), 250);
  });
  document.getElementById('nutzer-mehr').addEventListener('click', () => {
    if (!nutzerLaedt && nutzerCursor) void ladeNutzerListe(true, nutzerStand);
  });
  return ladeNutzerListe(false, ++nutzerStand);
}

function tagKey(isoZeit) {
  return isoZeit.slice(0, 10);
}

function tageZwischen(tagKeyA, tagKeyB) {
  const a = new Date(tagKeyA + 'T00:00:00Z').getTime();
  const b = new Date(tagKeyB + 'T00:00:00Z').getTime();
  return Math.round((b - a) / 86400000);
}

// ---------------------------------------------------------------
// Slider-Komponenten (Dual-Range für Zahlenbereiche, Tri-State für
// Bank Connection). Reines Vanilla-JS, keine Library nötig.
// ---------------------------------------------------------------
function erstelleDualSlider(container, { max, onChange }) {
  const min = 0;
  container.innerHTML = `
    <div class="slider-track"></div>
    <div class="slider-fill"></div>
    <input type="range" class="range-min" aria-label="Minimale Chatanzahl" min="${min}" max="${max}" value="${min}" />
    <input type="range" class="range-max" aria-label="Maximale Chatanzahl" min="${min}" max="${max}" value="${max}" />
  `;
  const fill = container.querySelector('.slider-fill');
  const inputMin = container.querySelector('.range-min');
  const inputMax = container.querySelector('.range-max');

  function aktualisiereOptik() {
    const lo = Number(inputMin.value);
    const hi = Number(inputMax.value);
    const spanne = max - min || 1;
    fill.style.left = `${((lo - min) / spanne) * 100}%`;
    fill.style.right = `${100 - ((hi - min) / spanne) * 100}%`;
  }

  function handleChange() {
    let lo = Number(inputMin.value);
    let hi = Number(inputMax.value);
    if (lo > hi) { [lo, hi] = [hi, lo]; inputMin.value = lo; inputMax.value = hi; }
    aktualisiereOptik();
    onChange(lo, hi);
  }

  inputMin.addEventListener('input', handleChange);
  inputMax.addEventListener('input', handleChange);
  aktualisiereOptik();
  onChange(min, max);
  // Neue Datenbereiche anzeigen, ohne dadurch einen weiteren Filterabruf auszulösen.
  return { setzeGrenzen(maxNeu, lo, hi) {
    max = maxNeu;
    inputMin.max = inputMax.max = String(max);
    inputMin.value = String(lo); inputMax.value = String(hi);
    aktualisiereOptik();
  } };
}

function erstelleTriStateSlider(container, tickContainer, { onChange }) {
  container.innerHTML = `
    <div class="slider-track"></div>
    <input type="range" min="0" max="2" step="1" value="0" />
  `;
  const werte = ['alle', 'an', 'aus'];
  const input = container.querySelector('input');
  const ticks = [...tickContainer.querySelectorAll('span')];

  function aktualisiere() {
    const idx = Number(input.value);
    ticks.forEach((t, i) => t.classList.toggle('active', i === idx));
    onChange(werte[idx]);
  }

  input.addEventListener('input', aktualisiere);
  aktualisiere();
}

// ---------------------------------------------------------------
// Daten laden & aufbereiten
// ---------------------------------------------------------------
let rohdaten = null;
let filterState = { modus: 'kalender', chatsMin: 0, chatsMax: Infinity, quelle: 'alle' };
let chartOeffnungen = null;
let chartMinuten = null;
let trackingRegistrierungen = null;
let trackingLaedt = false;
let trackingStand = null;

async function aktualisiereTracking() {
  if (!rohdaten || trackingLaedt || document.hidden) return;
  trackingLaedt = true;
  const status = document.getElementById('tracking-aktualisierung');
  try {
    const res = await dashboardFetch('/tracking.json', { cache: 'no-store', signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const daten = await res.json();
    rohdaten.screenBesuche = daten.screen_besuch;
    trackingRegistrierungen = daten.account;
    trackingStand = new Date(daten.geladen_am).toLocaleString('de-AT', { timeZone: 'Europe/Vienna' });
    status.textContent = `Stand: ${trackingStand} · Europe/Vienna`;
    zeichneCharts();
  } catch (error) {
    console.error('Tracking-Aktualisierung fehlgeschlagen:', error);
    status.textContent = `Aktualisierung fehlgeschlagen · ${trackingStand ? `letzter Stand: ${trackingStand}` : 'Datenstand nicht bestätigt'}`;
  } finally {
    trackingLaedt = false;
  }
}

async function ladeDaten() {
  const alles = await ladeRohdaten();
  const screenBesuche = alles.screen_besuch;
  const friendships = alles.friendship;
  const accounts = alles.account;
  const bankConnections = alles.bank_connection;
  const chatMembers = alles.chat_member;
  const universities = alles.university;
  const chats = alles.chat;
  const onboardingEvents = alles.onboarding_event;
  const notificationSettings = alles.notification_settings;
  const messages = alles.message;
  const expenses = alles.expense;
  const reports = alles.report || [];
  const auditLog = alles.audit_log || [];
  const bearbeiteteMap = new Map(
    (alles.dashboard_bearbeitet || []).map((b) => [`${b.quelle}:${b.eintrag_id}`, b.bearbeitet_am]),
  );
  const einladungen = alles.einladung_gesendet || [];
  const bankFlowEvents = alles.bank_flow_event || [];
  // Abschnitt 06: nur die Felder, die gezählt werden – so liegen keine Texte
  // im Speicher der Seite.
  const drops = (alles.drops || []).map((d) => ({
    accountId: d.account_id,
    status: d.status,
    sichtbar: d.sichtbarkeit === 'freunde',
    categoryId: d.category_id || null,
    hatHaendler: !!d.merchant_id,
  }));
  const eingaenge = alles.eingang || [];
  // 03 Schattengruppen: dieselben chat_member-Zeilen mit den neuen
  // Spalten. Sind es weniger als oben, fehlt das SQL (der Server lädt
  // den Eintrag dann leer, statt abzubrechen).
  const schattenSqlFehlt = (alles.schatten_mitglied || []).length < chatMembers.length;
  const schattenMitglieder = schattenSqlFehlt ? [] : alles.schatten_mitglied;
  const einladungenMitEmpfaenger = (alles.einladung_empfaenger || []).filter((e) => e.empfaenger_person_id);
  const personStatus = new Map((alles.person_status || []).map((p) => [p.person_id, p.status]));
  const kategorieNamen = new Map((alles.category || []).map((c) => [c.category_id, c.name]));

  // Tag 0 (Kohorten-Start) je Person: Registrierungsdatum
  // (account.created_at) – so hat jede registrierte Person sofort eine
  // echte Kohorten-Position, auch die, für die noch keine
  // screen_besuch-Zeile existiert (Chart bleibt für sie leer, bis
  // Tracking-Daten reinkommen, statt sie auszuschließen).
  const tag0ProPerson = new Map();
  for (const a of accounts) {
    if (!a.created_at) continue;
    tag0ProPerson.set(a.person_id, tagKey(a.created_at));
  }

  const accountZuPerson = new Map(accounts.map((a) => [a.account_id, a.person_id]));
  const bankConnectionAn = new Map();
  for (const bc of bankConnections) {
    const personId = accountZuPerson.get(bc.account_id);
    if (!personId) continue;
    if (bc.status === 'aktiv') bankConnectionAn.set(personId, true);
  }

  const chatAnzahl = new Map();
  for (const cm of chatMembers) {
    if (cm.status !== 'aktiv') continue;
    chatAnzahl.set(cm.person_id, (chatAnzahl.get(cm.person_id) || 0) + 1);
  }

  const maxChatAnzahl = Math.max(1, ...chatAnzahl.values(), 0);

  // Universität je Person fürs Wachstum – die
  // Spalte account.university_id existiert bereits im Schema, ist aber
  // bei den meisten Accounts noch nicht befüllt).
  const uniNameById = new Map(universities.map((u) => [u.university_id, u.name]));
  const universitaetProPerson = new Map();
  for (const a of accounts) {
    if (!a.university_id) continue;
    const name = uniNameById.get(a.university_id);
    if (name) universitaetProPerson.set(a.person_id, name);
  }
  const universitaeten = [...new Set(uniNameById.values())].sort((a, b) => a.localeCompare(b, 'de'));

  // Globaler Tag 0 fürs Wachstum: Registrierungstag der allerersten
  // Person überhaupt, UNABHÄNGIG von aktuellen Filtern (sonst würde
  // die X-Achse bei jeder Filteränderung verrutschen).
  let tag0Global = null;
  for (const a of accounts) {
    if (!a.created_at) continue;
    const tag = tagKey(a.created_at);
    if (!tag0Global || tag < tag0Global) tag0Global = tag;
  }

  const notificationSettingsProPerson = new Map(notificationSettings.map((n) => [n.person_id, n]));

  // Chat Health: chat.typ je Chat + wer überhaupt einen Account hat
  // (für Schattenchat-Erkennung unten – ein Schattenchat ist ein
  // Einzelchat, bei dem die GEGENSEITE keinen Account hat).
  const chatTypById = new Map(chats.map((c) => [c.chat_id, c.typ]));
  const personIdsMitAccount = new Set(accounts.map((a) => a.person_id));

  // Nachrichten zu EINER normalisierten Liste zusammenführen. "Bestätigte
  // Überweisungen" kommen ebenfalls aus message: In saldo_event hat die
  // Rücknahme einer Bestätigung denselben Typ (Gegen-Event) und wäre dort
  // nicht von einer Bestätigung zu unterscheiden.
  const chatHealthEvents = [];
  for (const m of messages) {
    if (!m.sent_at) continue;
    if (m.typ === 'text' || m.typ === 'forderung' || m.typ === 'zahlung') {
      if (!m.sender_person_id) continue;
      chatHealthEvents.push({ personId: m.sender_person_id, tag: tagKey(m.sent_at), kategorie: m.typ });
    } else if (m.typ === 'system' && m.system_typ === 'erinnerung' && m.ausgeloest_von_person_id) {
      chatHealthEvents.push({ personId: m.ausgeloest_von_person_id, tag: tagKey(m.sent_at), kategorie: 'erinnerung' });
    } else if (m.typ === 'system' && m.system_typ === 'saldo_korrektur' && m.ausgeloest_von_person_id) {
      chatHealthEvents.push({ personId: m.ausgeloest_von_person_id, tag: tagKey(m.sent_at), kategorie: 'manuelle_korrektur' });
    } else if (m.typ === 'system' && m.system_typ === 'saldo_korrektur_ueberweisung_bestaetigt' && m.ausgeloest_von_person_id) {
      chatHealthEvents.push({ personId: m.ausgeloest_von_person_id, tag: tagKey(m.sent_at), kategorie: 'ueberweisung_bestaetigt' });
    }
  }

  // Quelle je registrierter Person – die stärkste zählt, in dieser Reihenfolge:
  //   bonus           als Mitglied (nicht Ersteller) in einer Bonusgruppe
  //   schattengruppe  vor der Registrierung in einer Gruppe (keine Bonusgruppe)
  //   schattenchat    vor der Registrierung in einem Einzelchat
  //   sonstiges       nichts davon (App Store, Mundpropaganda, Link)
  // "Vor der Registrierung": ohne Konto hinzugefügt (chat_member.
  // ohne_app_hinzugefuegt) oder hinzugefügt, bevor das Konto entstand.
  const bonusChats = new Set((alles.bonus_mitglied || []).map((b) => b.chat_id));
  const bonusGeworben = new Set((alles.bonus_mitglied || []).filter((b) => b.rolle === 'mitglied').map((b) => b.person_id));
  const registriertAm = new Map(accounts.map((a) => [a.person_id, a.created_at]));
  const vorRegistrierung = { gruppe: new Set(), einzel: new Set() };
  for (const m of schattenMitglieder) {
    const konto = registriertAm.get(m.person_id);
    const ohneKonto = m.ohne_app_hinzugefuegt || (m.hinzugefuegt_am && konto && m.hinzugefuegt_am < konto);
    if (!ohneKonto) continue;
    const typ = chatTypById.get(m.chat_id);
    if (typ === 'gruppe' && !bonusChats.has(m.chat_id)) vorRegistrierung.gruppe.add(m.person_id);
    if (typ === 'einzel') vorRegistrierung.einzel.add(m.person_id);
  }
  const quelleProPerson = new Map(accounts.map((a) => [a.person_id,
    bonusGeworben.has(a.person_id) ? 'bonus'
      : vorRegistrierung.gruppe.has(a.person_id) ? 'schattengruppe'
      : vorRegistrierung.einzel.has(a.person_id) ? 'schattenchat'
      : 'sonstiges']));

  rohdaten = {
    quelleProPerson,
    kontakteBeiRegistrierung: alles.kontakte_bei_registrierung || [],
    screenBesuche, accounts, chats, chatMembers, onboardingEvents, notificationSettingsProPerson,
    chatTypById, personIdsMitAccount, friendships, chatHealthEvents, expenses,
    tag0ProPerson, bankConnectionAn, chatAnzahl,
    maxChatAnzahl, universitaetProPerson, universitaeten, tag0Global,
    reports, auditLog, bearbeiteteMap, einladungen,
    bankFlowEvents, bankConnections,
    drops, eingaenge, kategorieNamen,
    schattenSqlFehlt, schattenMitglieder, einladungenMitEmpfaenger, personStatus,
  };

  aktualisiereSupportDaten();
  initialisiereWartungsmodusSchalter((alles.app_config && alles.app_config[0]) || { wartungsmodus: false });
  initialisiereSendenSchalter((alles.app_config && alles.app_config[0]) || {});
}

function berechneKohorte() {
  const { screenBesuche, chatAnzahl, accounts, quelleProPerson } = rohdaten;
  const { chatsMin, chatsMax, quelle } = filterState;
  const registrierungen = (trackingRegistrierungen || accounts).filter((a) => {
    if (!a.created_at) return false;
    if (quelle !== 'alle' && (quelleProPerson.get(a.person_id) || 'sonstiges') !== quelle) return false;
    const chats = chatAnzahl.get(a.person_id) || 0;
    return chats >= chatsMin && chats <= chatsMax;
  });
  // Retention gilt immer für die ganze App und alle berücksichtigten registrierten Nutzer.
  return TrackingMetriken.berechne({ besuche: screenBesuche, registrierungen, screen: 'app', nenner: 'alle', modus: filterState.modus });
}

// ---------------------------------------------------------------
// Rendering: zwei separate Ein-Achsen-Charts (bewusst KEIN
// Dual-Axis-Kombichart – zwei Skalen auf einer Achse würden eine
// Korrelation vortäuschen, die nur an der willkürlichen
// Achsenskalierung liegt).
// ---------------------------------------------------------------
function css(varName) {
  return getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
}

function baueTable(container, tage, werte, einheit, nachkommastellen = 2) {
  if (tage.length === 0) { container.innerHTML = '<p style="color:var(--text-muted);font-size:12.5px;">Keine Daten.</p>'; return; }
  const zeilen = tage.map((t, i) => `<tr><td>Tag ${t}</td><td>${werte[i].toFixed(nachkommastellen)} ${einheit}</td></tr>`).join('');
  container.innerHTML = `<table><thead><tr><th>Tag</th><th>Wert</th></tr></thead><tbody>${zeilen}</tbody></table>`;
}

function gemeinsameOptionen(achsentitelY, achsentitelX = 'Tag seit Registrierung') {
  return {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: css('--surface-1'),
        titleColor: css('--text-muted'),
        bodyColor: css('--text-primary'),
        bodyFont: { weight: 'bold' },
        borderColor: css('--border'),
        borderWidth: 1,
        padding: 10,
        displayColors: false,
        callbacks: { title: (items) => `Tag ${items[0].label}` },
      },
    },
    scales: {
      x: {
        title: { display: true, text: achsentitelX, color: css('--text-muted'), font: { size: 11 } },
        grid: { display: false },
        ticks: { color: css('--text-muted'), font: { size: 11 } },
        border: { color: css('--baseline') },
      },
      y: {
        beginAtZero: true,
        title: { display: true, text: achsentitelY, color: css('--text-muted'), font: { size: 11 } },
        grid: { color: css('--gridline') },
        ticks: { color: css('--text-muted'), font: { size: 11 } },
        border: { display: false },
      },
    },
  };
}

function zeichneCharts() {
  if (!rohdaten) return;
  const { tage, oeffnungenProNutzer, minutenProNutzer, nutzerAnzahl } = berechneKohorte();
  const kalender = filterState.modus === 'kalender';
  const heute = TrackingMetriken.tagWien(new Date());
  const gestern = new Date(Date.parse(heute) - 86400000).toISOString().slice(0, 10);
  const labels = tage.map((tag) => !kalender ? `Tag ${tag}` : tag === heute ? 'Heute'
    : tag === gestern ? 'Gestern' : new Date(`${tag}T12:00:00Z`).toLocaleDateString('de-AT', { timeZone: 'Europe/Vienna' }));
  function optionen(titel) {
    const options = gemeinsameOptionen(titel, kalender ? 'Kalendertag (Europe/Vienna)' : 'Tag seit Registrierung');
    options.plugins.tooltip.callbacks.title = (items) => labels[items[0].dataIndex];
    return options;
  }

  if (tage.length === 0) {
    zeigeFehler('Keine registrierten Nutzer für diese Filterkombination.');
    if (chartOeffnungen) { chartOeffnungen.destroy(); chartOeffnungen = null; }
    if (chartMinuten) { chartMinuten.destroy(); chartMinuten = null; }
    document.getElementById('table-oeffnungen').innerHTML = '';
    document.getElementById('table-minuten').innerHTML = '';
    return;
  }
  statusEl.classList.remove('error');
  statusEl.textContent = `${kalender ? 'Kalendertage' : 'Kohortentage ab Tag 0'} · Durchschnitt über alle berücksichtigten registrierten Nutzer · ${labels.at(-1)}: ${nutzerAnzahl.at(-1)} Nutzer`;

  const oeffnungenConfig = {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        data: oeffnungenProNutzer,
        backgroundColor: css('--series-1'),
        borderRadius: 4,
        barPercentage: 0.55,
      }],
    },
    options: optionen('Öffnungen / Nutzer'),
  };

  const minutenConfig = {
    type: 'line',
    data: {
      labels,
      datasets: [{
        data: minutenProNutzer,
        borderColor: css('--series-2'),
        backgroundColor: css('--series-2'),
        borderWidth: 2,
        pointRadius: 4,
        pointHoverRadius: 6,
        tension: 0.25,
      }],
    },
    options: optionen('Minuten / Nutzer'),
  };

  if (chartOeffnungen) { chartOeffnungen.data = oeffnungenConfig.data; chartOeffnungen.options = oeffnungenConfig.options; chartOeffnungen.update(); }
  else { chartOeffnungen = new Chart(document.getElementById('chart-oeffnungen'), oeffnungenConfig); }

  if (chartMinuten) { chartMinuten.data = minutenConfig.data; chartMinuten.options = minutenConfig.options; chartMinuten.update(); }
  else { chartMinuten = new Chart(document.getElementById('chart-minuten'), minutenConfig); }

  for (const [id, werte, einheit] of [['table-oeffnungen', oeffnungenProNutzer, ''], ['table-minuten', minutenProNutzer, 'Min']]) {
    document.getElementById(id).innerHTML = `<table><thead><tr><th>Tag</th><th>Wert</th><th>Nutzer</th></tr></thead><tbody>${labels.map((label, i) => `<tr><td>${label}</td><td>${werte[i].toFixed(2)} ${einheit}</td><td>${nutzerAnzahl[i]}</td></tr>`).join('')}</tbody></table>`;
  }
}

// ---------------------------------------------------------------
// Wachstum: neue Nutzer pro Tag seit der allerersten Registrierung.
// Tag 1 = Registrierungstag der allerersten Person (nicht Tag 0 wie
// bei Retention) – andere Zählweise, weil hier kein Pro-Kohorten-Alter
// gemeint ist, sondern schlicht der Kalendertag seit Projektstart.
// ---------------------------------------------------------------
let wachstumFilterState = { chatsMin: 0, chatsMax: Infinity, quelle: 'alle' };
let chartWachstum = null;

function berechneWachstum() {
  const { accounts, chatAnzahl, tag0Global } = rohdaten;
  const { chatsMin, chatsMax, quelle: quelleFilter } = wachstumFilterState;
  const { quelleProPerson } = rohdaten;

  if (!tag0Global) return { tage: [], neueNutzer: [] };

  const heute = tagKey(new Date().toISOString());
  const maxOffset = tageZwischen(tag0Global, heute);
  const zaehlerProTag = new Array(maxOffset + 1).fill(0);

  for (const a of accounts) {
    if (!a.created_at) continue;
    const personId = a.person_id;

    const anzahlChats = chatAnzahl.get(personId) || 0;
    if (anzahlChats < chatsMin || anzahlChats > chatsMax) continue;

    if (quelleFilter !== 'alle' && (quelleProPerson.get(personId) || 'sonstiges') !== quelleFilter) continue;

    const offset = tageZwischen(tag0Global, tagKey(a.created_at));
    if (offset < 0 || offset > maxOffset) continue;
    zaehlerProTag[offset]++;
  }

  const tage = [];
  const neueNutzer = [];
  for (let d = 0; d <= maxOffset; d++) {
    tage.push(d + 1); // Tag 1 = Tag der allerersten Registrierung
    neueNutzer.push(zaehlerProTag[d]);
  }
  return { tage, neueNutzer };
}

function zeichneWachstumChart() {
  const { tage, neueNutzer } = berechneWachstum();

  if (tage.length === 0) {
    statusWachstumEl.textContent = 'Keine Daten für diese Filterkombination.';
    statusWachstumEl.classList.add('error');
    if (chartWachstum) { chartWachstum.destroy(); chartWachstum = null; }
    document.getElementById('table-wachstum').innerHTML = '';
    return;
  }
  statusWachstumEl.classList.remove('error');
  const gesamt = neueNutzer.reduce((a, b) => a + b, 0);
  statusWachstumEl.textContent = `${tage.length} Tage seit erster Registrierung · ${gesamt} Nutzer im gewählten Filter`;

  const config = {
    type: 'bar',
    data: {
      labels: tage,
      datasets: [{
        data: neueNutzer,
        backgroundColor: css('--series-3'),
        borderRadius: 4,
        barPercentage: 0.6,
      }],
    },
    options: gemeinsameOptionen('Neue Nutzer', 'Tag seit erster Registrierung'),
  };

  if (chartWachstum) { chartWachstum.data = config.data; chartWachstum.update(); }
  else { chartWachstum = new Chart(document.getElementById('chart-wachstum'), config); }

  baueTable(document.getElementById('table-wachstum'), tage, neueNutzer, 'Nutzer', 0);
}

// ---------------------------------------------------------------
// 03 Internes Marketing → Chats / Gruppen: gestartete Einzelchats bzw.
// Gruppen pro Nutzer pro Tag seit Registrierung – Kohorten-Logik wie
// Retention, aber ab Tag 0 = Registrierungstag (Nenner = wie viele
// Personen an diesem Tag schon "alt genug" waren), gezählt werden chat.created_at
// mit ersteller_person_id. Filter schränken nur ein, WELCHE Chats zählen,
// nie den Nenner.
//
// Schatten = beim Start hatte mindestens ein Mitglied kein Konto (ohne
// Konto hinzugefügt, oder Konto erst nach dem Chat angelegt).
// Organic Count = Schatten, in dem heute alle Mitglieder ein Konto haben.
// ---------------------------------------------------------------
let organischFilterState = { quelle: 'alle', schatten: 'alle' };
let gruppenFilterState = { schatten: 'alle' };
let chartOrganisch = null;
let chartGruppen = null;

function schattenInfo() {
  const { chats, chatMembers, schattenMitglieder, accounts } = rohdaten;
  const regAm = new Map(accounts.map((a) => [a.person_id, a.created_at]));
  const ohneApp = new Set(schattenMitglieder.filter((m) => m.ohne_app_hinzugefuegt).map((m) => `${m.chat_id}|${m.person_id}`));
  const mitglieder = new Map();
  for (const m of chatMembers) {
    if (!mitglieder.has(m.chat_id)) mitglieder.set(m.chat_id, []);
    mitglieder.get(m.chat_id).push(m);
  }
  const schatten = new Set();
  const normalGeworden = new Set();
  for (const c of chats) {
    const liste = mitglieder.get(c.chat_id) || [];
    const warSchatten = liste.some((m) => {
      const konto = regAm.get(m.person_id);
      return ohneApp.has(`${c.chat_id}|${m.person_id}`) || !konto || (c.created_at && konto > c.created_at);
    });
    if (!warSchatten) continue;
    schatten.add(c.chat_id);
    const aktuelle = liste.filter((m) => m.status !== 'geloescht');
    if (aktuelle.length > 1 && aktuelle.every((m) => regAm.has(m.person_id))) normalGeworden.add(c.chat_id);
  }
  return { schatten, normalGeworden };
}

function berechneGestartete(typ, { quelle = 'alle', nurSchatten = false }, info) {
  const { chats, tag0ProPerson } = rohdaten;
  const heute = tagKey(new Date().toISOString());

  const maxOffsetProPerson = new Map();
  let groessterOffset = 0;
  for (const [personId, tag0] of tag0ProPerson) {
    const offset = tageZwischen(tag0, heute);
    maxOffsetProPerson.set(personId, offset);
    if (offset > groessterOffset) groessterOffset = offset;
  }
  const nutzerInKohorte = new Array(groessterOffset + 1).fill(0);
  for (const offset of maxOffsetProPerson.values()) {
    for (let d = 0; d <= offset; d++) nutzerInKohorte[d]++;
  }

  const summe = new Array(groessterOffset + 1).fill(0);
  for (const c of chats) {
    if (c.typ !== typ || !c.ersteller_person_id || !c.created_at) continue;
    // Vom System angelegt (Verrechnung in Gruppen, Bonusgruppen) – nicht gestartet.
    if (c.auto_verrechnung) continue;
    if (quelle !== 'alle' && c.created_from !== quelle) continue;
    if (nurSchatten && !info.schatten.has(c.chat_id)) continue;
    if (!maxOffsetProPerson.has(c.ersteller_person_id)) continue;
    const offset = tageZwischen(tag0ProPerson.get(c.ersteller_person_id), tagKey(c.created_at));
    if (offset < 0 || offset > groessterOffset) continue;
    summe[offset]++;
  }

  // Ab Tag 0 (Registrierungstag): Im Onboarding starten viele ihre ersten
  // Chats direkt am ersten Tag.
  const tage = [];
  const proNutzer = [];
  for (let d = 0; d <= groessterOffset; d++) {
    const nenner = nutzerInKohorte[d] || 0;
    tage.push(d);
    proNutzer.push(nenner ? summe[d] / nenner : 0);
  }
  return { tage, proNutzer };
}

function zeichneGestartete({ typ, filter, statusId, canvasId, tabellenId, achse, einheit, altesChart, organischId, organischText }) {
  const statusEl = document.getElementById(statusId);
  const info = schattenInfo();
  const { tage, proNutzer } = berechneGestartete(typ, { quelle: filter.quelle, nurSchatten: filter.schatten === 'schatten' }, info);

  const schattenDieses = rohdaten.chats.filter((c) => c.typ === typ && !c.auto_verrechnung && info.schatten.has(c.chat_id));
  const normal = schattenDieses.filter((c) => info.normalGeworden.has(c.chat_id)).length;
  document.getElementById(organischId).textContent = normal;
  document.getElementById(`${organischId}-label`).textContent =
    `${organischText} (${normal} von ${schattenDieses.length}${schattenDieses.length ? ` · ${prozent(normal, schattenDieses.length)}%` : ''})`;

  if (tage.length === 0) {
    statusEl.textContent = 'Keine Daten für diese Filterkombination.';
    statusEl.classList.add('error');
    if (altesChart) altesChart.destroy();
    document.getElementById(tabellenId).innerHTML = '';
    return null;
  }
  statusEl.classList.remove('error');
  statusEl.textContent = `${tage.length} Kohorten-Tage`;
  const config = {
    type: 'bar',
    data: { labels: tage, datasets: [{ data: proNutzer, backgroundColor: css('--series-4'), borderRadius: 4, barPercentage: 0.55 }] },
    options: gemeinsameOptionen(achse),
  };
  let chart = altesChart;
  if (chart) { chart.data = config.data; chart.update(); }
  else { chart = new Chart(document.getElementById(canvasId), config); }
  baueTable(document.getElementById(tabellenId), tage, proNutzer, einheit);
  return chart;
}

function zeichneOrganischChart() {
  chartOrganisch = zeichneGestartete({
    typ: 'einzel', filter: organischFilterState, statusId: 'status-organisch', canvasId: 'chart-organisch',
    tabellenId: 'table-organisch', achse: 'Gestartete Chats / Nutzer', einheit: 'Chats', altesChart: chartOrganisch,
    organischId: 'stat-chats-organisch', organischText: 'Organic Count: Schattenchats, die zu normalen Chats wurden',
  });
}

function zeichneGruppenChart() {
  chartGruppen = zeichneGestartete({
    typ: 'gruppe', filter: gruppenFilterState, statusId: 'status-gruppen', canvasId: 'chart-gruppen',
    tabellenId: 'table-gruppen', achse: 'Gestartete Gruppen / Nutzer', einheit: 'Gruppen', altesChart: chartGruppen,
    organischId: 'stat-gruppen-organisch', organischText: 'Organic Count: Schattengruppen, die zu normalen Gruppen wurden',
  });
}

// Einladungen versendet / Nutzer – exakt dieselbe Kohorten-Logik wie
// Retention/berechneOrganischesWachstum (Tag 0 = Registrierungstag,
// Nenner = wie viele Personen an dem Tag schon alt genug waren), nur
// gezählt werden einladung_gesendet-Zeilen statt screen_besuch/chat.
// Bewusst OHNE Filter (kein Quelle-Filter wie beim Chat-Chart oben –
// "Quelle" bezieht sich auf chat.created_from, das passt inhaltlich
// nicht zu Einladungen, deshalb eigene Untersektion statt Wiederver-
// wendung des bestehenden Filters).
let chartEinladungen = null;

function berechneEinladungenKohorte() {
  const { einladungen, tag0ProPerson } = rohdaten;
  const heute = tagKey(new Date().toISOString());

  const maxOffsetProPerson = new Map();
  let groessterOffset = 0;
  for (const [personId, tag0] of tag0ProPerson) {
    const offset = tageZwischen(tag0, heute);
    maxOffsetProPerson.set(personId, offset);
    if (offset > groessterOffset) groessterOffset = offset;
  }
  const nutzerInKohorte = new Array(groessterOffset + 1).fill(0);
  for (const offset of maxOffsetProPerson.values()) {
    for (let d = 0; d <= offset; d++) nutzerInKohorte[d]++;
  }

  const summeProTag = new Array(groessterOffset + 1).fill(0);
  for (const e of einladungen) {
    if (!e.absender_person_id || !e.gesendet_am) continue;
    if (!maxOffsetProPerson.has(e.absender_person_id)) continue;
    const tag0 = tag0ProPerson.get(e.absender_person_id);
    const offset = tageZwischen(tag0, tagKey(e.gesendet_am));
    if (offset < 0 || offset > groessterOffset) continue;
    summeProTag[offset]++;
  }

  const tage = [];
  const proNutzer = [];
  for (let d = 0; d <= groessterOffset; d++) {
    const nenner = nutzerInKohorte[d] || 0;
    tage.push(d);
    proNutzer.push(nenner ? summeProTag[d] / nenner : 0);
  }
  return { tage, proNutzer };
}

function zeichneEinladungenChart() {
  const { tage, proNutzer } = berechneEinladungenKohorte();
  const tabelle = document.getElementById('table-einladungen');

  if (tage.length === 0) {
    if (chartEinladungen) { chartEinladungen.destroy(); chartEinladungen = null; }
    if (tabelle) tabelle.innerHTML = '';
    return;
  }

  const config = {
    type: 'bar',
    data: {
      labels: tage,
      datasets: [{
        data: proNutzer,
        backgroundColor: css('--series-4'),
        borderRadius: 4,
        barPercentage: 0.55,
      }],
    },
    options: gemeinsameOptionen('Einladungen / Nutzer'),
  };

  if (chartEinladungen) { chartEinladungen.data = config.data; chartEinladungen.update(); }
  else { chartEinladungen = new Chart(document.getElementById('chart-einladungen'), config); }

  baueTable(tabelle, tage, proNutzer, 'Einladungen');
}

// Kennzahlen für OS-Berechtigungen – statisch, kein Filter (siehe
// account.*_zugriff: 'all' | 'limited' | 'none').
function zeigeOsFreigabenAnteil() {
  const { accounts } = rohdaten;
  const gesamt = accounts.length;
  const setzeWert = (id, spalte) => {
    const freigegeben = accounts.filter((a) => a[spalte] && a[spalte] !== 'none').length;
    const anteil = gesamt ? Math.round((freigegeben / gesamt) * 100) : 0;
    const el = document.getElementById(id);
    el.textContent = `${anteil}%`;
    el.title = `${freigegeben} von ${gesamt} Nutzer:innen`;
  };
  setzeWert('stat-kontakte-freigegeben', 'kontakte_zugriff');
  setzeWert('stat-mitteilungen-freigegeben', 'mitteilungen_zugriff');
}

// ---------------------------------------------------------------
// Onboarding-Funnel „Registrierung“. Gezählt wird pro Schritt
// die Anzahl EINDEUTIGER onboarding_id (nicht Zeilen – ein Schritt
// kann theoretisch mehrfach geloggt sein, siehe lib/onboardingTracking.ts,
// zählt aber nur einmal pro Person/Gerät). onboarding_id existiert
// schon VOR dem Login (anonyme Geräte-ID, siehe dort) – deshalb bildet
// dieser Funnel Abbrüche ab, die screen_besuch (erst ab echtem Login)
// gar nicht sehen könnte.
// ---------------------------------------------------------------
// Ereignisse müssen im jeweiligen Schritt unter derselben Onboarding-ID protokolliert werden.
// Der alte Abschluss „registrieren_teil_1_beendet“ liegt vor der Bankverbindung und zählt hier nicht als Abschluss.
const ONBOARDING_FUNNEL_SCHRITTE = [
  { key: 'telefonnummer_eingegeben', label: 'Telefonnummer eingegeben' },
  { key: 'telefonnummer_verifiziert', label: 'Telefonnummer verifiziert' },
  { key: 'passwort_gesetzt', label: 'Passwort gesetzt' },
  { key: 'bank_gewaehlt', label: 'Bank ausgewählt' },
  { key: 'bank_verbunden', label: 'Bank verbunden' },
  { key: 'registrierung_beendet', label: 'Registrierung beendet' },
];
let chartOnboarding = null;

function berechneOnboardingFunnel() {
  const { onboardingEvents } = rohdaten;
  const mengeProSchritt = new Map();
  for (const e of onboardingEvents) {
    if (!mengeProSchritt.has(e.event_name)) mengeProSchritt.set(e.event_name, new Set());
    mengeProSchritt.get(e.event_name).add(e.onboarding_id);
  }
  const ersterWert = mengeProSchritt.get(ONBOARDING_FUNNEL_SCHRITTE[0].key)?.size || 0;
  return ONBOARDING_FUNNEL_SCHRITTE.map((schritt) => {
    const anzahl = mengeProSchritt.get(schritt.key)?.size || 0;
    return { label: schritt.label, anzahl, anteil: ersterWert ? anzahl / ersterWert : 0 };
  });
}

function zeichneOnboardingFunnel() {
  const statusOnboardingEl = document.getElementById('status-onboarding');
  const funnel = berechneOnboardingFunnel();
  const gesamtEingestiegen = funnel[0].anzahl;

  if (gesamtEingestiegen === 0) {
    statusOnboardingEl.textContent = 'Noch keine Onboarding-Events erfasst.';
    statusOnboardingEl.classList.add('error');
    if (chartOnboarding) { chartOnboarding.destroy(); chartOnboarding = null; }
    document.getElementById('table-onboarding').innerHTML = '';
    return;
  }
  statusOnboardingEl.classList.remove('error');
  const beendet = funnel[funnel.length - 1];
  statusOnboardingEl.textContent = `${gesamtEingestiegen} gestartet · ${beendet.anzahl} abgeschlossen (${Math.round(beendet.anteil * 100)}%)`;

  // Direkte Beschriftung je Balken (Anzahl + Anteil vom ersten Schritt)
  // statt eines Werts auf jedem Punkt eines Liniencharts – hier sinnvoll,
  // weil es bei einem Funnel genau DIE Kernaussage ist, nicht Chart-Deko.
  const direktLabelPlugin = {
    id: 'direktLabel',
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      const meta = chart.getDatasetMeta(0);
      const labels = chart.data.datasets[0].direktLabels || [];
      ctx.save();
      ctx.fillStyle = css('--text-primary');
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      meta.data.forEach((bar, i) => {
        ctx.fillText(labels[i] ?? '', bar.x + 8, bar.y);
      });
      ctx.restore();
    },
  };

  const config = {
    type: 'bar',
    data: {
      labels: funnel.map((f) => f.label),
      datasets: [{
        data: funnel.map((f) => f.anzahl),
        direktLabels: funnel.map((f) => `${f.anzahl} (${Math.round(f.anteil * 100)}%)`),
        backgroundColor: css('--series-6'),
        borderRadius: 4,
        barPercentage: 0.6,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 70 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: css('--surface-1'),
          titleColor: css('--text-muted'),
          bodyColor: css('--text-primary'),
          bodyFont: { weight: 'bold' },
          borderColor: css('--border'),
          borderWidth: 1,
          padding: 10,
          displayColors: false,
          callbacks: {
            label: (item) => `${item.raw} Personen (${Math.round(funnel[item.dataIndex].anteil * 100)}% vom Start)`,
          },
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          title: { display: true, text: 'Personen (eindeutige Geräte-IDs)', color: css('--text-muted'), font: { size: 11 } },
          grid: { color: css('--gridline') },
          ticks: { color: css('--text-muted'), font: { size: 11 } },
          border: { display: false },
        },
        y: {
          grid: { display: false },
          ticks: { color: css('--text-primary'), font: { size: 12 } },
          border: { color: css('--baseline') },
        },
      },
    },
    plugins: [direktLabelPlugin],
  };

  if (chartOnboarding) { chartOnboarding.destroy(); chartOnboarding = null; }
  chartOnboarding = new Chart(document.getElementById('chart-onboarding'), config);

  const tabelle = document.getElementById('table-onboarding');
  const zeilen = funnel
    .map((f) => `<tr><td>${f.label}</td><td>${f.anzahl}</td><td>${Math.round(f.anteil * 100)}%</td></tr>`)
    .join('');
  tabelle.innerHTML = `<table><thead><tr><th>Schritt</th><th>Anzahl</th><th>Anteil vom Start</th></tr></thead><tbody>${zeilen}</tbody></table>`;
}

// ---------------------------------------------------------------
// Benachrichtigungen (Untersektion von Onboarding). Die Berechtigung im
// Betriebssystem steht in zeigeOsFreigabenAnteil, hier der Push-Schalter in
// der App (notification_settings.push_aktiv). Fehlt für eine Person die Zeile
// (z. B. noch nie geöffnet), gilt der Spalten-Default aus dem Schema –
// das entspricht dem, was die App selbst als effektive Einstellung
// anzeigen würde.
// ---------------------------------------------------------------
function zeigeBenachrichtigungenAktiviertAnteil() {
  const { accounts, notificationSettingsProPerson } = rohdaten;
  const gesamt = accounts.length;
  const aktiviert = accounts.filter((a) => notificationSettingsProPerson.get(a.person_id)?.push_aktiv ?? true).length;
  const anteil = gesamt ? Math.round((aktiviert / gesamt) * 100) : 0;
  const el = document.getElementById('stat-push-aktiviert');
  el.textContent = `${anteil}%`;
  el.title = `${aktiviert} von ${gesamt} Nutzer:innen`;
}

// ---------------------------------------------------------------
// Chat Health: 7 Kennzahlen (Durchschnitt "pro Nutzer" über ALLE
// registrierten Accounts, wie überall sonst im Dashboard – jemand ohne
// z. B. Gruppenchat zählt mit 0, nicht "fehlt"), + Kohorten-Chart wie
// Retention (Tag 0 = Registrierungstag).
// ---------------------------------------------------------------
function berechneChatHealthKennzahlen() {
  const { accounts, chatMembers, chatTypById, personIdsMitAccount, friendships, expenses } = rohdaten;
  const gesamt = accounts.length;
  if (gesamt === 0) return null;

  // Für die Strukturkennzahlen zählen alle Mitgliedschaften, auch noch nicht
  // angenommene Einladungen. Archivierte Chats werden zusätzlich separat gezählt.
  const alleMitgliederProEinzelChat = new Map();
  for (const cm of chatMembers) {
    if (chatTypById.get(cm.chat_id) !== 'einzel') continue;
    if (!alleMitgliederProEinzelChat.has(cm.chat_id)) alleMitgliederProEinzelChat.set(cm.chat_id, []);
    alleMitgliederProEinzelChat.get(cm.chat_id).push(cm.person_id);
  }

  const einzelProPerson = new Map();
  const gruppenProPerson = new Map();
  const mitgliederProGruppenChat = new Map();
  const archiviertProPerson = new Map();

  for (const cm of chatMembers) {
    if (cm.status === 'archiviert') archiviertProPerson.set(cm.person_id, (archiviertProPerson.get(cm.person_id) || 0) + 1);
    const typ = chatTypById.get(cm.chat_id);
    if (typ === 'einzel') {
      einzelProPerson.set(cm.person_id, (einzelProPerson.get(cm.person_id) || 0) + 1);
    } else if (typ === 'gruppe') {
      gruppenProPerson.set(cm.person_id, (gruppenProPerson.get(cm.person_id) || 0) + 1);
      mitgliederProGruppenChat.set(cm.chat_id, (mitgliederProGruppenChat.get(cm.chat_id) || 0) + 1);
    }
  }

  // Schattenchat: Einzelchat, bei dem die GEGENSEITE keinen Account hat
  // (direkt geprüft, nicht über person.status – das ist die genaue vom
  // Nutzer gegebene Definition).
  const schattenchatsProPerson = new Map();
  for (const cm of chatMembers) {
    if (chatTypById.get(cm.chat_id) !== 'einzel') continue;
    const mitglieder = alleMitgliederProEinzelChat.get(cm.chat_id) || [];
    const andere = mitglieder.find((p) => p !== cm.person_id);
    if (andere && !personIdsMitAccount.has(andere)) {
      schattenchatsProPerson.set(cm.person_id, (schattenchatsProPerson.get(cm.person_id) || 0) + 1);
    }
  }

  const blockiertProPerson = new Map();
  for (const f of friendships) {
    if (f.status === 'blockiert') blockiertProPerson.set(f.besitzer_person_id, (blockiertProPerson.get(f.besitzer_person_id) || 0) + 1);
  }

  const avgProNutzer = (map) => accounts.reduce((s, a) => s + (map.get(a.person_id) || 0), 0) / gesamt;

  const gruppenAnzahl = mitgliederProGruppenChat.size;
  const mitgliederProGruppeAvg = gruppenAnzahl
    ? [...mitgliederProGruppenChat.values()].reduce((a, b) => a + b, 0) / gruppenAnzahl
    : 0;

  const forderungGesamt = expenses.length;
  const forderungMitDrop = expenses.filter((e) => e.drop_id).length;
  const forderungMitDropAnteil = forderungGesamt ? forderungMitDrop / forderungGesamt : 0;

  return {
    einzelProNutzer: avgProNutzer(einzelProPerson),
    gruppenProNutzer: avgProNutzer(gruppenProPerson),
    mitgliederProGruppe: mitgliederProGruppeAvg,
    schattenchatsProNutzer: avgProNutzer(schattenchatsProPerson),
    archivierteChatsProNutzer: avgProNutzer(archiviertProPerson),
    blockiertProNutzer: avgProNutzer(blockiertProPerson),
    forderungMitDropAnteil,
    forderungMitDrop,
    forderungGesamt,
  };
}

function zeigeChatHealthKennzahlen() {
  const k = berechneChatHealthKennzahlen();
  const statusChatHealthEl = document.getElementById('status-chathealth');
  if (!k) {
    statusChatHealthEl.textContent = 'Keine Nutzer vorhanden.';
    statusChatHealthEl.classList.add('error');
    return;
  }
  statusChatHealthEl.classList.remove('error');
  statusChatHealthEl.textContent = 'Daten geladen.';

  document.getElementById('stat-einzelchats-pro-nutzer').textContent = k.einzelProNutzer.toFixed(1);
  document.getElementById('stat-gruppen-pro-nutzer').textContent = k.gruppenProNutzer.toFixed(1);
  document.getElementById('stat-mitglieder-pro-gruppe').textContent = k.mitgliederProGruppe.toFixed(1);
  document.getElementById('stat-schattenchats-pro-nutzer').textContent = k.schattenchatsProNutzer.toFixed(1);
  document.getElementById('stat-archivierte-chats-pro-nutzer').textContent = k.archivierteChatsProNutzer.toFixed(1);
  document.getElementById('stat-blockierte-pro-nutzer').textContent = k.blockiertProNutzer.toFixed(1);

  const forderungEl = document.getElementById('stat-forderung-mit-drop');
  forderungEl.textContent = `${Math.round(k.forderungMitDropAnteil * 100)}%`;
  forderungEl.title = `${k.forderungMitDrop} von ${k.forderungGesamt} Forderungen`;
}

const CHATHEALTH_KATEGORIEN = {
  alles: 'Nachrichten', text: 'Text', forderung: 'Forderungen', zahlung: 'Zahlungen',
};
let chatHealthFilterState = { kategorie: 'alles' };
let chartChatHealth = null;

function berechneChatHealthKohorte() {
  const { chatHealthEvents, tag0ProPerson } = rohdaten;
  const { kategorie } = chatHealthFilterState;
  const heute = tagKey(new Date().toISOString());

  const maxOffsetProPerson = new Map();
  let groessterOffset = 0;
  for (const [personId, tag0] of tag0ProPerson) {
    const offset = tageZwischen(tag0, heute);
    maxOffsetProPerson.set(personId, offset);
    if (offset > groessterOffset) groessterOffset = offset;
  }
  const nutzerInKohorte = new Array(groessterOffset + 1).fill(0);
  for (const offset of maxOffsetProPerson.values()) {
    for (let d = 0; d <= offset; d++) nutzerInKohorte[d]++;
  }

  const summeProTag = new Array(groessterOffset + 1).fill(0);
  for (const e of chatHealthEvents) {
    if (kategorie !== 'alles' && e.kategorie !== kategorie) continue;
    if (!maxOffsetProPerson.has(e.personId)) continue;
    const tag0 = tag0ProPerson.get(e.personId);
    const offset = tageZwischen(tag0, e.tag);
    if (offset < 0 || offset > groessterOffset) continue;
    summeProTag[offset]++;
  }

  const tage = [];
  const proNutzer = [];
  for (let d = 0; d <= groessterOffset; d++) {
    const nenner = nutzerInKohorte[d] || 0;
    tage.push(d);
    proNutzer.push(nenner ? summeProTag[d] / nenner : 0);
  }
  return { tage, proNutzer };
}

function zeichneChatHealthChart() {
  const { tage, proNutzer } = berechneChatHealthKohorte();
  const kategorieLabel = CHATHEALTH_KATEGORIEN[chatHealthFilterState.kategorie];

  if (tage.length === 0) {
    if (chartChatHealth) { chartChatHealth.destroy(); chartChatHealth = null; }
    document.getElementById('table-chathealth').innerHTML = '';
    return;
  }

  const config = {
    type: 'bar',
    data: {
      labels: tage,
      datasets: [{
        data: proNutzer,
        backgroundColor: css('--series-9'),
        borderRadius: 4,
        barPercentage: 0.55,
      }],
    },
    options: gemeinsameOptionen(`${kategorieLabel} / Nutzer`),
  };

  if (chartChatHealth) { chartChatHealth.data = config.data; chartChatHealth.options = config.options; chartChatHealth.update(); }
  else { chartChatHealth = new Chart(document.getElementById('chart-chathealth'), config); }

  baueTable(document.getElementById('table-chathealth'), tage, proNutzer, kategorieLabel);
}

// ---------------------------------------------------------------
// Blatt "finAPI" → Bank Health. Quelle: bank_flow_event
// (dashboard/sql/bank_flow_event.sql + ..._erweitern.sql).
//
// WARUM PRO DURCHLAUF UND NICHT PRO PERSON: Wer abbricht, versucht es
// später wieder. Zählte man pro Person, verschwände genau der erste,
// gescheiterte Anlauf hinter dem späteren Erfolg – und "bis wohin
// gekommen" beantwortete die Frage nicht mehr.
//
// Einen Durchlauf gibt es in der Tabelle nicht als Spalte; er wird aus
// dem Ereignisstrom je Person abgegrenzt: Jedes 'gestartet' öffnet einen
// neuen Durchlauf, alles danach gehört dazu, bis das nächste 'gestartet'
// kommt. Ereignisse ohne vorangehendes 'gestartet' (App-Neustart mitten
// im Ablauf, Zeile aus einer älteren Fassung) bilden einen eigenen
// Durchlauf, damit sie nicht stillschweigend verloren gehen.
//
// bank_getrennt gehört zu KEINEM Durchlauf: Getrennt wird in den
// Konto-Einstellungen, oft Wochen später. Es wird allein über seinen
// flow dem Ablauf zugeordnet, der die Verbindung hergestellt hat.
// ---------------------------------------------------------------

// Die Stufen in der Reihenfolge, in der der Nutzer sie erlebt. Der Index
// ist die Rangfolge für "am weitesten gekommen".
// Reihenfolge der Screens im Ablauf (screens/BankVerbindenScreen.tsx).
// 'fehler' ist kein Schritt nach vorne und steht deshalb nicht hier,
// sondern in der Kachel "Durchläufe mit Verbindungsfehler".
const BANK_STUFEN_GEMEINSAM = [
  { key: 'gestartet', label: 'Ablauf geöffnet' },
  { key: 'vorspann', label: '„Das brauchst du“ gesehen' },
  { key: 'bank_auswahl', label: 'Bankauswahl geöffnet' },
  { key: 'bank_gewaehlt', label: 'Bank gewählt' },
  { key: 'bank_formular', label: 'Formular der Bank geöffnet' },
  { key: 'konto_wahl', label: 'Kontowahl gesehen' },
  { key: 'bank_verbunden', label: 'Bank verbunden' },
  { key: 'erfolg', label: 'Erfolgsbildschirm gesehen' },
];
const BANK_STUFEN = {
  registrieren_teil_2: [
    ...BANK_STUFEN_GEMEINSAM,
    // Nur mit Feed (FEED_AKTIV) – ohne Ereignisse blendet berechneBankHealth sie aus.
    { key: 'drop_schritt_1', label: 'Ausgang 1: Was ist ein Ausgang?' },
    { key: 'drop_schritt_2', label: 'Ausgang 2: Was kann als Ausgang geteilt werden?' },
    { key: 'drop_schritt_3', label: 'Ausgang 3: Wer darf ihn sehen?' },
    { key: 'beendet', label: 'Ablauf abgeschlossen' },
  ],
  reauthentifizieren: [...BANK_STUFEN_GEMEINSAM, { key: 'beendet', label: 'Ablauf abgeschlossen' }],
};

let chartBankTageTeil2 = null;
let chartBankTageReauth = null;

/** Ereignisse je Person zeitlich sortiert in Durchläufe schneiden. */
function bankDurchlaeufe(events) {
  const proPerson = new Map();
  for (const e of events) {
    if (e.event_name === 'bank_getrennt') continue; // gehört zu keinem Durchlauf
    if (!proPerson.has(e.person_id)) proPerson.set(e.person_id, []);
    proPerson.get(e.person_id).push(e);
  }

  const durchlaeufe = [];
  for (const [personId, liste] of proPerson) {
    liste.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
    let aktuell = null;
    for (const e of liste) {
      if (e.event_name === 'gestartet' || aktuell === null) {
        aktuell = {
          personId,
          flow: e.flow,
          ausloeser: e.ausloeser || null,
          beginn: e.created_at,
          stufen: new Set(),
        };
        durchlaeufe.push(aktuell);
      }
      // Der flow eines Durchlaufs steht mit 'gestartet' fest; spätere
      // Zeilen tragen denselben Wert, ein Abgleich ist nicht nötig.
      aktuell.stufen.add(e.event_name);
    }
  }
  return durchlaeufe;
}

function berechneBankHealth() {
  const { bankFlowEvents } = rohdaten;
  const durchlaeufe = bankDurchlaeufe(bankFlowEvents);

  // Drop-Schritte gibt es nur mit Feed: ohne ein einziges solches
  // Ereignis stünden sie immer auf 0 und verwirrten nur.
  const vorkommend = new Set(bankFlowEvents.map((e) => e.event_name));
  const proFlow = {};
  for (const flow of ['registrieren_teil_2', 'reauthentifizieren']) {
    const stufen = BANK_STUFEN[flow].filter((st) => !st.key.startsWith('drop_schritt') || vorkommend.has(st.key));
    const eigene = durchlaeufe.filter((d) => d.flow === flow);

    // "Bis wohin gekommen": je Durchlauf die weiteste erreichte Stufe.
    //
    // gezaehlt ist der Nenner für die Anteile und bewusst NICHT
    // eigene.length: Ein Durchlauf, dessen einziges Ereignis nicht in der
    // Stufenliste steht (etwa nur 'bank_abgebrochen', weil das
    // 'gestartet' davor nicht durchkam), hat keine weiteste Stufe. Mit
    // eigene.length als Nenner summierten die Anteile dann nicht auf
    // 100 %, und niemand fände den Grund.
    const weiteste = new Array(stufen.length).fill(0);
    let gezaehlt = 0;
    for (const d of eigene) {
      let index = -1;
      stufen.forEach((stufe, i) => {
        if (d.stufen.has(stufe.key)) index = Math.max(index, i);
      });
      if (index < 0) continue;
      weiteste[index]++;
      gezaehlt += 1;
    }

    // Tagesreihen: verbunden aus den Durchläufen, getrennt direkt aus den
    // Ereignissen (siehe Kommentar oben).
    const verbundenProTag = new Map();
    for (const e of bankFlowEvents) {
      if (e.flow !== flow) continue;
      if (e.event_name !== 'bank_verbunden') continue;
      const tag = tagKey(e.created_at);
      verbundenProTag.set(tag, (verbundenProTag.get(tag) || 0) + 1);
    }
    const getrenntProTag = new Map();
    for (const e of bankFlowEvents) {
      if (e.flow !== flow) continue;
      if (e.event_name !== 'bank_getrennt') continue;
      const tag = tagKey(e.created_at);
      getrenntProTag.set(tag, (getrenntProTag.get(tag) || 0) + 1);
    }

    const tage = Array.from(new Set([...verbundenProTag.keys(), ...getrenntProTag.keys()])).sort();
    proFlow[flow] = {
      durchlaeufe: gezaehlt,
      // Nur fürs Statusband: wie viele Durchläufe es überhaupt gab.
      durchlaeufeRoh: eigene.length,
      stufen,
      weiteste,
      tage,
      verbunden: tage.map((t) => verbundenProTag.get(t) || 0),
      getrennt: tage.map((t) => getrenntProTag.get(t) || 0),
      verbundenGesamt: Array.from(verbundenProTag.values()).reduce((a, b) => a + b, 0),
      getrenntGesamt: Array.from(getrenntProTag.values()).reduce((a, b) => a + b, 0),
    };
  }

  // Getrennt, ohne dass der Ursprungs-Ablauf feststellbar war (Verbindung
  // älter als dieses Tracking oder auf einem anderen Gerät entstanden).
  const getrenntUnbekannt = bankFlowEvents.filter(
    (e) => e.event_name === 'bank_getrennt' && e.flow === 'unbekannt',
  ).length;

  // Verbindungsfehler: Durchläufe mit mind. einem Fehlerbild, plus welche.
  const mitFehler = durchlaeufe.filter((d) => d.stufen.has('fehler')).length;
  const fehlerArten = new Map();
  for (const e of bankFlowEvents) {
    if (e.event_name !== 'fehler') continue;
    const art = e.detail || 'unbekannt';
    fehlerArten.set(art, (fehlerArten.get(art) || 0) + 1);
  }

  return { proFlow, getrenntUnbekannt, durchlaeufeGesamt: durchlaeufe.length, mitFehler, fehlerArten };
}

/** Zwei Balkenreihen pro Tag: verbunden und getrennt. */
function zeichneBankTage(canvasId, tabellenId, daten, altesChart) {
  const tabelle = document.getElementById(tabellenId);
  if (daten.tage.length === 0) {
    if (altesChart) altesChart.destroy();
    if (tabelle) tabelle.innerHTML = '<p style="color:var(--text-muted);font-size:12.5px;">Keine Daten.</p>';
    return null;
  }

  const optionen = gemeinsameOptionen('Bankverbindungen', 'Tag');
  // Zwei Reihen -> Legende an, und der Titel im Tooltip ist ein Datum,
  // nicht "Tag N" wie bei den Kohorten-Charts.
  optionen.plugins.legend = { display: true, labels: { color: css('--text-muted'), font: { size: 11 } } };
  optionen.plugins.tooltip.callbacks = { title: (items) => items[0].label };

  const config = {
    type: 'bar',
    data: {
      labels: daten.tage,
      datasets: [
        { label: 'Neu verbunden', data: daten.verbunden, backgroundColor: css('--series-7'), borderRadius: 4, barPercentage: 0.7 },
        { label: 'Getrennt', data: daten.getrennt, backgroundColor: css('--series-12'), borderRadius: 4, barPercentage: 0.7 },
      ],
    },
    options: optionen,
  };

  if (altesChart) altesChart.destroy();
  const neu = new Chart(document.getElementById(canvasId), config);

  if (tabelle) {
    const zeilen = daten.tage
      .map((t, i) => `<tr><td>${t}</td><td>${daten.verbunden[i]}</td><td>${daten.getrennt[i]}</td></tr>`)
      .join('');
    tabelle.innerHTML = `<table><thead><tr><th>Tag</th><th>Neu verbunden</th><th>Getrennt</th></tr></thead><tbody>${zeilen}</tbody></table>`;
  }
  return neu;
}

function zeichneBankHealth() {
  const { proFlow, getrenntUnbekannt, durchlaeufeGesamt, mitFehler, fehlerArten } = berechneBankHealth();
  const teil2 = proFlow.registrieren_teil_2;
  const reauth = proFlow.reauthentifizieren;
  const statusEl = document.getElementById('status-bankhealth');

  // Kennzahlen
  const { bankConnections } = rohdaten;
  const aktiv = bankConnections.filter((bc) => bc.status === 'aktiv').length;
  const setze = (id, wert, titel) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = wert;
    if (titel) el.title = titel;
  };
  setze('stat-bank-aktiv', String(aktiv));
  // Abschlussquote der Registrierung: Durchläufe, die eine Bank erreicht haben,
  // geteilt durch alle gezählten Durchläufe. "Erreicht" heisst: weiteste
  // Stufe ist bank_verbunden ODER eine der Stufen danach.
  const indexVerbunden = teil2.stufen.findIndex((st) => st.key === 'bank_verbunden');
  const mitBank = teil2.weiteste.reduce(
    (summe, anzahl, i) => (i >= indexVerbunden ? summe + anzahl : summe),
    0,
  );
  setze(
    'stat-bank-fehler',
    durchlaeufeGesamt ? `${Math.round((mitFehler / durchlaeufeGesamt) * 100)}%` : '–',
    fehlerArten.size
      ? [...fehlerArten].sort((a, b) => b[1] - a[1]).map(([art, n]) => `${n}× ${art}`).join('\n')
      : 'Noch keine Fehler erfasst',
  );
  setze(
    'stat-bank-abschluss-teil2',
    teil2.durchlaeufe ? `${Math.round((mitBank / teil2.durchlaeufe) * 100)}%` : '–',
    `${mitBank} von ${teil2.durchlaeufe} Durchläufen`,
  );

  if (durchlaeufeGesamt === 0) {
    statusEl.textContent = 'Noch keine Durchläufe erfasst. Die Tabelle bank_flow_event füllt sich, sobald der Bank-Ablauf in der App benutzt wird.';
    statusEl.classList.add('error');
  } else {
    statusEl.classList.remove('error');
    statusEl.textContent =
      `${durchlaeufeGesamt} Durchläufe · Registrierung: ${teil2.durchlaeufe} ` +
      `(${teil2.verbundenGesamt} verbunden, ${teil2.getrenntGesamt} getrennt) · ` +
      `Reauthentifizieren: ${reauth.durchlaeufe} ` +
      `(${reauth.verbundenGesamt} verbunden, ${reauth.getrenntGesamt} getrennt)`;
  }

  chartBankTageTeil2 = zeichneBankTage('chart-bank-tage-teil2', 'table-bank-tage-teil2', teil2, chartBankTageTeil2);
  chartBankTageReauth = zeichneBankTage('chart-bank-tage-reauth', 'table-bank-tage-reauth', reauth, chartBankTageReauth);

  // Nicht zuordenbare Trennungen offen ausweisen, statt sie einem der
  // beiden Abläufe zuzuschlagen.
  const hinweis = document.getElementById('bank-unbekannt-hinweis');
  if (hinweis) {
    if (getrenntUnbekannt > 0) {
      hinweis.hidden = false;
      hinweis.textContent =
        `Zusätzlich ${getrenntUnbekannt} getrennte Verbindung(en) ohne zuordenbaren Ursprungs-Ablauf – ` +
        'entstanden, bevor dieses Tracking lief, oder auf einem anderen Gerät. Bewusst keinem der beiden Abläufe zugerechnet.';
    } else {
      hinweis.hidden = true;
      hinweis.textContent = '';
    }
  }
}

// ── 06 Ausgänge und Eingänge ────────────────────────────────────────────────
let chartDropsKategorien = null;
let chartEingangZuordnung = null;

const prozent = (teil, basis) => (basis ? Math.round((teil / basis) * 100) : 0);

function berechneDropHealth() {
  const { drops, eingaenge, kategorieNamen } = rohdaten;
  const aktiv = drops.filter((d) => d.status !== 'geloescht');
  const sichtbar = aktiv.filter((d) => d.sichtbar);
  const nutzerMitDrops = new Set(aktiv.map((d) => d.accountId));

  const proKategorie = new Map();
  for (const d of aktiv) {
    const name = d.categoryId ? kategorieNamen.get(d.categoryId) || 'Unbekannt' : 'Ohne Kategorie';
    proKategorie.set(name, (proKategorie.get(name) || 0) + 1);
  }
  const kategorien = [...proKategorie]
    .map(([label, wert]) => ({ label, wert }))
    .sort((a, b) => b.wert - a.wert)
    .slice(0, 8);

  const eingangAktiv = eingaenge.filter((e) => e.status !== 'geloescht');
  const zuordnung = [['offen', 'Offen'], ['zugeordnet', 'Zugeordnet']]
    .map(([key, label]) => ({ label, wert: eingangAktiv.filter((e) => e.match_status === key).length }));
  const nutzerMitEingang = new Set(eingangAktiv.map((e) => e.account_id));

  return {
    drops, aktiv, sichtbar, nutzerMitDrops, kategorien,
    eingangAktiv, zuordnung, nutzerMitEingang,
  };
}

// Waagrechte Balken mit "Anzahl (Anteil)" direkt daneben – wie Bank Health.
function zeichneAnteilBalken(canvasId, tabellenId, eintraege, basis, achsenText, altesChart) {
  const tabelle = document.getElementById(tabellenId);
  if (altesChart) altesChart.destroy();
  if (!basis) {
    if (tabelle) tabelle.innerHTML = '<p style="color:var(--text-muted);font-size:12.5px;">Keine Daten.</p>';
    return null;
  }
  const direktLabelPlugin = {
    id: 'direktLabel' + canvasId,
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      const meta = chart.getDatasetMeta(0);
      ctx.save();
      ctx.fillStyle = css('--text-primary');
      ctx.font = '600 12px system-ui, -apple-system, sans-serif';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      meta.data.forEach((bar, i) => ctx.fillText(`${eintraege[i].wert} (${prozent(eintraege[i].wert, basis)}%)`, bar.x + 8, bar.y));
      ctx.restore();
    },
  };
  const config = {
    type: 'bar',
    data: {
      labels: eintraege.map((e) => e.label),
      datasets: [{
        data: eintraege.map((e) => e.wert),
        backgroundColor: css('--series-8'),
        borderRadius: 4,
        barPercentage: 0.6,
      }],
    },
    options: {
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      layout: { padding: { right: 80 } },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: css('--surface-1'),
          titleColor: css('--text-muted'),
          bodyColor: css('--text-primary'),
          bodyFont: { weight: 'bold' },
          borderColor: css('--border'),
          borderWidth: 1,
          padding: 10,
          displayColors: false,
          callbacks: { label: (item) => `${item.raw} von ${basis} (${prozent(item.raw, basis)}%)` },
        },
      },
      scales: {
        x: {
          beginAtZero: true,
          title: { display: true, text: achsenText, color: css('--text-muted'), font: { size: 11 } },
          grid: { color: css('--gridline') },
          ticks: { color: css('--text-muted'), font: { size: 11 }, precision: 0 },
          border: { display: false },
        },
        y: {
          grid: { display: false },
          ticks: { color: css('--text-primary'), font: { size: 12 } },
          border: { color: css('--baseline') },
        },
      },
    },
    plugins: [direktLabelPlugin],
  };
  const neu = new Chart(document.getElementById(canvasId), config);
  if (tabelle) {
    const zeilen = eintraege
      .map((e) => `<tr><td>${htmlEscape(e.label)}</td><td>${e.wert}</td><td>${prozent(e.wert, basis)}%</td></tr>`)
      .join('');
    tabelle.innerHTML = `<table><thead><tr><th></th><th>Anzahl</th><th>Anteil (von ${basis})</th></tr></thead><tbody>${zeilen}</tbody></table>`;
  }
  return neu;
}

function zeichneDropHealth() {
  const d = berechneDropHealth();
  const statusEl = document.getElementById('status-drops');
  const setze = (id, wert, titel) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = wert;
    if (titel) el.title = titel;
  };
  const pct = (teil, basis) => (basis ? `${prozent(teil, basis)}%` : '–');

  setze('stat-drops-gesamt', String(d.aktiv.length));
  setze('stat-drops-pro-nutzer', d.nutzerMitDrops.size ? (d.aktiv.length / d.nutzerMitDrops.size).toFixed(1) : '–');
  const mitHaendler = d.aktiv.filter((x) => x.hatHaendler).length;
  setze('stat-drops-haendler', pct(mitHaendler, d.aktiv.length), `${mitHaendler} von ${d.aktiv.length}`);

  setze('stat-eingang-gesamt', String(d.eingangAktiv.length));
  const eingangMitAbsender = d.eingangAktiv.filter((e) => e.merchant_id).length;
  setze('stat-eingang-haendler', pct(eingangMitAbsender, d.eingangAktiv.length), `${eingangMitAbsender} von ${d.eingangAktiv.length}`);
  setze('stat-eingang-pro-nutzer', d.nutzerMitEingang.size ? (d.eingangAktiv.length / d.nutzerMitEingang.size).toFixed(1) : '–');

  if (d.drops.length === 0) {
    statusEl.textContent = 'Noch keine Ausgänge. Sie entstehen, sobald jemand seine Bank verbindet.';
    statusEl.classList.add('error');
  } else {
    statusEl.classList.remove('error');
    statusEl.textContent =
      `${d.aktiv.length} ${d.aktiv.length === 1 ? 'Ausgang' : 'Ausgänge'} von ${d.nutzerMitDrops.size} Nutzern (${d.sichtbar.length} sichtbar) · ` +
      `${d.eingangAktiv.length} Eingänge von ${d.nutzerMitEingang.size} Nutzern`;
  }

  chartDropsKategorien = zeichneAnteilBalken('chart-drops-kategorien', 'table-drops-kategorien', d.kategorien, d.aktiv.length, 'Ausgänge', chartDropsKategorien);
  chartEingangZuordnung = zeichneAnteilBalken('chart-eingang-zuordnung', 'table-eingang-zuordnung', d.zuordnung, d.eingangAktiv.length, 'Eingänge', chartEingangZuordnung);
}

// 03 Internes Marketing → Gesamt: Kontakte mit Konto beim Registrieren.
// Basis: Neuanmeldungen seit Messbeginn (erste Zeile). Ohne Zeile = kein
// Kontaktabgleich (Kontakte nicht freigegeben) – zählt nicht in die Anteile.
let chartVorfinden = null;
function zeichneFreundeVorfinden() {
  const statusEl = document.getElementById('status-vorfinden');
  const zeilen = rohdaten.kontakteBeiRegistrierung;
  if (zeilen.length === 0) {
    statusEl.textContent = 'Noch keine Daten: dashboard/sql/kontakte_bei_registrierung.sql ausführen und kontakt-abgleich neu deployen – gezählt wird ab dann.';
    statusEl.classList.add('error');
    return;
  }
  const start = zeilen.map((z) => z.erfasst_am).sort()[0];
  const gemessen = new Set(zeilen.map((z) => z.person_id));
  const seitStart = rohdaten.accounts.filter((a) => a.created_at && a.created_at >= start);
  const ohne = seitStart.filter((a) => !gemessen.has(a.person_id)).length;
  const stufen = [0, 1, 2, 3, 4, 5];
  const eintraege = stufen.map((n) => ({
    label: n === 5 ? '5+ Kontakte' : `${n} ${n === 1 ? 'Kontakt' : 'Kontakte'}`,
    wert: zeilen.filter((z) => (n === 5 ? z.anzahl >= 5 : z.anzahl === n)).length,
  }));
  const mind1 = zeilen.filter((z) => z.anzahl >= 1).length;
  document.getElementById('stat-vorfinden-mind1').textContent = `${prozent(mind1, zeilen.length)}%`;
  document.getElementById('stat-vorfinden-mind1-label').textContent = `finden mindestens 1 Kontakt in der App vor (${mind1} von ${zeilen.length})`;
  document.getElementById('stat-vorfinden-gemessen').textContent = zeilen.length;
  document.getElementById('stat-vorfinden-ohne').textContent = ohne;
  statusEl.classList.remove('error');
  statusEl.textContent = `Gemessen seit ${datumWien(start)} · Anteile an den gemessenen Neuanmeldungen`;
  chartVorfinden = zeichneAnteilBalken('chart-vorfinden', 'table-vorfinden', eintraege, zeilen.length, 'Neuanmeldungen', chartVorfinden);
}

function zeichneAlleChartsNeu() {
  if (nutzerApiNeu) {
    window.dispatchEvent(new Event('dashboard-theme-geaendert'));
    zeichneKostenChart();
    return;
  }
  if (!rohdaten) return;
  zeichneCharts();
  zeichneWachstumChart();
  zeichneOrganischChart();
  zeichneEinladungenChart();
  zeichneOnboardingFunnel();
  zeichneChatHealthChart();
  zeichneBankHealth();
  zeichneDropHealth();
  zeichneGruppenChart();
  zeichneFreundeVorfinden();
  zeichneKostenChart();
}

function aktualisiereChartGroessen() {
  window.dispatchEvent(new Event('dashboard-groessen-geaendert'));
  [
    chartOeffnungen, chartMinuten, chartWachstum, chartOrganisch,
    chartOnboarding, chartChatHealth,
    chartEinladungen, chartVorfinden,
    chartGruppen, chartKosten,
    // Bank Health ist Metrik 08 und beim Laden versteckt.
    chartBankTageTeil2, chartBankTageReauth,
    chartDropsKategorien, chartEingangZuordnung,
  ].filter(Boolean).forEach((chart) => chart.resize());
}

// Jede Seite ist ein Blatt (data-dashboard-sheet). "metriken" zeigt immer
// genau eine Metrik (01–07). Die Seitenleiste gruppiert die Blätter in
// aufklappbare Überkategorien (.seiten-gruppe + .seiten-unterliste).
const BLAETTER = [...document.querySelectorAll('[data-dashboard-sheet]')].map((s) => s.dataset.dashboardSheet);
const ERSTE_METRIK = 'retention';

function zielAusHash() {
  const hash = location.hash.replace(/^#/, '');
  if (hash === 'metriken') return { blatt: 'metriken', metrik: ERSTE_METRIK };
  if (BLAETTER.includes(hash)) return { blatt: hash };
  const ziel = hash ? document.getElementById(hash) : null;
  const blatt = ziel?.closest('[data-dashboard-sheet]')?.dataset.dashboardSheet;
  if (blatt === 'metriken') return { blatt, metrik: ziel.closest('.dashboard-section')?.id ?? ERSTE_METRIK };
  return { blatt: blatt ?? 'overview' };
}

function setzeGruppe(knopf, offen) {
  document.getElementById(knopf.getAttribute('aria-controls')).hidden = !offen;
  knopf.setAttribute('aria-expanded', String(offen));
}

function setzeSeitenleiste(offen) {
  document.getElementById('seitenleiste').classList.toggle('offen', offen);
  document.getElementById('seiten-schleier').hidden = !offen;
  document.getElementById('menue-oeffnen').setAttribute('aria-expanded', String(offen));
}

function setzeAktivesBlatt(name, { metrik = ERSTE_METRIK, updateUrl = true } = {}) {
  const aktivesBlatt = BLAETTER.includes(name) ? name : 'overview';
  const istMetrik = aktivesBlatt === 'metriken';
  const adresse = istMetrik ? metrik : aktivesBlatt;
  const sichtbaresBlatt = aktivesBlatt;

  const markiere = (link, aktiv) => {
    link.classList.toggle('active', aktiv);
    if (aktiv) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  };
  document.querySelectorAll('[data-dashboard-tab]').forEach((tab) => {
    markiere(tab, tab.dataset.dashboardTab === aktivesBlatt);
  });
  document.querySelectorAll('[data-dashboard-metrik]').forEach((link) => {
    markiere(link, istMetrik && link.dataset.dashboardMetrik === metrik);
  });

  // Überkategorien des aktiven Links aufklappen und hervorheben.
  document.querySelectorAll('.seiten-gruppe').forEach((g) => g.classList.remove('hat-aktiv'));
  document.querySelectorAll('.seiten-nav [aria-current="page"]').forEach((link) => {
    for (let liste = link.closest('.seiten-unterliste'); liste; liste = liste.parentElement.closest('.seiten-unterliste')) {
      const knopf = document.querySelector(`[aria-controls="${liste.id}"]`);
      if (!knopf) continue;
      setzeGruppe(knopf, true);
      knopf.classList.add('hat-aktiv');
    }
  });

  document.querySelectorAll('[data-dashboard-sheet]').forEach((sheet) => {
    const aktiv = sheet.dataset.dashboardSheet === sichtbaresBlatt;
    sheet.hidden = !aktiv;
    sheet.classList.toggle('active', aktiv);
  });
  document.querySelectorAll('[data-dashboard-sheet="metriken"] > .dashboard-section').forEach((section) => {
    section.hidden = section.id !== metrik;
  });

  const aktiverLink = document.querySelector('.seiten-nav [aria-current="page"] .seiten-name');
  document.getElementById('handy-titel').textContent = aktiverLink?.textContent ?? '';
  setzeSeitenleiste(false);

  if (updateUrl && location.hash !== `#${adresse}`) {
    history.pushState(null, '', `#${adresse}`);
  }

  requestAnimationFrame(() => {
    aktualisiereChartGroessen();
    const hash = location.hash.replace(/^#/, '');
    const ziel = hash && hash !== adresse ? document.getElementById(hash) : null;
    if (ziel?.closest('[data-dashboard-sheet]')?.dataset.dashboardSheet === sichtbaresBlatt) {
      ziel.scrollIntoView({ block: 'start' });
    } else {
      window.scrollTo(0, 0);
    }
  });
}

function initialisiereBlaetter() {
  document.querySelectorAll('[data-dashboard-tab]').forEach((tab) => {
    tab.addEventListener('click', () => setzeAktivesBlatt(tab.dataset.dashboardTab));
  });
  document.querySelectorAll('[data-dashboard-metrik]').forEach((link) => {
    link.addEventListener('click', () => setzeAktivesBlatt('metriken', { metrik: link.dataset.dashboardMetrik }));
  });

  // Überkategorien klappen nur ihre Liste auf und zu, die Seite wechselt erst die Auswahl.
  document.querySelectorAll('.seiten-gruppe').forEach((knopf) => {
    knopf.addEventListener('click', () => {
      setzeGruppe(knopf, knopf.getAttribute('aria-expanded') !== 'true');
    });
  });

  document.getElementById('menue-oeffnen').addEventListener('click', () => setzeSeitenleiste(true));
  document.getElementById('seiten-schleier').addEventListener('click', () => setzeSeitenleiste(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setzeSeitenleiste(false);
  });

  const zuHash = () => {
    const { blatt, metrik } = zielAusHash();
    setzeAktivesBlatt(blatt, { metrik, updateUrl: false });
  };
  zuHash();
  window.addEventListener('hashchange', zuHash);
  window.addEventListener('popstate', zuHash);
}

function aktualisiereThemeButtons() {
  document.querySelectorAll('#theme-control button').forEach((button) => {
    button.classList.toggle('active', button.dataset.themeValue === themeState);
  });
}

function setzeTheme(wert) {
  themeState = ['system', 'light', 'dark'].includes(wert) ? wert : 'system';
  aktualisiereThemeAttribute();
  localStorage.setItem(THEME_STORAGE_KEY, themeState);
  aktualisiereThemeButtons();
  zeichneAlleChartsNeu();
}

function initialisiereEinstellungen() {
  aktualisiereThemeButtons();
  document.getElementById('theme-control').addEventListener('click', (e) => {
    const button = e.target.closest('button');
    if (!button) return;
    setzeTheme(button.dataset.themeValue);
  });
  document.getElementById('settings-reload').addEventListener('click', async () => {
    const button = document.getElementById('settings-reload');
    const status = document.getElementById('settings-reload-status');
    button.disabled = true;
    status.textContent = 'Lade Supabase-Daten neu…';
    try {
      const res = await dashboardFetch('/reload-data', { method: 'POST' });
      const antwort = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(antwort.error || String(res.status));
      status.textContent = 'Daten neu geladen. Aktualisiere Ansicht…';
      location.reload();
    } catch (err) {
      console.error('Daten konnten nicht neu geladen werden:', err);
      status.textContent = `Fehler beim Neuladen: ${err.message}`;
      button.disabled = false;
    }
  });
}

// Senden-Knopf: je ein Schalter für ausgeloggt und eingeloggt, schreibt über
// dashboard_setze_senden nach app_config; die App zeigt „Senden“ neben „Fordern“
// sofort (Realtime). Ohne die Spalten (alte Datenbank) bleiben beide aus.
function initialisiereSendenSchalter(appConfig) {
  const status = document.getElementById('settings-senden-status');
  const schalter = [...document.querySelectorAll('[data-senden-zustand]')];
  if (!status || !schalter.length) return;

  const stand = { ausgeloggt: Boolean(appConfig.senden_ausgeloggt), eingeloggt: Boolean(appConfig.senden_eingeloggt) };
  function zeigeZustand() {
    for (const checkbox of schalter) {
      const zustand = checkbox.dataset.sendenZustand;
      checkbox.checked = stand[zustand];
      document.getElementById(`settings-senden-${zustand}-label`).textContent = stand[zustand] ? 'An' : 'Aus';
    }
    const an = Object.keys(stand).filter((k) => stand[k]);
    status.textContent = an.length ? `Senden ist sichtbar: ${an.join(' und ')}.` : 'Senden ist ausgeblendet.';
  }
  zeigeZustand();

  for (const checkbox of schalter) {
    if (checkbox.dataset.verbunden) continue;
    checkbox.dataset.verbunden = '1';
    checkbox.addEventListener('change', async () => {
      const zustand = checkbox.dataset.sendenZustand;
      const an = checkbox.checked;
      checkbox.disabled = true;
      status.textContent = 'Speichere…';
      try {
        const res = await dashboardFetch('/setze-senden', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ zustand, an }),
        });
        if (!res.ok) throw new Error(String(res.status));
        stand[zustand] = an;
        zeigeZustand();
      } catch (err) {
        console.error('Senden-Knopf konnte nicht gesetzt werden:', err);
        zeigeZustand();
        status.textContent = 'Fehler beim Speichern.';
      } finally {
        checkbox.disabled = false;
      }
    });
  }
}

// Wartungsarbeiten-Schalter: schreibt über dashboard_setze_wartungsmodus
// nach app_config, die App bekommt die Änderung per Supabase Realtime
// sofort mit (siehe lib/wartungsmodus.ts) – kein Server-Neustart hier
// nötig, nur beim allerersten Laden der Seite wird der Startwert gesetzt.
function initialisiereWartungsmodusSchalter(appConfig) {
  const checkbox = document.getElementById('settings-wartungsmodus');
  const label = document.getElementById('settings-wartungsmodus-label');
  const status = document.getElementById('settings-wartungsmodus-status');
  if (!checkbox) return;

  function zeigeZustand(aktiv) {
    checkbox.checked = aktiv;
    label.textContent = aktiv ? 'An' : 'Aus';
    status.textContent = aktiv
      ? 'Wartungsmodus ist AKTIV – Nutzer:innen sehen nur den Wartungs-Screen.'
      : 'Wartungsmodus ist aus.';
  }

  zeigeZustand(Boolean(appConfig.wartungsmodus));

  checkbox.addEventListener('change', async () => {
    const aktiv = checkbox.checked;
    checkbox.disabled = true;
    status.textContent = 'Speichere…';
    try {
      const res = await dashboardFetch('/setze-wartungsmodus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ aktiv }),
      });
      if (!res.ok) throw new Error(String(res.status));
      zeigeZustand(aktiv);
    } catch (err) {
      console.error('Wartungsmodus konnte nicht gesetzt werden:', err);
      zeigeZustand(!aktiv);
      status.textContent = 'Fehler beim Speichern.';
    } finally {
      checkbox.disabled = false;
    }
  });
}


// ---------------------------------------------------------------
// Gemeinsame Formatierungshelfer
// ---------------------------------------------------------------
function htmlEscape(text) {
  return String(text ?? '').replace(/[&<>"']/g, (z) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[z]));
}
function datumWien(iso) {
  return iso ? new Date(iso).toLocaleString('de-AT', { timeZone: 'Europe/Vienna', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '–';
}

// ---------------------------------------------------------------
// Blatt "finAPI" → Kosten (dashboard/sql/finapi_kosten.sql,
// finapiKosten.js, Preise aus dashboard_finapi_preise).
// ---------------------------------------------------------------
let kostenStand = null; // { quelle, stand, monate, naechsterSprung }
let chartKosten = null;
// Feste Reihenfolge = feste Farbe je Kostentyp (geprüft mit dem
// Palette-Validator, hell und dunkel).
const KOSTEN_FARBEN = { access: '--kosten-1', international: '--kosten-2', batch: '--kosten-3', kid: '--kosten-4' };
const KOSTEN_MONATE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

function kostenMonatText(monat) {
  const [j, m] = String(monat).split('-').map(Number);
  return `${KOSTEN_MONATE[m - 1]} ${j}`;
}
// Datumsstand der finAPI-Preise: YYYY-MM-DD → D.M.YYYY.
function kostenDatumText(tag) {
  const [j, m, t] = String(tag).split('-').map(Number);
  return `${t}.${m}.${j}`;
}
// de-DE statt de-AT: Tausenderpunkt wie in der finAPI-Preisliste ("1.000 €").
function kostenZahl(n) {
  return Number(n).toLocaleString('de-DE');
}
// Ganze Euro ohne ",00" – Preise je Nutzer behalten die Cent (0,30 €).
function kostenEuro(cent) {
  const text = (cent / 100).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${text.replace(/,00$/, '')} €`;
}
function kostenBereich(z) {
  if (z.bis === null) return `ab ${kostenZahl(z.von)} Nutzern`;
  if (z.von === 1) return `bis ${kostenZahl(z.bis)} Nutzer`;
  return `${kostenZahl(z.von)} – ${kostenZahl(z.bis)} Nutzer`;
}

function kostenKarte(p, nutzer) {
  const zeilen = p.zeilen.map((z, i) => `<tr class="${i === p.aktiveZeile ? 'kosten-aktiv' : ''}">
      <td>${htmlEscape(kostenBereich(z))}</td>
      <td>${htmlEscape(kostenEuro(z.cent))}${z.jeNutzer ? ' je Nutzer' : p.art === 'stufen' ? '' : ' pauschal'}</td>
    </tr>`).join('');
  let hinweis;
  if (p.naechsterNutzerCent > 0 && p.zeilen[p.aktiveZeile].jeNutzer) {
    hinweis = `Jeder weitere Nutzer kostet ${kostenEuro(p.naechsterNutzerCent)}.`;
  } else if (p.naechsteGrenze !== null) {
    hinweis = `Ab ${kostenZahl(p.naechsteGrenze)} Nutzern: ${kostenEuro(p.centAbGrenze)} im Monat (+${kostenEuro(p.centAbGrenze - p.cent)}).`;
  } else {
    hinweis = 'Höchste Stufe erreicht – mehr Nutzer kosten hier nichts mehr.';
  }
  return `<div class="kosten-karte card">
    <div class="kosten-karte-kopf">
      <span class="kosten-punkt" style="background:var(${KOSTEN_FARBEN[p.key]})" aria-hidden="true"></span>
      <div>
        <div class="kosten-karte-name">${htmlEscape(p.name)}</div>
        <div class="kosten-karte-sub">${htmlEscape(p.beschreibung)}</div>
      </div>
      <div class="kosten-karte-betrag">${htmlEscape(kostenEuro(p.cent))}</div>
    </div>
    <div class="kosten-karte-fuer">bei ${kostenZahl(nutzer)} Nutzern diesen Monat</div>
    <table class="kosten-skala"><tbody>${zeilen}</tbody></table>
    <p class="kosten-hinweis">${htmlEscape(hinweis)}</p>
  </div>`;
}

function kostenTabelle(monate) {
  if (monate.length === 0) return '';
  const posten = monate[0].rechnung.posten;
  const kopf = `<thead><tr><th>Monat</th><th>Nutzer</th><th>ohne Bank</th>${posten.map((p) => `<th>${htmlEscape(p.name)}</th>`).join('')}<th>Summe</th></tr></thead>`;
  const letzter = monate.length - 1;
  const zeilen = monate.slice().reverse().map((m) => {
    const bisher = monate.indexOf(m) === letzter;
    return `<tr${bisher ? ' class="kosten-aktiv"' : ''}>
      <td>${htmlEscape(kostenMonatText(m.monat))}${bisher ? ' <span class="settings-note">bisher</span>' : ''}</td>
      <td>${kostenZahl(m.nutzer)}</td>
      <td>${kostenZahl(m.ohne_bank)}</td>
      ${m.rechnung.posten.map((p) => `<td>${htmlEscape(kostenEuro(p.cent))}</td>`).join('')}
      <td><strong>${htmlEscape(kostenEuro(m.rechnung.summeCent))}</strong></td>
    </tr>`;
  }).join('');
  return `${kopf}<tbody>${zeilen}</tbody>`;
}

function zeichneKostenChart() {
  if (!kostenStand || kostenStand.monate.length === 0) return;
  const monate = kostenStand.monate;
  const posten = monate[0].rechnung.posten;
  const optionen = gemeinsameOptionen('€ pro Monat', 'Kalendermonat');
  optionen.plugins.legend = { display: true, labels: { color: css('--text-secondary'), boxWidth: 12 } };
  optionen.plugins.tooltip.displayColors = true;
  optionen.plugins.tooltip.callbacks = {
    label: (item) => `${item.dataset.label}: ${kostenEuro(Math.round(item.raw * 100))}`,
    footer: (items) => `Summe: ${kostenEuro(monate[items[0].dataIndex].rechnung.summeCent)}`,
  };
  optionen.scales.x.stacked = true;
  optionen.scales.y.stacked = true;
  const config = {
    type: 'bar',
    data: {
      labels: monate.map((m) => kostenMonatText(m.monat)),
      datasets: posten.map((p, i) => ({
        label: p.name,
        data: monate.map((m) => m.rechnung.posten[i].cent / 100),
        backgroundColor: css(KOSTEN_FARBEN[p.key]),
        borderColor: css('--surface-1'),
        borderWidth: { top: 2 },
        borderRadius: 4,
        maxBarThickness: 48,
      })),
    },
    options: optionen,
  };
  if (chartKosten) chartKosten.destroy();
  chartKosten = new Chart(document.getElementById('chart-kosten'), config);
}

function zeigeKosten(stand) {
  kostenStand = stand;
  const monate = stand.monate;
  const aktuell = monate[monate.length - 1];
  document.getElementById('kosten-quelle').innerHTML =
    `<a href="${htmlEscape(stand.quelle)}" target="_blank" rel="noopener">finapi.io/preise</a>, Stand ${htmlEscape(kostenDatumText(stand.stand))}`;
  if (!aktuell) {
    for (const id of ['kosten-summe', 'kosten-nutzer', 'kosten-ohne-bank', 'kosten-sprung']) document.getElementById(id).textContent = '–';
    document.getElementById('kosten-karten').innerHTML = '<p class="alg-fenster-leer">Noch keine finAPI-Nutzer erfasst.</p>';
    document.getElementById('kosten-monate').innerHTML = '';
    return;
  }
  document.getElementById('kosten-summe').textContent = kostenEuro(aktuell.rechnung.summeCent);
  document.getElementById('kosten-summe-label').textContent = `Kosten ${kostenMonatText(aktuell.monat)} (bisher)`;
  document.getElementById('kosten-nutzer').textContent = kostenZahl(aktuell.nutzer);
  document.getElementById('kosten-ohne-bank').textContent = kostenZahl(aktuell.ohne_bank);
  const sprung = stand.naechsterSprung;
  document.getElementById('kosten-sprung').textContent = sprung ? `${kostenZahl(sprung.abNutzer)} Nutzer` : '–';
  document.getElementById('kosten-sprung-label').textContent = sprung
    ? `nächste Preisstufe: dann ${kostenEuro(sprung.summeCent)} im Monat (+${kostenEuro(sprung.summeCent - aktuell.rechnung.summeCent)})`
    : 'keine weitere Preisstufe';
  document.getElementById('kosten-karten').innerHTML = aktuell.rechnung.posten.map((p) => kostenKarte(p, aktuell.nutzer)).join('');
  document.getElementById('kosten-monate-sub').textContent =
    `Gesamtkosten je Kalendermonat, erfasst seit ${kostenMonatText(monate[0].monat)} – ältere Monate gibt es nicht. Der laufende Monat kann noch steigen, wenn neue Nutzer verbinden.`;
  document.getElementById('kosten-monate').innerHTML = kostenTabelle(monate);
  zeichneKostenChart();
}

async function initialisiereKosten() {
  const status = document.getElementById('kosten-status');
  try {
    const res = await dashboardFetch('/kosten.json', { cache: 'no-store' });
    const antwort = await res.json();
    if (!res.ok) throw new Error(antwort.error || res.status);
    zeigeKosten(antwort);
    status.classList.remove('error');
    status.textContent = `Stand ${datumWien(new Date().toISOString())} · netto, ohne Mehrwertsteuer`;
  } catch (err) {
    console.error('finAPI-Kosten nicht geladen:', err);
    status.classList.add('error');
    status.textContent = `finAPI-Kosten nicht geladen: ${err.message}`;
  }
}

// ---------------------------------------------------------------
// Filter verdrahten
// ---------------------------------------------------------------
document.getElementById('f-tracking-modus').addEventListener('click', (event) => {
  if (nutzerApiNeu) return;
  const button = event.target.closest('button');
  if (!button) return;
  filterState.modus = button.dataset.value;
  document.querySelectorAll('#f-tracking-modus button').forEach((b) => {
    b.classList.toggle('active', b === button);
    b.setAttribute('aria-pressed', String(b === button));
  });
  zeichneCharts();
});

document.getElementById('f3-schatten').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  document.querySelectorAll('#f3-schatten button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  organischFilterState.schatten = btn.dataset.value;
  zeichneOrganischChart();
});

document.getElementById('f3-gruppen-schatten').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  document.querySelectorAll('#f3-gruppen-schatten button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  gruppenFilterState.schatten = btn.dataset.value;
  zeichneGruppenChart();
});

document.getElementById('f3-quelle').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  document.querySelectorAll('#f3-quelle button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  organischFilterState.quelle = btn.dataset.value;
  zeichneOrganischChart();
});

document.getElementById('f4-kategorie').addEventListener('click', (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  document.querySelectorAll('#f4-kategorie button').forEach((b) => b.classList.remove('active'));
  btn.classList.add('active');
  chatHealthFilterState.kategorie = btn.dataset.value;
  // API 2 hat keine Rohdaten; dort zeichnet chathealth.js.
  if (rohdaten) zeichneChatHealthChart();
});

document.querySelectorAll('.table-toggle').forEach((btn) => {
  btn.addEventListener('click', () => {
    const ziel = document.getElementById(btn.dataset.target);
    ziel.hidden = !ziel.hidden;
  });
});

async function main() {
  void initialisiereNutzerListe();
  void initialisiereKosten();
  if (nutzerApiNeu) {
    for (const id of ['status-retention', 'status-wachstum', 'status-organisch', 'status-gruppen', 'status-vorfinden', 'status-onboarding']) {
      document.getElementById(id).textContent = 'Die Messanbindung für diesen Bereich wird vorbereitet.';
    }
    dashboardFetch('/wartungsmodus.json')
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const appConfig = await res.json();
        initialisiereWartungsmodusSchalter(appConfig);
        initialisiereSendenSchalter(appConfig);
      })
      .catch((err) => {
        console.error('Wartungsmodus nicht geladen:', err);
        document.getElementById('settings-wartungsmodus-status').textContent = 'Status nicht geladen.';
        document.getElementById('settings-senden-status').textContent = 'Status nicht geladen.';
      });
    return;
  }
  try {
    await ladeDaten();
  } catch (err) {
    console.error(err);
    zeigeFehler('Fehler beim Laden: ' + err.message);
    zeigeSupportFehler('Fehler beim Laden: ' + err.message);
    return;
  }

  erstelleDualSlider(document.getElementById('f-chats'), {
    max: rohdaten.maxChatAnzahl,
    onChange: (lo, hi) => {
      filterState.chatsMin = lo;
      filterState.chatsMax = hi;
      document.getElementById('f-chats-readout').textContent = `${lo} – ${hi}`;
      zeichneCharts();
    },
  });

  statusEl.textContent = 'Daten geladen.';
  zeichneCharts();

  // ---- Wachstum: gleiche Slider-Bausteine, eigener Filter-State ----
  erstelleDualSlider(document.getElementById('f2-chats'), {
    max: rohdaten.maxChatAnzahl,
    onChange: (lo, hi) => {
      wachstumFilterState.chatsMin = lo;
      wachstumFilterState.chatsMax = hi;
      document.getElementById('f2-chats-readout').textContent = `${lo} – ${hi}`;
      zeichneWachstumChart();
    },
  });

  // Quelle der Nutzer (siehe quelleProPerson in ladeDaten).
  document.getElementById('f2-quelle').addEventListener('change', (e) => {
    wachstumFilterState.quelle = e.target.value;
    zeichneWachstumChart();
  });
  document.getElementById('f-quelle').addEventListener('change', (e) => {
    filterState.quelle = e.target.value;
    zeichneCharts();
  });

  statusWachstumEl.textContent = 'Daten geladen.';
  zeichneWachstumChart();

  zeigeOsFreigabenAnteil();
  zeichneOrganischChart();
  zeichneEinladungenChart();

  zeichneOnboardingFunnel();

  zeigeBenachrichtigungenAktiviertAnteil();

  zeigeChatHealthKennzahlen();
  zeichneChatHealthChart();

  zeichneBankHealth();

  zeichneDropHealth();
  zeichneGruppenChart();
  zeichneFreundeVorfinden();
}

// Bei OS-Theme-Wechsel Charts neu zeichnen, damit Achsen-/Textfarben
// (aus CSS-Variablen gelesen) zum neuen Modus passen.
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
  if (themeState === 'system') zeichneAlleChartsNeu();
});

initialisiereBlaetter();
initialisiereEinstellungen();
main().then(aktualisiereTracking);
setInterval(aktualisiereTracking, 60000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void aktualisiereTracking();
});
