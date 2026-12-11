// Händler → Alle Händler (API 2): alle Händler alphabetisch mit Icon. Aufgeklappt oben Name, Icon (über die Domain) und
// Kategorie zum Korrigieren von KI-Fehlern, darunter kompakt, was wir je Händler sammeln.
// Daten aus dashboard_haendler, Ändern über dashboard_haendler_aendern
// (App-Repo: supabase/migrations/…73_dashboard_haendler.sql, …103_dashboard_haendler_bearbeiten.sql), nur Summen.
// Icons kommen von Googles Favicon-Dienst (icon_url); ohne Icon oder bei Ladefehler: das Pixel-Objekt der Kategorie
// wie in der App (kategorie-pixel.js), notfalls der Anfangsbuchstabe.
(function () {
  'use strict';
  if (window.DASHBOARD_KONFIG?.apiVersion !== 2) return;
  const $ = (id) => document.getElementById(id);
  const liste = $('haendler-liste');
  if (!liste) return;
  const status = $('haendler-status');
  const suche = $('haendler-suche');
  const leer = $('haendler-leer');

  const eur = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' });
  const zahl = new Intl.NumberFormat('de-DE');
  const datum = new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'medium' });
  const sortierung = new Intl.Collator('de', { sensitivity: 'base', numeric: true });
  const FARBE = /^#[0-9a-f]{3,8}$/i;
  let haendler = [];
  let kategorien = [];
  let laedt = false;

  function el(tag, klasse, text) {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // Domain wie in der Datenbank (dashboard_haendler_aendern): ohne https://, www. und Pfad.
  const bereinigeDomain = (wert) => wert.trim().toLowerCase().replace(/^[a-z]+:\/\//, '').replace(/^www\./, '').split('/')[0].split('?')[0];
  const faviconVon = (domain) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=256`;

  // Ohne Logo: Pixel-Objekt der Kategorie (wie HaendlerIcon → KategorieObjekt in der App).
  function ersatz(icon, b) {
    icon.style.background = '';
    if (typeof window.dashboardKategorieObjekt === 'function') {
      icon.classList.add('mit-objekt');
      icon.replaceChildren(window.dashboardKategorieObjekt(b.kategorie, b.groesse));
      return;
    }
    icon.classList.remove('mit-objekt');
    icon.replaceChildren(document.createTextNode((b.name.trim()[0] || '?').toUpperCase()));
    icon.style.background = FARBE.test(b.farbe ?? '') ? b.farbe : 'var(--akzent)';
  }

  // Icon in ein vorhandenes Element setzen (auch beim Aktualisieren nach dem Speichern).
  // b = { name, kategorie, farbe, url, groesse }
  function setzeIcon(icon, b) {
    icon.style.background = '';
    icon.classList.remove('mit-objekt');
    if (typeof b.url === 'string' && b.url.startsWith('https://')) {
      const img = document.createElement('img');
      img.alt = '';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.referrerPolicy = 'no-referrer';
      img.addEventListener('error', () => ersatz(icon, b), { once: true });
      img.src = b.url;
      icon.replaceChildren(img);
    } else {
      ersatz(icon, b);
    }
  }
  const iconDaten = (h, groesse) => ({ name: h.name, kategorie: h.kategorie, farbe: h.farbe, url: h.icon_url, groesse });

  function baueIcon(h, klasse = 'haendler-icon', groesse = 36) {
    const icon = el('span', klasse);
    icon.setAttribute('aria-hidden', 'true');
    setzeIcon(icon, iconDaten(h, groesse));
    return icon;
  }

  const tag = (iso) => (iso ? datum.format(new Date(iso)) : '–');
  const anzahlText = (n, eins, viele) => `${zahl.format(n)} ${n === 1 ? eins : viele}`;

  // ── Kompakte Daten ──────────────────────────────────────────────
  function zeile(titel, haupt, klein) {
    const box = el('div', 'haendler-kv');
    const dd = el('dd', '', haupt);
    if (klein) dd.append(el('small', '', klein));
    box.append(el('dt', '', titel), dd);
    return box;
  }

  function baueDaten(h) {
    const dl = el('dl', 'haendler-daten');
    const schluessel = h.schluessel_iban + h.schluessel_creditor + h.schluessel_zweck;
    dl.append(
      zeile('Transaktionen', zahl.format(h.ausgaenge + h.eingaenge),
        `${anzahlText(h.ausgaenge, 'Ausgang', 'Ausgänge')} · ${anzahlText(h.eingaenge, 'Eingang', 'Eingänge')}`),
      zeile('Ausgaben', eur.format(Math.abs(h.ausgaenge_summe)),
        h.ausgaenge ? `Ø ${eur.format(Math.abs(h.ausgaenge_summe) / h.ausgaenge)}` : undefined),
      zeile('Einnahmen', eur.format(h.eingaenge_summe), h.eingaenge ? `Ø ${eur.format(h.eingaenge_summe / h.eingaenge)}` : undefined),
      zeile('Nutzer', zahl.format(h.nutzer)),
      zeile('Erste / letzte Buchung', `${tag(h.erste)} – ${tag(h.letzte)}`),
      zeile('In der App anders zugeordnet', anzahlText(h.andere_kategorie, 'Ausgang', 'Ausgänge')),
      zeile('Erkennungsschlüssel', zahl.format(schluessel), `IBAN ${h.schluessel_iban} · Creditor ${h.schluessel_creditor} · Zweck ${h.schluessel_zweck}`),
      zeile('Forderungen', zahl.format(h.forderungen), 'mit angehängtem Ausgang'),
      zeile('Gelöschte Ausgänge', zahl.format(h.ausgaenge_geloescht)),
      zeile('Orte erfasst', zahl.format(h.orte), 'Map, Testphase'),
    );
    return dl;
  }

  // ── Bearbeiten: Name, Icon (über Domain), Kategorie ─────────────
  function baueBearbeiten(h, kopfTeile) {
    const form = el('form', 'haendler-bearbeiten');
    form.noValidate = true;
    const id = (teil) => `haendler-${teil}-${h.merchant_id}`;
    const vorschau = baueIcon(h, 'haendler-icon haendler-icon-gross', 56);

    const feld = (titel, eingabe, hinweis) => {
      const label = el('label', 'haendler-feld');
      label.htmlFor = eingabe.id;
      label.append(el('span', '', titel));
      if (hinweis) label.querySelector('span').append(el('small', '', ` ${hinweis}`));
      return [label, eingabe];
    };
    const nameEl = el('input', 'form-control');
    nameEl.id = id('name'); nameEl.type = 'text'; nameEl.maxLength = 100; nameEl.autocomplete = 'off';
    const kategorieEl = el('select', 'form-select');
    kategorieEl.id = id('kategorie');
    kategorieEl.append(...kategorien.map((k) => { const o = el('option', '', k.name); o.value = k.category_id; return o; }));
    const domainEl = el('input', 'form-control');
    domainEl.id = id('domain'); domainEl.type = 'text'; domainEl.maxLength = 253; domainEl.autocomplete = 'off';
    domainEl.placeholder = 'z. B. spar.at'; domainEl.inputMode = 'url'; domainEl.spellcheck = false;

    const hinweis = el('p', 'haendler-hinweis',
      'Neue Kategorie: bestehende Ausgänge mit der alten Kategorie werden mit umgestellt; in der App von Nutzern anders zugeordnete bleiben.');
    const statusEl = el('span', 'haendler-speicherstatus');
    statusEl.setAttribute('role', 'status');
    const zuruecksetzen = el('button', 'btn btn-outline-secondary btn-sm', 'Zurücksetzen');
    zuruecksetzen.type = 'button';
    const speichern = el('button', 'btn btn-primary btn-sm', 'Speichern');
    speichern.type = 'submit';
    const knoepfe = el('div', 'haendler-knoepfe');
    knoepfe.append(statusEl, zuruecksetzen, speichern);

    const felder = el('div', 'haendler-felder');
    felder.append(...feld('Name', nameEl), ...feld('Kategorie', kategorieEl), ...feld('Domain', domainEl, 'bestimmt das Icon'));
    const oben = el('div', 'haendler-bearbeiten-oben');
    oben.append(vorschau, felder);
    form.append(oben, hinweis, knoepfe);

    const fuelle = () => {
      nameEl.value = h.name;
      kategorieEl.value = h.category_id;
      domainEl.value = h.domain ?? '';
      setzeIcon(vorschau, iconDaten(h, 56));
      pruefeAenderung();
    };
    const geaendert = () => nameEl.value.trim() !== h.name || kategorieEl.value !== h.category_id
      || bereinigeDomain(domainEl.value) !== (h.domain ?? '');
    function pruefeAenderung() {
      const anders = geaendert();
      speichern.disabled = !anders;
      zuruecksetzen.disabled = !anders;
      if (anders) { statusEl.textContent = 'Ungespeicherte Änderungen'; statusEl.classList.remove('error'); }
    }
    // Vorschau: Logo der (neuen) Domain, ohne Domain das Objekt der gewählten Kategorie.
    const zeigeVorschau = () => {
      const d = bereinigeDomain(domainEl.value);
      const k = kategorien.find((x) => x.category_id === kategorieEl.value);
      setzeIcon(vorschau, { name: nameEl.value || h.name, kategorie: k?.name ?? h.kategorie, farbe: k?.farbe,
        url: d === (h.domain ?? '') ? h.icon_url : (d ? faviconVon(d) : null), groesse: 56 });
    };
    let vorschauTimer;
    domainEl.addEventListener('input', () => {
      pruefeAenderung();
      clearTimeout(vorschauTimer);
      vorschauTimer = setTimeout(zeigeVorschau, 400);
    });
    nameEl.addEventListener('input', pruefeAenderung);
    kategorieEl.addEventListener('change', () => { pruefeAenderung(); zeigeVorschau(); });
    zuruecksetzen.addEventListener('click', () => { fuelle(); statusEl.textContent = ''; });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!nameEl.value.trim()) { statusEl.textContent = 'Bitte einen Namen eingeben.'; statusEl.classList.add('error'); nameEl.focus(); return; }
      speichern.disabled = true;
      statusEl.classList.remove('error');
      statusEl.textContent = 'Speichert …';
      try {
        const res = await dashboardFetch('/haendler-aendern', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ merchant_id: h.merchant_id, name: nameEl.value.trim(), category_id: kategorieEl.value, domain: bereinigeDomain(domainEl.value) || null }),
        });
        const neu = await res.json();
        if (!res.ok) throw new Error(neu?.error || `Fehler ${res.status}`);
        Object.assign(h, { name: neu.name, category_id: neu.category_id, kategorie: neu.kategorie, farbe: neu.farbe, domain: neu.domain, icon_url: neu.icon_url });
        kopfTeile.aktualisiere();
        fuelle();
        statusEl.textContent = neu.ausgaenge_umgestellt
          ? `Gespeichert · ${anzahlText(neu.ausgaenge_umgestellt, 'Ausgang', 'Ausgänge')} auf „${neu.kategorie}“ umgestellt`
          : 'Gespeichert';
      } catch (fehler) {
        console.error('[Dashboard] Händler nicht gespeichert:', fehler);
        statusEl.classList.add('error');
        statusEl.textContent = `Nicht gespeichert: ${fehler.message}`;
        speichern.disabled = !geaendert();
      }
    });
    fuelle();
    statusEl.textContent = '';
    return form;
  }

  function baueEintrag(h) {
    const eintrag = el('div', 'haendler');
    eintrag.setAttribute('role', 'listitem');
    const kopf = el('button', 'haendler-kopf');
    kopf.type = 'button';
    kopf.setAttribute('aria-expanded', 'false');
    const detailId = `haendler-details-${h.merchant_id}`;
    kopf.setAttribute('aria-controls', detailId);
    const iconEl = baueIcon(h);
    const nameEl = el('span', 'haendler-name', h.name);
    const kategorieEl = el('span', 'haendler-kategorie', h.kategorie);
    const anzahlEl = el('span', 'haendler-anzahl', zahl.format(h.ausgaenge + h.eingaenge));
    anzahlEl.title = 'Transaktionen';
    const pfeil = el('i', 'ti ti-chevron-down haendler-pfeil');
    pfeil.setAttribute('aria-hidden', 'true');
    kopf.append(iconEl, nameEl, kategorieEl, anzahlEl, pfeil);
    const kopfTeile = {
      aktualisiere() {
        setzeIcon(iconEl, iconDaten(h, 36));
        nameEl.textContent = h.name;
        kategorieEl.textContent = h.kategorie;
      },
    };
    let details = null;
    kopf.addEventListener('click', () => {
      const offen = kopf.getAttribute('aria-expanded') !== 'true';
      kopf.setAttribute('aria-expanded', String(offen));
      if (offen && !details) {
        details = el('div', 'haendler-details');
        details.id = detailId;
        details.append(baueBearbeiten(h, kopfTeile), baueDaten(h));
        eintrag.append(details);
      }
      if (details) details.hidden = !offen;
    });
    eintrag.append(kopf);
    return eintrag;
  }

  const eintraege = new Map(); // merchant_id -> Element (bleibt beim Filtern erhalten, auch aufgeklappt)

  function zeige() {
    const begriff = suche.value.trim().toLocaleLowerCase('de');
    const passend = haendler.filter((h) => !begriff
      || [h.name, h.kategorie, h.domain].some((t) => (t || '').toLocaleLowerCase('de').includes(begriff)));
    liste.replaceChildren(...passend.map((h) => {
      if (!eintraege.has(h.merchant_id)) eintraege.set(h.merchant_id, baueEintrag(h));
      return eintraege.get(h.merchant_id);
    }));
    leer.hidden = passend.length > 0;
  }

  function gueltig(d) {
    const zahlOk = (h, k) => Number.isFinite(h[k]);
    return d?.version === 1 && Array.isArray(d.haendler) && Array.isArray(d.kategorien)
      && d.kategorien.every((k) => typeof k.category_id === 'string' && typeof k.name === 'string')
      && d.haendler.every((h) =>
        typeof h.merchant_id === 'string' && typeof h.name === 'string' && typeof h.kategorie === 'string' && typeof h.category_id === 'string'
        && ['ausgaenge', 'ausgaenge_summe', 'ausgaenge_geloescht', 'andere_kategorie', 'eingaenge', 'eingaenge_summe', 'nutzer',
          'schluessel_iban', 'schluessel_creditor', 'schluessel_zweck', 'forderungen', 'orte'].every((k) => zahlOk(h, k)));
  }

  async function laden() {
    if (laedt) return;
    laedt = true;
    try {
      const res = await dashboardFetch('/haendler.json');
      const daten = await res.json();
      if (!res.ok) throw new Error(daten.error || String(res.status));
      if (!gueltig(daten)) throw new Error('Ungültige Händlerdaten.');
      kategorien = daten.kategorien;
      haendler = [...daten.haendler].sort((a, b) => sortierung.compare(a.name, b.name));
      eintraege.clear();
      const zeit = new Date(daten.geladen_am).toLocaleString('de-AT', { timeZone: 'Europe/Vienna' });
      status.classList.remove('error');
      status.title = daten.definition ?? '';
      status.textContent = `${zahl.format(haendler.length)} Händler · Stand ${zeit} · Buchungen ohne Testkonten`;
      zeige();
    } catch (fehler) {
      console.error('[Dashboard] Händler nicht geladen:', fehler);
      status.classList.add('error');
      status.textContent = `Händler nicht geladen: ${fehler.message}`;
    } finally { laedt = false; }
  }

  liste.setAttribute('role', 'list');
  suche.addEventListener('input', zeige);
  void laden();
})();
