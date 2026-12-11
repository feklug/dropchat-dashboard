// Notizen (Overview, Strategie und Rechtlich → Notizen): je Bereich beliebig viele Seiten mit Titel
// und reinem Text, Reihenfolge frei wählbar. Daten über dashboardFetch (sitzung.js) aus dashboard_notiz*
// (App-Repo: supabase/migrations/…40_dashboard_notizen.sql, …57 Strategie, …71 Reihenfolge).
// Gespeichert wird nach einer kurzen Tipp-Pause, immer nur ein Aufruf gleichzeitig.
// Am Handy (≤ 720 px) sind Seitenliste und Editor zwei Ansichten (Klasse .ansicht-editor).
(function () {
  'use strict';

  const PAUSE_MS = 800;
  const REIHENFOLGE_PAUSE_MS = 400;
  const zeitFormat = new Intl.DateTimeFormat('de-AT', {
    timeZone: 'Europe/Vienna', dateStyle: 'medium', timeStyle: 'short',
  });

  async function rufe(pfad, body) {
    const res = await dashboardFetch(pfad, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const daten = await res.json();
    if (!res.ok) throw new Error(daten?.error || `Fehler ${res.status}`);
    return daten;
  }

  function el(tag, klasse, text) {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function knopf(klasse, html, label) {
    const k = el('button', klasse);
    k.type = 'button';
    k.innerHTML = html;
    if (label) { k.setAttribute('aria-label', label); k.title = label; }
    return k;
  }

  function merke(schluessel, wert) {
    try { localStorage.setItem(schluessel, wert); } catch { /* nur Komfort: zuletzt offene Seite */ }
  }
  function erinnere(schluessel) {
    try { return localStorage.getItem(schluessel); } catch { return null; }
  }

  // ── Fett ────────────────────────────────────────────────────────
  // In der Datenbank bleibt der Text reiner Text: fett = **so**, ein wörtliches * wird als \* gespeichert.
  // Der Editor zeigt das als <strong>; es wird nie HTML gespeichert oder per innerHTML eingesetzt.
  function textZuKnoten(text) {
    const frag = document.createDocumentFragment();
    let ziel = frag, puffer = '';
    const raus = () => {
      puffer.split('\n').forEach((zeile, i) => {
        if (i) ziel.append(document.createElement('br'));
        if (zeile) ziel.append(document.createTextNode(zeile));
      });
      puffer = '';
    };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '\\' && text[i + 1] === '*') { puffer += '*'; i++; continue; }
      if (c === '*' && text[i + 1] === '*') {
        raus();
        ziel = ziel === frag ? frag.appendChild(document.createElement('strong')) : frag;
        i++;
        continue;
      }
      puffer += c;
    }
    raus();
    // Ohne zusätzliches <br> zeigt der Browser eine leere letzte Zeile nicht an.
    if (text.endsWith('\n')) frag.append(document.createElement('br'));
    return frag;
  }

  const BLOCK = new Set(['DIV', 'P', 'LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'PRE']);
  function istFett(knoten) {
    if (knoten.nodeName === 'B' || knoten.nodeName === 'STRONG') return true;
    const gewicht = knoten.style?.fontWeight;
    return gewicht === 'bold' || gewicht === 'bolder' || Number(gewicht) >= 600;
  }

  function knotenZuText(wurzel) {
    let aus = '';
    let offen = false; // ** gerade geöffnet
    const schreibe = (text, fett) => {
      if (!text) return;
      if (fett !== offen) { aus += '**'; offen = fett; }
      aus += text;
    };
    const lauf = (knoten, fett) => {
      for (const k of knoten.childNodes) {
        if (k.nodeType === Node.TEXT_NODE) {
          schreibe(k.nodeValue.replace(/ /g, ' ').replace(/\*/g, '\\*'), fett);
        } else if (k.nodeName === 'BR') {
          aus += '\n';
        } else if (k.nodeType === Node.ELEMENT_NODE) {
          if (BLOCK.has(k.nodeName) && aus && !aus.endsWith('\n')) aus += '\n';
          lauf(k, fett || istFett(k));
        }
      }
    };
    lauf(wurzel, false);
    if (offen) aus += '**';
    // Ein <br> ganz am Ende ist nur der Platzhalter für die leere letzte Zeile.
    let letzter = wurzel.lastChild;
    while (letzter && letzter.lastChild && letzter.nodeName !== 'BR') letzter = letzter.lastChild;
    if (letzter?.nodeName === 'BR') aus = aus.replace(/\n(\*\*)?$/, '$1');
    return aus;
  }
  window.dashboardNotizFormat = { textZuKnoten, knotenZuText };

  const offeneBereiche = new Set(); // Bereiche mit noch nicht gespeicherten Änderungen

  function baueNotizen(wurzel) {
    const bereich = wurzel.dataset.notizenBereich;
    const merkSchluessel = `dashboard-notiz-offen-${bereich}`;
    let seiten = [];
    let aktivId = null;
    let timer = null;
    let kette = Promise.resolve();
    let ungespeichert = false;
    let sortieren = false;
    let reihenTimer = null;
    let reihenKette = Promise.resolve();

    // ── Aufbau ──────────────────────────────────────────────────────
    const liste = el('div', 'notiz-liste');
    const listenKopf = el('div', 'notiz-listen-kopf');
    const neuKnopf = knopf('btn btn-outline-primary btn-sm', '<i class="ti ti-plus me-1" aria-hidden="true"></i>Neue Seite');
    const sortierKnopf = knopf('btn btn-ghost-secondary btn-sm notiz-sortieren', '');
    sortierKnopf.setAttribute('aria-pressed', 'false');
    listenKopf.append(neuKnopf, sortierKnopf);
    const seitenEl = el('div', 'notiz-seiten');
    seitenEl.setAttribute('role', 'list');
    const listenStatus = el('p', 'notiz-status notiz-listen-status');
    listenStatus.setAttribute('aria-live', 'polite');
    liste.append(listenKopf, seitenEl, listenStatus);

    const editor = el('div', 'notiz-editor');
    const editorKopf = el('div', 'notiz-editor-kopf');
    const zurueckKnopf = knopf('btn btn-ghost-secondary btn-sm notiz-zurueck', '<i class="ti ti-chevron-left me-1" aria-hidden="true"></i>Alle Seiten');
    const statusEl = el('span', 'notiz-status');
    statusEl.setAttribute('aria-live', 'polite');
    editorKopf.append(zurueckKnopf, statusEl);
    const titelEl = el('input', 'notiz-titel');
    titelEl.type = 'text';
    titelEl.maxLength = 200;
    titelEl.placeholder = 'Titel';
    titelEl.setAttribute('aria-label', 'Titel');
    titelEl.enterKeyHint = 'next';
    const werkzeug = el('div', 'notiz-werkzeug');
    werkzeug.setAttribute('role', 'toolbar');
    werkzeug.setAttribute('aria-label', 'Formatierung');
    const fettKnopf = knopf('notiz-format', '<i class="ti ti-bold" aria-hidden="true"></i>', 'Fett (⌘B / Strg+B)');
    fettKnopf.setAttribute('aria-pressed', 'false');
    werkzeug.append(fettKnopf);
    const textEl = el('div', 'notiz-text');
    textEl.contentEditable = 'true';
    textEl.setAttribute('role', 'textbox');
    textEl.setAttribute('aria-multiline', 'true');
    textEl.setAttribute('aria-label', 'Text');
    textEl.dataset.platzhalter = 'Text …';
    textEl.spellcheck = true;
    const textWert = () => knotenZuText(textEl);
    const fuss = el('div', 'notiz-fuss');
    const neuLadenKnopf = knopf('btn btn-outline-secondary btn-sm', 'Neu laden');
    neuLadenKnopf.hidden = true;
    const loeschKnopf = knopf('btn btn-outline-danger btn-sm', '<i class="ti ti-trash me-1" aria-hidden="true"></i>Seite löschen');
    fuss.append(neuLadenKnopf, loeschKnopf);
    editor.append(editorKopf, titelEl, werkzeug, textEl, fuss);

    const leerEl = el('p', 'notiz-leer', 'Lade Notizen …');
    liste.append(leerEl);
    wurzel.replaceChildren(liste, editor);
    editor.hidden = true;

    // ── Anzeige ─────────────────────────────────────────────────────
    const aktiveSeite = () => seiten.find((s) => s.seite_id === aktivId) ?? null;

    function setzeStatus(text, fehler = false) {
      statusEl.textContent = text;
      statusEl.classList.toggle('error', fehler);
      neuLadenKnopf.hidden = !fehler;
    }

    function setzeListenStatus(text, fehler = false) {
      listenStatus.textContent = text;
      listenStatus.classList.toggle('error', fehler);
    }

    function gespeichertText(seite) {
      const wann = zeitFormat.format(new Date(seite.geaendert_am));
      return seite.geaendert_von ? `Gespeichert ${wann} · ${seite.geaendert_von}` : `Gespeichert ${wann}`;
    }

    // Handy: Liste oder Editor. Am Desktop sind beide sichtbar, die Klasse ist dort ohne Wirkung.
    function zeigeAnsicht(ansicht) {
      wurzel.classList.toggle('ansicht-editor', ansicht === 'editor');
    }

    function titelVon(seite) {
      return (seite.seite_id === aktivId ? titelEl.value : seite.titel).trim();
    }

    function zeigeListe() {
      wurzel.classList.toggle('sortieren', sortieren);
      sortierKnopf.innerHTML = sortieren
        ? '<i class="ti ti-check me-1" aria-hidden="true"></i>Fertig'
        : '<i class="ti ti-arrows-sort me-1" aria-hidden="true"></i>Sortieren';
      sortierKnopf.setAttribute('aria-pressed', String(sortieren));
      sortierKnopf.hidden = seiten.length < 2;
      seitenEl.replaceChildren(...seiten.map((seite, i) => {
        const aktiv = seite.seite_id === aktivId;
        const titel = titelVon(seite);
        const zeile = el('div', 'notiz-zeile');
        zeile.setAttribute('role', 'listitem');
        const seiteKnopf = knopf('notiz-seite', '');
        seiteKnopf.textContent = titel || 'Ohne Titel';
        seiteKnopf.classList.toggle('active', aktiv);
        seiteKnopf.classList.toggle('ohne-titel', !titel);
        if (aktiv) seiteKnopf.setAttribute('aria-current', 'page');
        seiteKnopf.addEventListener('click', () => oeffne(seite.seite_id));
        zeile.append(seiteKnopf);
        if (sortieren) {
          const name = titel || 'Ohne Titel';
          const hoch = knopf('notiz-schieben', '<i class="ti ti-arrow-up" aria-hidden="true"></i>', `„${name}“ nach oben`);
          const runter = knopf('notiz-schieben', '<i class="ti ti-arrow-down" aria-hidden="true"></i>', `„${name}“ nach unten`);
          hoch.disabled = i === 0;
          runter.disabled = i === seiten.length - 1;
          hoch.addEventListener('click', () => verschiebe(i, -1, 'hoch'));
          runter.addEventListener('click', () => verschiebe(i, 1, 'runter'));
          zeile.append(hoch, runter);
        }
        return zeile;
      }));
    }

    function zeigeEditor() {
      const seite = aktiveSeite();
      editor.hidden = !seite;
      leerEl.hidden = seiten.length > 0;
      leerEl.textContent = 'Noch keine Seite. Mit „Neue Seite“ legst du die erste an.';
      if (!seite) { zeigeAnsicht('liste'); return; }
      titelEl.value = seite.titel;
      textEl.replaceChildren(textZuKnoten(seite.inhalt));
      setzeStatus(gespeichertText(seite));
    }

    function setzeUngespeichert(wert) {
      ungespeichert = wert;
      if (wert) offeneBereiche.add(bereich);
      else offeneBereiche.delete(bereich);
    }

    // ── Speichern ───────────────────────────────────────────────────
    // Hängt einen Speicher-Aufruf an die Kette; der Stand (geaendert_am) wird
    // erst gelesen, wenn der vorige Aufruf fertig ist.
    function speichern() {
      clearTimeout(timer);
      timer = null;
      const seite = aktiveSeite();
      if (!ungespeichert || !seite) return kette;
      const werte = { seite_id: seite.seite_id, titel: titelEl.value, inhalt: textWert() };
      setzeUngespeichert(false);
      setzeStatus('Speichert …');
      kette = kette.then(async () => {
        try {
          const neu = await rufe('/notiz-speichern', { ...werte, stand: seite.geaendert_am });
          Object.assign(seite, neu);
          if (seite.seite_id === aktivId && !ungespeichert && !timer) setzeStatus(gespeichertText(seite));
        } catch (fehler) {
          console.error(`[Notizen] Speichern (${bereich}) fehlgeschlagen:`, fehler);
          setzeUngespeichert(true);
          setzeStatus(`Nicht gespeichert: ${fehler.message}`, true);
          throw fehler;
        }
      });
      // Die Kette selbst bleibt nach einem Fehler benutzbar.
      const ergebnis = kette;
      kette = kette.catch(() => {});
      return ergebnis;
    }

    function beimTippen() {
      setzeUngespeichert(true);
      setzeStatus('Ungespeicherte Änderungen');
      clearTimeout(timer);
      timer = setTimeout(() => { speichern().catch(() => {}); }, PAUSE_MS);
    }

    // Vor dem Wechseln: offene Änderungen sichern. Klappt das nicht, bleibt die Seite offen.
    async function sichern() {
      try {
        await speichern();
        return true;
      } catch {
        return false;
      }
    }

    // ── Reihenfolge ─────────────────────────────────────────────────
    // Sofort anzeigen, nach kurzer Pause die ganze Liste speichern (mehrere Klicks = ein Aufruf).
    function verschiebe(i, richtung, fokus) {
      const j = i + richtung;
      if (j < 0 || j >= seiten.length) return;
      [seiten[i], seiten[j]] = [seiten[j], seiten[i]];
      zeigeListe();
      // Fokus bleibt auf dem Pfeil der verschobenen Seite (Tastatur).
      const pfeile = seitenEl.children[j]?.querySelectorAll('.notiz-schieben');
      const ziel = fokus === 'hoch' ? pfeile?.[0] : pfeile?.[1];
      (ziel && !ziel.disabled ? ziel : seitenEl.children[j]?.querySelector('.notiz-seite'))?.focus();
      setzeListenStatus('Reihenfolge wird gespeichert …');
      clearTimeout(reihenTimer);
      reihenTimer = setTimeout(speichereReihenfolge, REIHENFOLGE_PAUSE_MS);
    }

    function speichereReihenfolge() {
      reihenTimer = null;
      const ids = seiten.map((s) => s.seite_id);
      reihenKette = reihenKette.then(async () => {
        try {
          await rufe('/notiz-reihenfolge', { bereich, seiten: ids });
          if (!reihenTimer) setzeListenStatus('Reihenfolge gespeichert');
        } catch (fehler) {
          console.error(`[Notizen] Reihenfolge (${bereich}) fehlgeschlagen:`, fehler);
          setzeListenStatus(`Reihenfolge nicht gespeichert: ${fehler.message}`, true);
        }
      });
      return reihenKette;
    }

    // ── Aktionen ────────────────────────────────────────────────────
    async function oeffne(seiteId) {
      if (seiteId === aktivId) { zeigeAnsicht('editor'); return; }
      if (!(await sichern())) return;
      aktivId = seiteId;
      merke(merkSchluessel, seiteId);
      zeigeEditor();
      zeigeListe();
      zeigeAnsicht('editor');
    }

    async function zurueckZurListe() {
      await sichern();
      zeigeListe();
      zeigeAnsicht('liste');
    }

    async function neueSeite() {
      if (!(await sichern())) return;
      neuKnopf.disabled = true;
      try {
        const seite = await rufe('/notiz-anlegen', { bereich });
        seiten.push(seite);
        aktivId = seite.seite_id;
        merke(merkSchluessel, aktivId);
        sortieren = false;
        zeigeEditor();
        zeigeListe();
        zeigeAnsicht('editor');
        titelEl.focus();
      } catch (fehler) {
        console.error(`[Notizen] Anlegen (${bereich}) fehlgeschlagen:`, fehler);
        setzeListenStatus(`Seite nicht angelegt: ${fehler.message}`, true);
      } finally {
        neuKnopf.disabled = false;
      }
    }

    async function loescheSeite() {
      const seite = aktiveSeite();
      if (!seite) return;
      const titel = titelEl.value.trim() || 'Ohne Titel';
      if (!window.confirm(`Seite „${titel}“ löschen? Das lässt sich hier nicht rückgängig machen.`)) return;
      clearTimeout(timer);
      timer = null;
      setzeUngespeichert(false);
      await kette;
      loeschKnopf.disabled = true;
      try {
        await rufe('/notiz-loeschen', { seite_id: seite.seite_id });
        seiten = seiten.filter((s) => s !== seite);
        aktivId = seiten[0]?.seite_id ?? null;
        zeigeEditor();
        zeigeListe();
        zeigeAnsicht('liste');
      } catch (fehler) {
        console.error(`[Notizen] Löschen (${bereich}) fehlgeschlagen:`, fehler);
        setzeStatus(`Nicht gelöscht: ${fehler.message}`, true);
      } finally {
        loeschKnopf.disabled = false;
      }
    }

    async function lade() {
      clearTimeout(reihenTimer);
      reihenTimer = null;
      await reihenKette;
      try {
        seiten = await rufe('/notizen', { bereich });
      } catch (fehler) {
        console.error(`[Notizen] Laden (${bereich}) fehlgeschlagen:`, fehler);
        leerEl.hidden = false;
        leerEl.textContent = `Notizen nicht geladen: ${fehler.message}`;
        return;
      }
      const gemerkt = erinnere(merkSchluessel);
      aktivId = seiten.some((s) => s.seite_id === gemerkt) ? gemerkt : seiten[0]?.seite_id ?? null;
      setzeUngespeichert(false);
      setzeListenStatus('');
      zeigeEditor();
      zeigeListe();
    }

    neuKnopf.addEventListener('click', neueSeite);
    sortierKnopf.addEventListener('click', () => { sortieren = !sortieren; zeigeListe(); });
    zurueckKnopf.addEventListener('click', zurueckZurListe);
    loeschKnopf.addEventListener('click', loescheSeite);
    neuLadenKnopf.addEventListener('click', () => {
      if (ungespeichert && !window.confirm('Neu laden? Deine nicht gespeicherten Änderungen auf dieser Seite gehen verloren.')) return;
      clearTimeout(timer);
      timer = null;
      void lade();
    });
    titelEl.addEventListener('input', () => { beimTippen(); zeigeListe(); });
    titelEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); textEl.focus(); }
    });
    textEl.addEventListener('input', () => {
      if (textEl.childNodes.length === 1 && textEl.firstChild.nodeName === 'BR') textEl.replaceChildren(); // Platzhalter zeigen
      beimTippen();
    });
    // Enter = Zeilenumbruch (<br>) statt neuer <div>; Einfügen und Ziehen nur als reiner Text.
    textEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); document.execCommand('insertLineBreak'); }
    });
    const nurText = (e, daten) => {
      const text = daten?.getData('text/plain');
      if (text === undefined) return;
      e.preventDefault();
      document.execCommand('insertText', false, text.replace(/\r\n?/g, '\n'));
    };
    textEl.addEventListener('paste', (e) => nurText(e, e.clipboardData));
    textEl.addEventListener('drop', (e) => { if (e.dataTransfer?.types?.includes('text/plain')) nurText(e, e.dataTransfer); });
    // Fett: Knopf behält die Markierung (pointerdown), ⌘B/Strg+B macht der Browser selbst.
    fettKnopf.addEventListener('pointerdown', (e) => e.preventDefault());
    fettKnopf.addEventListener('click', () => {
      if (document.activeElement !== textEl) textEl.focus();
      document.execCommand('bold');
      zeigeFettStatus();
    });
    function zeigeFettStatus() {
      const sel = document.getSelection();
      const drin = sel?.anchorNode && textEl.contains(sel.anchorNode);
      let an = false;
      try { an = drin && document.queryCommandState('bold'); } catch { an = false; }
      fettKnopf.setAttribute('aria-pressed', String(Boolean(an)));
      fettKnopf.classList.toggle('active', Boolean(an));
    }
    document.addEventListener('selectionchange', zeigeFettStatus);
    titelEl.addEventListener('blur', () => { speichern().catch(() => {}); });
    textEl.addEventListener('blur', () => { speichern().catch(() => {}); });

    void lade();
  }

  document.querySelectorAll('[data-notizen-bereich]').forEach(baueNotizen);

  // Nicht gespeicherte Änderungen: Browser fragt vor dem Verlassen nach.
  window.addEventListener('beforeunload', (e) => {
    if (offeneBereiche.size > 0) e.preventDefault();
  });
})();
