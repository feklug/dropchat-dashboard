// Bestandskennzahlen aus Admin-Aggregaten; keine Rohdatentabellen im Browser.
(function () {
  'use strict';
  if (window.DASHBOARD_KONFIG?.apiVersion !== 2) return;
  let stand = null;
  let chartKategorien = null;
  let chartZuordnung = null;
  let laedt = false;
  const statusIds = ['status-drops', 'status-chathealth', 'status-bankhealth'];
  const setze = (id, wert) => { document.getElementById(id).textContent = wert; };
  const anteil = (teil, basis) => basis ? `${Math.round(100 * teil / basis)}%` : '–';
  const durchschnitt = (summe, basis) => basis ? (summe / basis).toFixed(1) : '–';

  function zeichne(nachgeladen = false) {
    if (!stand) return;
    const a = stand.ausgaenge, e = stand.eingaenge, c = stand.chat;
    setze('stat-drops-gesamt', a.gesamt);
    setze('stat-drops-pro-nutzer', durchschnitt(a.gesamt, a.nutzer));
    setze('stat-drops-haendler', anteil(a.mit_haendler, a.gesamt));
    setze('stat-drops-geloescht', anteil(a.geloescht, a.alle));
    setze('stat-eingang-gesamt', e.gesamt);
    setze('stat-eingang-pro-nutzer', durchschnitt(e.gesamt, e.nutzer));
    setze('stat-eingang-haendler', anteil(e.mit_haendler, e.gesamt));
    for (const [id, key] of [
      ['einzelchats', 'einzel'], ['gruppen', 'gruppen'], ['schattenchats', 'schatten'],
      ['archivierte-chats', 'archiviert'], ['blockierte', 'blockiert'],
    ]) setze(`stat-${id}-pro-nutzer`, durchschnitt(c[key], stand.nutzer));
    setze('stat-mitglieder-pro-gruppe', c.mitglieder_pro_gruppe === null ? '–' : c.mitglieder_pro_gruppe.toFixed(1));
    setze('stat-forderung-mit-drop', anteil(c.mit_ausgang, c.forderungen));
    setze('stat-bank-aktiv', stand.bank_aktiv);
    chartKategorien = zeichneAnteilBalken('chart-drops-kategorien', 'table-drops-kategorien', a.kategorien, a.gesamt, 'Ausgänge', chartKategorien);
    chartZuordnung = zeichneAnteilBalken('chart-eingang-zuordnung', 'table-eingang-zuordnung', e.zuordnung, e.gesamt, 'Eingänge', chartZuordnung);
    if (!nachgeladen) return;
    const zeit = new Date(stand.geladen_am).toLocaleString('de-AT', { timeZone: 'Europe/Vienna' });
    for (const id of statusIds) {
      const el = document.getElementById(id);
      el.classList.remove('error');
      el.title = stand.definition;
      el.textContent = `Bestand: ${zeit} · ${stand.nutzer} Nutzer ohne markierte Testkonten`;
    }
    document.getElementById('status-bankhealth').textContent += ' · Durchlaufhistorie wird separat erfasst.';
  }

  async function laden() {
    if (laedt || document.hidden) return;
    laedt = true;
    try {
      const res = await dashboardFetch('/bestand.json');
      const daten = await res.json();
      if (!res.ok) throw new Error(daten.error || String(res.status));
      const zahl = (o, key) => Number.isFinite(o?.[key]) && o[key] >= 0;
      const reihe = (a) => Array.isArray(a) && a.every((e) => typeof e.label === 'string' && zahl(e, 'wert'));
      if (daten.version !== 1 || !zahl(daten, 'nutzer') || !zahl(daten, 'bank_aktiv') || !Number.isFinite(Date.parse(daten.geladen_am))
        || !['gesamt', 'alle', 'geloescht', 'nutzer', 'mit_haendler'].every((k) => zahl(daten.ausgaenge, k))
        || !['gesamt', 'nutzer', 'mit_haendler'].every((k) => zahl(daten.eingaenge, k))
        || !['einzel', 'gruppen', 'archiviert', 'schatten', 'blockiert', 'forderungen', 'mit_ausgang'].every((k) => zahl(daten.chat, k))
        || !(daten.chat.mitglieder_pro_gruppe === null || zahl(daten.chat, 'mitglieder_pro_gruppe'))
        || !reihe(daten.ausgaenge.kategorien) || !reihe(daten.eingaenge.zuordnung)) throw new Error('Ungültige Bestandsdaten.');
      stand = daten;
      zeichne(true);
    } catch (fehler) {
      for (const id of statusIds) {
        const el = document.getElementById(id);
        el.classList.add('error');
        el.textContent = `Bestand nicht aktualisiert${stand ? ' · bisheriger Stand bleibt angezeigt' : ''}: ${fehler.message}`;
      }
    } finally { laedt = false; }
  }
  window.addEventListener('dashboard-theme-geaendert', () => zeichne());
  window.addEventListener('dashboard-groessen-geaendert', () => { chartKategorien?.resize(); chartZuordnung?.resize(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void laden(); });
  setInterval(() => void laden(), 60000);
  void laden();
})();
