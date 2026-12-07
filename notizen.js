// Notizen (Overview → Aufgaben & Notizen, Strategie → Ideen, Rechtlich → Notizen): je Bereich beliebig
// viele Seiten mit Titel und reinem Text. Daten über dashboardFetch (sitzung.js) aus
// dashboard_notiz* (App-Repo: supabase/migrations/…40_dashboard_notizen.sql, …57 Strategie).
// Gespeichert wird nach einer kurzen Tipp-Pause, immer nur ein Aufruf gleichzeitig.
(function () {
  'use strict';

  const PAUSE_MS = 800;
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

  function merke(schluessel, wert) {
    try { localStorage.setItem(schluessel, wert); } catch { /* nur Komfort: zuletzt offene Seite */ }
  }
  function erinnere(schluessel) {
    try { return localStorage.getItem(schluessel); } catch { return null; }
  }

  const offeneBereiche = new Set(); // Bereiche mit noch nicht gespeicherten Änderungen

  function baueNotizen(wurzel) {
    const bereich = wurzel.dataset.notizenBereich;
    const merkSchluessel = `dashboard-notiz-offen-${bereich}`;
    let seiten = [];
    let aktivId = null;
    let timer = null;
    let kette = Promise.resolve();
    let ungespeichert = false;

    // ── Aufbau ──────────────────────────────────────────────────────
    const liste = el('div', 'notiz-liste');
    const neuKnopf = el('button', 'btn btn-outline-primary btn-sm');
    neuKnopf.type = 'button';
    neuKnopf.innerHTML = '<i class="ti ti-plus me-1" aria-hidden="true"></i>Neue Seite';
    const seitenEl = el('div', 'notiz-seiten');
    seitenEl.setAttribute('role', 'list');
    liste.append(neuKnopf, seitenEl);

    const editor = el('div', 'notiz-editor');
    const titelEl = el('input', 'notiz-titel');
    titelEl.type = 'text';
    titelEl.maxLength = 200;
    titelEl.placeholder = 'Titel';
    titelEl.setAttribute('aria-label', 'Titel');
    const textEl = el('textarea', 'notiz-text');
    textEl.placeholder = 'Text …';
    textEl.setAttribute('aria-label', 'Text');
    const fuss = el('div', 'notiz-fuss');
    const statusEl = el('span', 'notiz-status');
    statusEl.setAttribute('aria-live', 'polite');
    const knoepfe = el('div', 'd-flex gap-2');
    const neuLadenKnopf = el('button', 'btn btn-outline-secondary btn-sm', 'Neu laden');
    neuLadenKnopf.type = 'button';
    neuLadenKnopf.hidden = true;
    const loeschKnopf = el('button', 'btn btn-outline-danger btn-sm');
    loeschKnopf.type = 'button';
    loeschKnopf.innerHTML = '<i class="ti ti-trash me-1" aria-hidden="true"></i>Seite löschen';
    knoepfe.append(neuLadenKnopf, loeschKnopf);
    fuss.append(statusEl, knoepfe);
    editor.append(titelEl, textEl, fuss);

    const leerEl = el('p', 'notiz-leer', 'Lade Notizen …');
    wurzel.replaceChildren(liste, editor, leerEl);
    editor.hidden = true;

    // ── Anzeige ─────────────────────────────────────────────────────
    const aktiveSeite = () => seiten.find((s) => s.seite_id === aktivId) ?? null;

    function setzeStatus(text, fehler = false) {
      statusEl.textContent = text;
      statusEl.classList.toggle('error', fehler);
      neuLadenKnopf.hidden = !fehler;
    }

    function gespeichertText(seite) {
      const wann = zeitFormat.format(new Date(seite.geaendert_am));
      return seite.geaendert_von ? `Gespeichert ${wann} · ${seite.geaendert_von}` : `Gespeichert ${wann}`;
    }

    function zeigeListe() {
      seitenEl.replaceChildren(...seiten.map((seite) => {
        const aktiv = seite.seite_id === aktivId;
        const titel = (aktiv ? titelEl.value : seite.titel).trim();
        const knopf = el('button', 'notiz-seite', titel || 'Ohne Titel');
        knopf.type = 'button';
        knopf.setAttribute('role', 'listitem');
        knopf.classList.toggle('active', aktiv);
        knopf.classList.toggle('ohne-titel', !titel);
        if (aktiv) knopf.setAttribute('aria-current', 'page');
        knopf.addEventListener('click', () => oeffne(seite.seite_id));
        return knopf;
      }));
    }

    function zeigeEditor() {
      const seite = aktiveSeite();
      editor.hidden = !seite;
      leerEl.hidden = Boolean(seite);
      leerEl.textContent = 'Noch keine Seite. Mit „Neue Seite“ legst du die erste an.';
      if (!seite) return;
      titelEl.value = seite.titel;
      textEl.value = seite.inhalt;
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
      const werte = { seite_id: seite.seite_id, titel: titelEl.value, inhalt: textEl.value };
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

    // ── Aktionen ────────────────────────────────────────────────────
    async function oeffne(seiteId) {
      if (seiteId === aktivId) return;
      if (!(await sichern())) return;
      aktivId = seiteId;
      merke(merkSchluessel, seiteId);
      zeigeEditor();
      zeigeListe();
    }

    async function neueSeite() {
      if (!(await sichern())) return;
      neuKnopf.disabled = true;
      try {
        const seite = await rufe('/notiz-anlegen', { bereich });
        seiten.push(seite);
        aktivId = seite.seite_id;
        merke(merkSchluessel, aktivId);
        zeigeEditor();
        zeigeListe();
        titelEl.focus();
      } catch (fehler) {
        console.error(`[Notizen] Anlegen (${bereich}) fehlgeschlagen:`, fehler);
        leerEl.hidden = false;
        leerEl.textContent = `Seite nicht angelegt: ${fehler.message}`;
        setzeStatus(`Seite nicht angelegt: ${fehler.message}`, true);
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
      } catch (fehler) {
        console.error(`[Notizen] Löschen (${bereich}) fehlgeschlagen:`, fehler);
        setzeStatus(`Nicht gelöscht: ${fehler.message}`, true);
      } finally {
        loeschKnopf.disabled = false;
      }
    }

    async function lade() {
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
      zeigeEditor();
      zeigeListe();
    }

    neuKnopf.addEventListener('click', neueSeite);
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
    textEl.addEventListener('input', beimTippen);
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
