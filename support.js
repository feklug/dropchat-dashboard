// App-Dev-API: Support/Meldungen laden unabhängig von Metriken und Nutzerliste.
(function () {
  'use strict';
  if (window.DASHBOARD_KONFIG?.apiVersion !== 2) return;

  const bereiche = {
    support_anfrage: { statusId: 'support-data-status', titel: 'Supportanfragen', prefix: 'support' },
    meldung: { statusId: 'meldungen-data-status', titel: 'Meldungen', prefix: 'meldungen' },
  };
  for (const b of Object.values(bereiche)) Object.assign(b, {
    eintraege: [], cursor: null, geladen: false, laedt: false, arbeitet: false, offen: 0, nachArt: {}, gesamt: 0,
  });

  async function rufe(pfad, body) {
    const res = await dashboardFetch(pfad, { method: 'POST', body: JSON.stringify(body) });
    const daten = await res.json();
    if (!res.ok) throw new Error(daten.error || `Fehler ${res.status}`);
    return daten;
  }

  function zaehler(id, n, bekannt) {
    const el = document.getElementById(id);
    el.hidden = !bekannt || n === 0;
    el.textContent = bekannt ? String(n) : '–';
    el.title = bekannt ? `${n} noch nicht bearbeitet` : 'Datenstand noch nicht verfügbar';
  }

  function zeigeZaehler() {
    const s = bereiche.support_anfrage, m = bereiche.meldung;
    for (const art of ['problem', 'hilfe', 'feedback']) zaehler(`support-offen-${art}`, s.nachArt[art] || 0, s.geladen);
    zaehler('support-offen', s.offen, s.geladen);
    zaehler('support-offen-meldungen', m.offen, m.geladen);
    zaehler('meldungen-offen', m.offen, m.geladen);
    zaehler('betrieb-offen', s.offen + m.offen, s.geladen && m.geladen);
  }

  function controls(b) {
    b.neu.disabled = b.mehr.disabled = b.laedt || b.arbeitet;
    b.mehr.hidden = !b.cursor;
    document.querySelectorAll(`[data-dashboard-sheet="${b.prefix === 'support' ? 'support' : 'meldungen'}"] .bearbeitet-btn`).forEach((button) => {
      button.disabled = b.laedt || b.arbeitet;
    });
  }

  async function markieren(quelle, eintrag, button) {
    const b = bereiche[quelle];
    if (b.laedt || b.arbeitet) return;
    b.arbeitet = true;
    button.disabled = true;
    button.textContent = 'Speichere…';
    controls(b);
    try {
      const daten = await rufe('/markiere-bearbeitet', { quelle, eintragId: eintrag.eintrag_id });
      if (!daten.bearbeitet_am) throw new Error('Bearbeitungsdatum fehlt.');
      if (!eintrag.bearbeitet_am) {
        b.offen = Math.max(0, b.offen - 1);
        if (eintrag.art) b.nachArt[eintrag.art] = Math.max(0, (b.nachArt[eintrag.art] || 0) - 1);
      }
      eintrag.bearbeitet_am = daten.bearbeitet_am;
      zeichne(quelle);
    } catch (fehler) {
      button.disabled = false;
      button.textContent = 'Erneut als bearbeitet markieren';
      const status = document.getElementById(b.statusId);
      status.classList.add('error');
      status.textContent = `Bearbeiten fehlgeschlagen: ${fehler.message}`;
    } finally {
      b.arbeitet = false;
      controls(b);
    }
  }

  function karte(quelle, e) {
    const div = document.createElement('div');
    div.className = 'card support-eintrag';
    const kopf = document.createElement('div');
    kopf.className = 'card-header support-eintrag-kopf';
    const wer = document.createElement('span');
    wer.className = 'text-muted';
    wer.textContent = `person_id: ${e.person_id || 'ohne Konto'}${e.email ? ` · ${e.email}` : ''}`;
    const zeit = document.createElement('span');
    zeit.className = 'badge bg-secondary-lt';
    zeit.textContent = formatiereSupportZeit(e.zeit);
    kopf.append(wer, zeit);
    const text = document.createElement('div');
    text.className = 'card-body support-eintrag-text';
    text.textContent = quelle === 'support_anfrage' ? e.text || '(kein Text)' : `Gemeldetes Objekt: ${e.objekt_typ || '–'} (${e.objekt_id || '–'})`;
    div.append(kopf, text);
    if (e.bearbeitet_am) {
      div.classList.add('ist-bearbeitet');
      div.append(baueBearbeitetBadge(e.bearbeitet_am));
    } else {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-outline-primary btn-sm bearbeitet-btn';
      button.textContent = 'Als bearbeitet markieren';
      button.addEventListener('click', () => void markieren(quelle, e, button));
      div.append(button);
    }
    return div;
  }

  function zeichne(quelle) {
    const b = bereiche[quelle];
    const listen = quelle === 'support_anfrage'
      ? ['problem', 'hilfe', 'feedback'].map((art) => [art, b.eintraege.filter((e) => e.art === art)])
      : [['meldungen', b.eintraege]];
    for (const [art, liste] of listen) {
      const container = document.getElementById(`support-liste-${art}`);
      container.replaceChildren(...liste.map((e) => karte(quelle, e)));
      if (!liste.length) {
        const leer = document.createElement('p');
        leer.className = 'support-leer';
        leer.textContent = b.cursor ? 'In den bisher geladenen Einträgen keine Anfragen dieser Art. Weitere Einträge können nachgeladen werden.' : 'Keine Einträge.';
        container.append(leer);
      }
    }
    const status = document.getElementById(b.statusId);
    status.classList.remove('error');
    status.textContent = `${b.eintraege.length} von ${b.gesamt} ${b.titel} geladen · ${b.offen} offen`;
    zeigeZaehler();
    controls(b);
  }

  async function laden(quelle, anhaengen = false) {
    const b = bereiche[quelle];
    if (b.laedt || b.arbeitet) return;
    b.laedt = true;
    controls(b);
    const status = document.getElementById(b.statusId);
    status.classList.remove('error');
    status.textContent = `Lade ${b.titel}…`;
    try {
      const daten = await rufe('/anfragen', {
        p_quelle: quelle, p_limit: 100,
        p_vor: anhaengen ? b.cursor?.zeit : null, p_vor_id: anhaengen ? b.cursor?.id : null,
      });
      if (!Array.isArray(daten.eintraege) || !Number.isInteger(daten.gesamt) || !Number.isInteger(daten.offen)
        || (quelle === 'support_anfrage' && (!daten.offen_nach_art || typeof daten.offen_nach_art !== 'object'))) throw new Error('Ungültige Anfragenliste.');
      b.eintraege = anhaengen
        ? [...new Map([...b.eintraege, ...daten.eintraege].map((e) => [e.eintrag_id, e])).values()]
        : daten.eintraege;
      b.cursor = daten.naechster_cursor;
      b.gesamt = daten.gesamt;
      b.offen = daten.offen;
      b.nachArt = daten.offen_nach_art || {};
      b.geladen = true;
      zeichne(quelle);
    } catch (fehler) {
      status.classList.add('error');
      status.textContent = `Laden fehlgeschlagen${b.geladen ? ' · bisherige Einträge bleiben angezeigt' : ''}: ${fehler.message}`;
    } finally {
      b.laedt = false;
      controls(b);
    }
  }

  for (const [quelle, b] of Object.entries(bereiche)) {
    const zeile = document.createElement('div');
    zeile.className = 'control-row';
    for (const [name, titel] of [['neu', 'Neu laden'], ['mehr', 'Weitere laden']]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.id = `${b.prefix}-${name}`;
      button.className = 'btn btn-outline-primary btn-sm';
      button.textContent = titel;
      button.addEventListener('click', () => void laden(quelle, name === 'mehr'));
      b[name] = button;
      zeile.append(button);
    }
    document.getElementById(b.statusId).after(zeile);
    void laden(quelle);
  }
})();
