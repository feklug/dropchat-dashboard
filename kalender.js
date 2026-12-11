// Kalender (API 2): sehr einfacher Teamkalender. Events mit Titel, Datum, optional Uhrzeit und Notiz, und die
// Personen, für die sie relevant sind – nur Dashboard-Admins, zum Ankreuzen. Daten über dashboardFetch (sitzung.js)
// aus dashboard_kalender* (App-Repo: …101_dashboard_kalender.sql, …102_dashboard_kalender_admins.sql).
// Desktop: Monatsraster, Handy (≤ 720 px): Liste.
(function () {
  'use strict';
  if (window.DASHBOARD_KONFIG?.apiVersion !== 2) return;
  const $ = (id) => document.getElementById(id);
  const raster = $('kal-raster');
  if (!raster) return;
  const agenda = $('kal-agenda'), status = $('kal-status'), monatEl = $('kal-monat'), personFilter = $('kal-person');
  const dialog = $('kal-dialog'), form = $('kal-form'), fehlerEl = $('kal-fehler');
  const titelEl = $('kal-titel'), datumEl = $('kal-datum'), uhrzeitEl = $('kal-uhrzeit'), notizEl = $('kal-notiz');
  const adminListe = $('kal-admin-liste'), alleEl = $('kal-alle');

  const WOCHENTAGE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  const monatsFormat = new Intl.DateTimeFormat('de-AT', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const tagFormat = new Intl.DateTimeFormat('de-AT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  const kurzFormat = new Intl.DateTimeFormat('de-AT', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  const zeitFormat = new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'medium', timeStyle: 'short' });
  const heute = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Vienna' }).format(new Date()); // YYYY-MM-DD

  let events = [];
  let admins = []; // [{auth_user_id, email, name}]
  const nameVon = (id) => admins.find((a) => a.auth_user_id === id)?.name;
  const namen = (e) => e.personen.map(nameVon).filter(Boolean);
  let jahr, monat; // monat 0–11
  let bearbeitet = null; // Event, das gerade bearbeitet wird (null = neu)

  // ── Datum ohne Zeitzonen-Fallen: nur YYYY-MM-DD und UTC ─────────
  const iso = (d) => d.toISOString().slice(0, 10);
  const alsDatum = (s) => new Date(`${s}T00:00:00Z`);
  const plusTage = (s, n) => { const d = alsDatum(s); d.setUTCDate(d.getUTCDate() + n); return iso(d); };

  function el(tag, klasse, text) {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  const sichtbar = (e) => !personFilter.value || e.personen.includes(personFilter.value);

  function eventKnopf(e, lang) {
    const k = el('button', 'kal-event');
    k.type = 'button';
    if (lang) {
      k.append(el('span', '', (e.uhrzeit ? `${e.uhrzeit} · ` : '') + e.titel));
      if (namen(e).length) k.append(el('small', '', namen(e).join(', ')));
    } else {
      if (e.uhrzeit) k.append(el('b', '', e.uhrzeit));
      k.append(document.createTextNode(e.titel));
    }
    k.title = [e.uhrzeit, e.titel, namen(e).length ? `Für: ${namen(e).join(', ')}` : ''].filter(Boolean).join(' · ');
    k.addEventListener('click', (ev) => { ev.stopPropagation(); oeffneFormular(e); });
    return k;
  }

  function zeige() {
    const erster = `${jahr}-${String(monat + 1).padStart(2, '0')}-01`;
    monatEl.textContent = monatsFormat.format(alsDatum(erster));
    const jetzt = heute();
    const proTag = new Map();
    for (const e of events) {
      if (!sichtbar(e)) continue;
      if (!proTag.has(e.datum)) proTag.set(e.datum, []);
      proTag.get(e.datum).push(e);
    }

    // Monatsraster: Montag bis Sonntag, ganze Wochen.
    const versatz = (alsDatum(erster).getUTCDay() + 6) % 7;
    let tag = plusTage(erster, -versatz);
    const zellen = WOCHENTAGE.map((w) => el('div', 'kal-wochentag', w));
    do {
      for (let i = 0; i < 7; i++) {
        const d = tag;
        const zelle = el('div', 'kal-tag');
        zelle.classList.toggle('fremd', alsDatum(d).getUTCMonth() !== monat);
        zelle.classList.toggle('heute', d === jetzt);
        const nr = el('button', 'kal-tag-nr', String(alsDatum(d).getUTCDate()));
        nr.type = 'button';
        nr.setAttribute('aria-label', `Neues Event am ${tagFormat.format(alsDatum(d))}`);
        zelle.append(nr);
        for (const e of proTag.get(d) ?? []) zelle.append(eventKnopf(e, false));
        zelle.addEventListener('click', () => oeffneFormular(null, d));
        zellen.push(zelle);
        tag = plusTage(tag, 1);
      }
    } while (alsDatum(tag).getUTCMonth() === monat);
    raster.replaceChildren(...zellen);

    // Liste (Handy): nur Tage dieses Monats mit Events.
    const tage = [...proTag.keys()].filter((d) => d.startsWith(erster.slice(0, 8))).sort();
    agenda.replaceChildren(...(tage.length ? tage.flatMap((d) => {
      const kopf = el('div', 'kal-agenda-tag', (d === jetzt ? 'Heute · ' : '') + tagFormat.format(alsDatum(d)));
      kopf.classList.toggle('heute', d === jetzt);
      return [kopf, ...proTag.get(d).map((e) => eventKnopf(e, true))];
    }) : [el('p', 'kal-leer', personFilter.value ? `Keine Events für ${nameVon(personFilter.value)} in diesem Monat.` : 'Keine Events in diesem Monat.')]));
  }

  function fuellePersonen() {
    const gewaehlt = personFilter.value;
    personFilter.replaceChildren(el('option', '', 'Alle Personen'), ...admins.map((a) => {
      const o = el('option', '', a.name); o.value = a.auth_user_id; o.title = a.email ?? ''; return o;
    }));
    personFilter.options[0].value = '';
    personFilter.value = admins.some((a) => a.auth_user_id === gewaehlt) ? gewaehlt : '';
  }

  async function rufe(pfad, body) {
    const res = await dashboardFetch(pfad, body === undefined ? undefined
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const daten = await res.json();
    if (!res.ok) throw new Error(daten?.error || `Fehler ${res.status}`);
    return daten;
  }

  async function laden() {
    try {
      const daten = await rufe('/kalender.json');
      if (!Array.isArray(daten?.events) || !Array.isArray(daten?.admins)) throw new Error('Ungültige Kalenderdaten.');
      events = daten.events.filter((e) => typeof e.event_id === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(e.datum) && Array.isArray(e.personen));
      admins = daten.admins.filter((a) => typeof a?.auth_user_id === 'string' && typeof a.name === 'string');
      status.classList.remove('error');
      status.textContent = `${events.length} ${events.length === 1 ? 'Event' : 'Events'} insgesamt`;
      fuellePersonen();
      zeige();
    } catch (fehler) {
      console.error('[Dashboard] Kalender nicht geladen:', fehler);
      status.classList.add('error');
      status.textContent = `Kalender nicht geladen: ${fehler.message}`;
    }
  }

  // ── Formular ────────────────────────────────────────────────────
  // Ein Kästchen je Admin; „Alle auswählen“ ist halb gesetzt, wenn nur manche angekreuzt sind.
  const kaestchen = () => [...adminListe.querySelectorAll('input[type=checkbox]')];
  function zeigeAlle() {
    const an = kaestchen().filter((k) => k.checked).length;
    alleEl.checked = an > 0 && an === kaestchen().length;
    alleEl.indeterminate = an > 0 && an < kaestchen().length;
  }
  function zeigeAdmins(gewaehlt) {
    adminListe.replaceChildren(...admins.map((a) => {
      const label = el('label', 'kal-auswahl');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.className = 'form-check-input';
      box.value = a.auth_user_id;
      box.checked = gewaehlt.includes(a.auth_user_id);
      box.addEventListener('change', zeigeAlle);
      label.append(box, document.createTextNode(a.name));
      if (a.email) label.append(el('small', '', a.email));
      return label;
    }));
    alleEl.disabled = admins.length === 0;
    zeigeAlle();
  }

  function zeigeFehler(text) {
    fehlerEl.textContent = text;
    fehlerEl.hidden = !text;
  }

  function oeffneFormular(e, datum) {
    bearbeitet = e;
    $('kal-form-titel').textContent = e ? 'Event bearbeiten' : 'Neues Event';
    titelEl.value = e?.titel ?? '';
    datumEl.value = e?.datum ?? datum ?? heute();
    uhrzeitEl.value = e?.uhrzeit ?? '';
    notizEl.value = e?.notiz ?? '';
    zeigeAdmins(e ? e.personen : (personFilter.value ? [personFilter.value] : []));
    zeigeFehler('');
    $('kal-geaendert').textContent = e ? `Zuletzt geändert ${zeitFormat.format(new Date(e.geaendert_am))}${e.geaendert_von ? ` · ${e.geaendert_von}` : ''}` : '';
    $('kal-loeschen').hidden = !e;
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    titelEl.focus();
  }

  function schliesse() {
    if (typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
  }

  async function speichern(ev) {
    ev.preventDefault();
    if (!titelEl.value.trim()) { zeigeFehler('Bitte einen Titel eingeben.'); titelEl.focus(); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(datumEl.value)) { zeigeFehler('Bitte ein Datum wählen.'); datumEl.focus(); return; }
    const knopf = $('kal-speichern');
    knopf.disabled = true;
    try {
      await rufe('/kalender-speichern', {
        event_id: bearbeitet?.event_id ?? null, titel: titelEl.value.trim(), datum: datumEl.value,
        uhrzeit: uhrzeitEl.value || null, personen: kaestchen().filter((k) => k.checked).map((k) => k.value), notiz: notizEl.value,
      });
      const [j, m] = datumEl.value.split('-').map(Number);
      jahr = j; monat = m - 1; // zum Monat des Events springen
      schliesse();
      await laden();
    } catch (fehler) {
      console.error('[Dashboard] Event nicht gespeichert:', fehler);
      zeigeFehler(`Nicht gespeichert: ${fehler.message}`);
    } finally {
      knopf.disabled = false;
    }
  }

  async function loeschen() {
    if (!bearbeitet) return;
    if (!window.confirm(`Event „${bearbeitet.titel}“ am ${kurzFormat.format(alsDatum(bearbeitet.datum))} löschen?`)) return;
    try {
      await rufe('/kalender-loeschen', { event_id: bearbeitet.event_id });
      schliesse();
      await laden();
    } catch (fehler) {
      console.error('[Dashboard] Event nicht gelöscht:', fehler);
      zeigeFehler(`Nicht gelöscht: ${fehler.message}`);
    }
  }

  // ── Ereignisse ──────────────────────────────────────────────────
  const blaettern = (n) => { const d = new Date(Date.UTC(jahr, monat + n, 1)); jahr = d.getUTCFullYear(); monat = d.getUTCMonth(); zeige(); };
  $('kal-zurueck').addEventListener('click', () => blaettern(-1));
  $('kal-vor').addEventListener('click', () => blaettern(1));
  $('kal-heute').addEventListener('click', () => { [jahr, monat] = [Number(heute().slice(0, 4)), Number(heute().slice(5, 7)) - 1]; zeige(); });
  $('kal-neu').addEventListener('click', () => {
    const jetzt = heute();
    const imMonat = jetzt.startsWith(`${jahr}-${String(monat + 1).padStart(2, '0')}`);
    oeffneFormular(null, imMonat ? jetzt : `${jahr}-${String(monat + 1).padStart(2, '0')}-01`);
  });
  personFilter.addEventListener('change', zeige);
  form.addEventListener('submit', speichern);
  $('kal-abbrechen').addEventListener('click', schliesse);
  $('kal-loeschen').addEventListener('click', loeschen);
  alleEl.addEventListener('change', () => { for (const k of kaestchen()) k.checked = alleEl.checked; zeigeAlle(); });

  [jahr, monat] = [Number(heute().slice(0, 4)), Number(heute().slice(5, 7)) - 1];
  zeige();
  void laden();
})();
