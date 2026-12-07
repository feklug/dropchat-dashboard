// Website (Metriken 09, API 2): Seitenaufrufe auf getdrop.chat je Tag und Seite aus dashboard_website
// (App-Repo: supabase/migrations/…67_website_aufrufe.sql). Die Website zählt über aufruf.js → website_aufruf.
// Dazu Tracking-Links (…68_website_links): anlegen/löschen hier, Klick zählt die Seite /l (website_link_oeffnen).
(function () {
  'use strict';
  if (window.DASHBOARD_KONFIG?.apiVersion !== 2) return;
  const SEITEN = {
    '/': 'Startseite', '/agb': 'AGB', '/datenschutz': 'Datenschutz', '/impressum': 'Impressum',
    '/konto-loeschen': 'Konto löschen', '/forderung': 'Forderungs-Link', '/app': 'App-Link',
  };
  const REIHENFOLGE = Object.keys(SEITEN);
  const status = document.getElementById('status-website');
  const filter = document.getElementById('f9-zeitraum');
  const tabelleTage = document.getElementById('table-website-tage');
  const tabelleSeiten = document.getElementById('table-website-seiten');
  const zahlFormat = new Intl.NumberFormat('de-AT');
  const LINK_BASIS = 'https://getdrop.chat/l/?c=';
  // Jeder Link führt zu /app; die Seite /l leitet ohnehin immer dorthin weiter.
  const LINK_ZIEL = 'https://getdrop.chat/app/';
  const formular = document.getElementById('link-formular');
  const linkStatus = document.getElementById('link-status');
  const tabelleLinks = document.getElementById('table-website-links');
  let stand = null;
  let chart = null;
  let laedt = false;
  let links = null;
  let linksLaedt = false;
  let beschaeftigt = false;

  const tagPlus = (tag, n) => new Date(Date.parse(`${tag}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
  const datum = (tag) => new Date(`${tag}T12:00:00Z`).toLocaleDateString('de-AT', { timeZone: 'UTC' });
  const name = (pfad) => SEITEN[pfad] ?? pfad;
  const zeitraum = () => filter.querySelector('button.active')?.dataset.value ?? '30';

  // Summe aller Aufrufe ab einem Tag (einschließlich).
  const summeAb = (von) => stand.zeilen.reduce((s, z) => (z.tag >= von ? s + z.aufrufe : s), 0);

  function tabelle(container, kopfzeile, zeilen) {
    const table = document.createElement('table');
    const kopf = table.createTHead().insertRow();
    for (const text of kopfzeile) { const th = document.createElement('th'); th.textContent = text; kopf.append(th); }
    const body = table.createTBody();
    for (const zeile of zeilen) { const row = body.insertRow(); for (const text of zeile) row.insertCell().textContent = text; }
    container.replaceChildren(table);
  }

  function zeichne() {
    if (!stand) return;
    const heute = stand.heute;
    const erster = stand.zeilen[0]?.tag ?? heute;
    const z = zeitraum();
    const von = z === 'alles' ? (erster < heute ? erster : heute) : tagPlus(heute, 1 - Number(z));

    document.getElementById('stat-website-heute').textContent = zahlFormat.format(summeAb(heute));
    document.getElementById('stat-website-7').textContent = zahlFormat.format(summeAb(tagPlus(heute, -6)));
    document.getElementById('stat-website-30').textContent = zahlFormat.format(summeAb(tagPlus(heute, -29)));
    document.getElementById('stat-website-gesamt').textContent = zahlFormat.format(summeAb('0000-01-01'));
    document.getElementById('stat-website-gesamt-label').textContent = stand.zeilen.length
      ? `Aufrufe insgesamt (seit ${datum(erster)})` : 'Aufrufe insgesamt';

    const tage = [];
    for (let t = von; t <= heute; t = tagPlus(t, 1)) tage.push(t);
    const imZeitraum = stand.zeilen.filter((e) => e.tag >= von);
    const pfade = [...new Set(imZeitraum.map((e) => e.pfad))]
      .sort((a, b) => (REIHENFOLGE.indexOf(a) + 1 || 99) - (REIHENFOLGE.indexOf(b) + 1 || 99));
    const wert = new Map(imZeitraum.map((e) => [`${e.tag}|${e.pfad}`, e.aufrufe]));
    const anzahl = (tag, pfad) => wert.get(`${tag}|${pfad}`) ?? 0;

    if (chart) { chart.destroy(); chart = null; }
    const labels = tage.map((t) => (t === heute ? 'Heute' : datum(t)));
    const optionen = gemeinsameOptionen('Aufrufe', 'Kalendertag (Europe/Vienna)');
    optionen.plugins.legend = { display: true, labels: { color: css('--text-secondary'), boxWidth: 12 } };
    optionen.plugins.tooltip.displayColors = true;
    optionen.plugins.tooltip.callbacks.title = (items) => labels[items[0].dataIndex];
    optionen.plugins.tooltip.callbacks.footer = (items) => {
      const tag = tage[items[0].dataIndex];
      return `Gesamt: ${pfade.reduce((s, p) => s + anzahl(tag, p), 0)}`;
    };
    optionen.scales.x.stacked = true;
    optionen.scales.y.stacked = true;
    optionen.scales.y.ticks.precision = 0;
    chart = new Chart(document.getElementById('chart-website'), {
      type: 'bar',
      data: {
        labels,
        datasets: pfade.map((p) => ({
          label: name(p), data: tage.map((t) => anzahl(t, p)),
          backgroundColor: css(`--series-${(REIHENFOLGE.indexOf(p) + 1 || 8)}`), borderRadius: 3, barPercentage: 0.7,
        })),
      },
      options: optionen,
    });

    tabelle(tabelleTage, ['Tag', ...pfade.map(name), 'Gesamt'], [...tage].reverse().map((t) => {
      const werte = pfade.map((p) => anzahl(t, p));
      return [datum(t), ...werte.map(String), String(werte.reduce((s, x) => s + x, 0))];
    }));

    const gesamt = imZeitraum.reduce((s, e) => s + e.aufrufe, 0);
    document.getElementById('website-seiten-sub').textContent =
      `${z === 'alles' ? 'Seit Messbeginn' : `Letzte ${z} Tage`}, sortiert nach Aufrufen.`;
    if (!gesamt) {
      const leer = document.createElement('p');
      leer.textContent = 'Im gewählten Zeitraum noch keine Aufrufe.';
      tabelleSeiten.replaceChildren(leer);
    } else {
      const seiten = pfade.map((p) => [p, imZeitraum.reduce((s, e) => (e.pfad === p ? s + e.aufrufe : s), 0)])
        .sort((a, b) => b[1] - a[1]);
      tabelle(tabelleSeiten, ['Seite', 'Aufrufe', 'Anteil'], seiten.map(([p, n]) =>
        [name(p), zahlFormat.format(n), `${Math.round((n / gesamt) * 100)} %`]));
    }
    zeichneLinks();
  }

  function meldeLink(text, istFehler) {
    linkStatus.hidden = !text;
    linkStatus.textContent = text;
    linkStatus.classList.toggle('error', Boolean(istFehler));
  }

  function zeichneLinks() {
    if (!links) return;
    if (!links.links.length) {
      const leer = document.createElement('p');
      leer.textContent = 'Noch keine Links. Lege oben den ersten an.';
      tabelleLinks.replaceChildren(leer);
      return;
    }
    const heute = links.heute;
    const z = zeitraum();
    const von = z === 'alles' ? '0000-01-01' : tagPlus(heute, 1 - Number(z));
    const imZeitraum = new Map();
    const gesamt = new Map();
    for (const k of links.klicks) {
      gesamt.set(k.link_id, (gesamt.get(k.link_id) ?? 0) + k.klicks);
      if (k.tag >= von) imZeitraum.set(k.link_id, (imZeitraum.get(k.link_id) ?? 0) + k.klicks);
    }
    const table = document.createElement('table');
    const kopf = table.createTHead().insertRow();
    const spalte = z === 'alles' ? 'Klicks (alles)' : `Klicks (${z} Tage)`;
    for (const text of ['Name', 'Link', spalte, 'Klicks gesamt', '']) {
      const th = document.createElement('th'); th.textContent = text; kopf.append(th);
    }
    const body = table.createTBody();
    for (const link of links.links) {
      const url = LINK_BASIS + link.code;
      const row = body.insertRow();
      row.insertCell().textContent = link.name;
      const code = document.createElement('code');
      code.textContent = url.replace('https://', '');
      row.insertCell().append(code);
      row.insertCell().textContent = zahlFormat.format(imZeitraum.get(link.link_id) ?? 0);
      row.insertCell().textContent = zahlFormat.format(gesamt.get(link.link_id) ?? 0);
      const aktionen = row.insertCell();
      aktionen.className = 'link-aktionen';
      const kopieren = document.createElement('button');
      kopieren.type = 'button';
      kopieren.className = 'btn btn-outline-secondary btn-sm me-1';
      kopieren.textContent = 'Kopieren';
      kopieren.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(url); meldeLink(`Kopiert: ${url}`); }
        catch { meldeLink(`Kopieren nicht möglich – Link: ${url}`, true); }
      });
      const loeschen = document.createElement('button');
      loeschen.type = 'button';
      loeschen.className = 'btn btn-outline-secondary btn-sm';
      loeschen.textContent = 'Löschen';
      loeschen.addEventListener('click', () => void linkLoeschen(link));
      aktionen.append(kopieren, loeschen);
    }
    tabelleLinks.replaceChildren(table);
  }

  function linksGueltig(d) {
    const tag = (t) => typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t);
    const text = (t) => typeof t === 'string' && t.length > 0;
    return d?.version === 1 && tag(d.heute) && Array.isArray(d.links) && Array.isArray(d.klicks)
      && d.links.every((l) => text(l.link_id) && /^[a-z0-9-]{2,40}$/.test(l.code) && text(l.name) && /^https?:\/\//.test(l.ziel))
      && d.klicks.every((k) => text(k.link_id) && tag(k.tag) && Number.isInteger(k.klicks) && k.klicks >= 0);
  }

  async function linksLaden() {
    if (linksLaedt || document.hidden) return;
    linksLaedt = true;
    try {
      const res = await dashboardFetch('/website-links.json');
      const daten = await res.json();
      if (!res.ok) throw new Error(daten.error || String(res.status));
      if (!linksGueltig(daten)) throw new Error('Ungültige Link-Daten.');
      links = daten;
      zeichneLinks();
    } catch (fehler) {
      console.error('[Dashboard] Website-Links nicht geladen:', fehler);
      meldeLink(`Links nicht aktualisiert${links ? ' · bisheriger Stand bleibt angezeigt' : ''}: ${fehler.message}`, true);
    } finally { linksLaedt = false; }
  }

  async function sende(pfad, body) {
    const res = await dashboardFetch(pfad, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const daten = await res.json();
    if (!res.ok) throw new Error(daten?.error || String(res.status));
    return daten;
  }

  async function linkLoeschen(link) {
    if (beschaeftigt || !window.confirm(`Link „${link.name}“ löschen? Er führt danach ins Leere, die Klickzahlen gehen verloren.`)) return;
    beschaeftigt = true;
    try {
      await sende('/website-link-loeschen', { link_id: link.link_id });
      meldeLink(`„${link.name}“ gelöscht.`);
      await linksLaden();
    } catch (fehler) {
      meldeLink(`Löschen fehlgeschlagen: ${fehler.message}`, true);
    } finally { beschaeftigt = false; }
  }

  formular.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (beschaeftigt) return;
    const name = document.getElementById('link-name').value.trim();
    const code = document.getElementById('link-code').value.trim().toLowerCase();
    if (!name) { meldeLink('Bitte einen Namen angeben.', true); return; }
    if (code && !/^[a-z0-9-]{2,40}$/.test(code)) { meldeLink('Kürzel: 2–40 Zeichen, nur a–z, 0–9 und Bindestrich.', true); return; }
    beschaeftigt = true;
    const knopf = document.getElementById('link-anlegen');
    knopf.disabled = true;
    try {
      const neu = await sende('/website-link-anlegen', { name, ziel: LINK_ZIEL, code });
      formular.reset();
      meldeLink(`Erstellt: ${LINK_BASIS}${neu.code}`);
      await linksLaden();
    } catch (fehler) {
      meldeLink(`Link nicht erstellt: ${fehler.message}`, true);
    } finally { beschaeftigt = false; knopf.disabled = false; }
  });

  function gueltig(d) {
    const tag = (t) => typeof t === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t);
    return d?.version === 1 && tag(d.heute) && Array.isArray(d.zeilen)
      && d.zeilen.every((e) => tag(e.tag) && typeof e.pfad === 'string' && Number.isInteger(e.aufrufe) && e.aufrufe >= 0);
  }

  async function laden() {
    if (laedt || document.hidden) return;
    laedt = true;
    try {
      const res = await dashboardFetch('/website.json');
      const daten = await res.json();
      if (!res.ok) throw new Error(daten.error || String(res.status));
      if (!gueltig(daten)) throw new Error('Ungültige Website-Daten.');
      stand = daten;
      zeichne();
      status.classList.remove('error');
      status.title = daten.definition ?? '';
      status.textContent = `Stand: ${new Date(daten.geladen_am).toLocaleString('de-AT', { timeZone: 'Europe/Vienna' })}`
        + (daten.zeilen.length ? '' : ' · noch keine Aufrufe gezählt');
    } catch (fehler) {
      console.error('[Dashboard] Website nicht geladen:', fehler);
      status.classList.add('error');
      status.textContent = `Website-Aufrufe nicht aktualisiert${stand ? ' · bisheriger Stand bleibt angezeigt' : ''}: ${fehler.message}`;
    } finally { laedt = false; }
  }

  filter.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    filter.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b === btn);
      b.setAttribute('aria-pressed', String(b === btn));
    });
    zeichne();
    zeichneLinks();
  });
  window.addEventListener('dashboard-theme-geaendert', () => zeichne());
  window.addEventListener('dashboard-groessen-geaendert', () => chart?.resize());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { void laden(); void linksLaden(); } });
  setInterval(() => { void laden(); void linksLaden(); }, 60000);
  void laden();
  void linksLaden();
})();
