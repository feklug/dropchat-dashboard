// Dokumente (Overview → Dokumente): Dateien hochladen, ansehen (Text), herunterladen, löschen.
// Daten über window.dashboardDokumente (sitzung.js), Bucket dashboard-dokumente
// (App-Repo: supabase/migrations/…56_dashboard_dokumente.sql). Immer nur eine Aktion gleichzeitig.
(function () {
  'use strict';

  const bereich = document.getElementById('dokumente-bereich');
  if (!bereich) return;
  const statusEl = document.getElementById('dokumente-status');
  const listeEl = document.getElementById('dokumente-liste');
  const leerEl = document.getElementById('dokumente-leer');
  const eingabe = document.getElementById('dokumente-datei');
  const hochladenKnopf = document.getElementById('dokumente-hochladen');
  const ansicht = document.getElementById('dokument-ansicht');

  const MAX_BYTES = 20 * 1024 * 1024; // wie file_size_limit des Buckets
  const TEXT = /\.(md|markdown|txt|csv|json|sql|log)$/i;
  const zeitFormat = new Intl.DateTimeFormat('de-AT', { timeZone: 'Europe/Vienna', dateStyle: 'medium', timeStyle: 'short' });
  let dokumente = [];
  let beschaeftigt = false;

  const api = () => {
    if (!window.dashboardDokumente) throw new Error('Speicher nicht verbunden.');
    return window.dashboardDokumente;
  };

  // Storage erlaubt nur einfache Zeichen; Umlaute werden umschrieben, Ordner gibt es nicht.
  function dateiname(name) {
    const ersatz = { ä: 'ae', ö: 'oe', ü: 'ue', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue', ß: 'ss' };
    return name.normalize('NFC').replace(/[äöüÄÖÜß]/g, (z) => ersatz[z])
      .replace(/[^A-Za-z0-9._ ()-]/g, '_').replace(/^[. ]+/, '').slice(0, 150) || 'Dokument';
  }

  function groesse(bytes) {
    if (!Number.isFinite(bytes)) return '–';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString('de-AT', { maximumFractionDigits: 1 })} KB`;
    return `${(bytes / 1024 / 1024).toLocaleString('de-AT', { maximumFractionDigits: 1 })} MB`;
  }

  function el(tag, klasse, text) {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function status(text, fehler = false) {
    statusEl.textContent = text;
    statusEl.classList.toggle('error', fehler);
  }

  function setzeBeschaeftigt(an) {
    beschaeftigt = an;
    hochladenKnopf.disabled = an;
    listeEl.querySelectorAll('button').forEach((b) => { b.disabled = an; });
  }

  // Eine Aktion zur Zeit; Fehler werden geloggt und angezeigt, nie verschluckt.
  async function aktion(wasText, ausfuehren) {
    if (beschaeftigt) return;
    setzeBeschaeftigt(true);
    try {
      await ausfuehren();
    } catch (fehler) {
      console.error(`[Dokumente] ${wasText} fehlgeschlagen:`, fehler);
      status(`${wasText} fehlgeschlagen: ${fehler.message}`, true);
    } finally {
      setzeBeschaeftigt(false);
    }
  }

  function zeigeListe() {
    listeEl.replaceChildren(...dokumente.map((d) => {
      const zeile = el('div', 'dokument');
      const kachel = el('span', 'dokument-kachel');
      kachel.append(el('i', `ti ${TEXT.test(d.name) ? 'ti-file-text' : 'ti-file'}`));
      kachel.firstChild.setAttribute('aria-hidden', 'true');
      const text = el('div', 'dokument-text');
      const zeit = d.updated_at || d.created_at;
      text.append(el('div', 'dokument-name', d.name),
        el('div', 'dokument-info', `${groesse(d.metadata?.size)} · ${zeit ? zeitFormat.format(new Date(zeit)) : '–'}`));
      const knoepfe = el('div', 'dokument-aktionen');
      const knopf = (titel, klasse, beiKlick) => {
        const b = el('button', `btn btn-outline-secondary btn-sm ${klasse}`, titel);
        b.type = 'button';
        b.addEventListener('click', beiKlick);
        knoepfe.append(b);
      };
      if (TEXT.test(d.name)) knopf('Ansehen', 'ansehen', () => void ansehen(d.name));
      knopf('Herunterladen', 'herunterladen', () => void herunterladen(d.name));
      knopf('Löschen', 'loeschen', () => void loeschen(d.name));
      zeile.append(kachel, text, knoepfe);
      return zeile;
    }));
    listeEl.hidden = dokumente.length === 0;
    leerEl.hidden = dokumente.length > 0;
  }

  async function lade() {
    // Ohne Ordner liefert list() nur Dateien; Platzhalter (".emptyFolderPlaceholder") ausblenden.
    dokumente = (await api().liste()).filter((d) => d.id && !d.name.startsWith('.'));
    zeigeListe();
    status(dokumente.length === 1 ? '1 Dokument' : `${dokumente.length} Dokumente`);
  }

  function hochladen(dateien) {
    return aktion('Hochladen', async () => {
      const fehler = [];
      let fertig = 0;
      for (const datei of dateien) {
        const name = dateiname(datei.name);
        if (datei.size > MAX_BYTES) { fehler.push(`${name}: größer als 20 MB`); continue; }
        const ersetzen = dokumente.some((d) => d.name === name);
        if (ersetzen && !window.confirm(`„${name}“ gibt es schon. Ersetzen?`)) continue;
        const typ = datei.type || (TEXT.test(name) ? 'text/plain;charset=utf-8' : 'application/octet-stream');
        status(`Lade „${name}“ hoch…`);
        try {
          await api().hochladen(name, datei, typ, ersetzen);
          fertig++;
        } catch (f) {
          console.error(`[Dokumente] Hochladen von ${name} fehlgeschlagen:`, f);
          fehler.push(`${name}: ${f.status === 409 ? 'gibt es schon (Liste neu laden)' : f.message}`);
        }
      }
      await lade();
      if (fehler.length) status(`Nicht hochgeladen – ${fehler.join(' · ')}`, true);
      else if (fertig) status(fertig === 1 ? '1 Dokument hochgeladen' : `${fertig} Dokumente hochgeladen`);
    });
  }

  function ansehen(name) {
    return aktion('Öffnen', async () => {
      const text = await (await api().laden(name)).text();
      document.getElementById('dokument-ansicht-titel').textContent = name;
      document.getElementById('dokument-ansicht-text').textContent = text;
      ansicht.hidden = false;
      ansicht.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    });
  }

  function herunterladen(name) {
    return aktion('Herunterladen', async () => {
      const url = URL.createObjectURL(await api().laden(name));
      const link = el('a');
      link.href = url;
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
  }

  function loeschen(name) {
    if (beschaeftigt || !window.confirm(`„${name}“ löschen? Das lässt sich nicht rückgängig machen.`)) return;
    return aktion('Löschen', async () => {
      const geloescht = await api().loeschen(name);
      // Ohne Recht meldet Storage keinen Fehler, sondern löscht einfach nichts.
      if (!geloescht?.length) throw new Error('Datei wurde nicht gelöscht.');
      if (document.getElementById('dokument-ansicht-titel').textContent === name) ansicht.hidden = true;
      await lade();
      status(`„${name}“ gelöscht`);
    });
  }

  hochladenKnopf.addEventListener('click', () => eingabe.click());
  eingabe.addEventListener('change', () => {
    const dateien = [...eingabe.files];
    eingabe.value = '';
    if (dateien.length) void hochladen(dateien);
  });
  document.getElementById('dokument-ansicht-zu').addEventListener('click', () => { ansicht.hidden = true; });

  // Dateien auf die Seite ziehen.
  bereich.addEventListener('dragover', (e) => {
    if (![...(e.dataTransfer?.types ?? [])].includes('Files')) return;
    e.preventDefault();
    bereich.classList.add('ziehen');
  });
  bereich.addEventListener('dragleave', (e) => {
    if (!bereich.contains(e.relatedTarget)) bereich.classList.remove('ziehen');
  });
  bereich.addEventListener('drop', (e) => {
    e.preventDefault();
    bereich.classList.remove('ziehen');
    const dateien = [...(e.dataTransfer?.files ?? [])];
    if (dateien.length) void hochladen(dateien);
  });

  void aktion('Laden', lade);
})();
