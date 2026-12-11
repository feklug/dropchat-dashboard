// Chat Health → Forderung (API 2): Kennzahlen aus dashboard_forderungen
// (App-Repo: supabase/migrations/…72_dashboard_forderungen.sql). Nur Zählungen, keine Forderungen im Browser.
// Beglichen wird je Schuldner-Anteil gezählt: eine Gruppenforderung an drei Personen hat drei Anteile.
(function () {
  'use strict';
  if (window.DASHBOARD_KONFIG?.apiVersion !== 2) return;
  const status = document.getElementById('forderung-status');
  if (!status) return;
  const setze = (id, wert, titel) => {
    const el = document.getElementById(id);
    el.textContent = wert;
    el.title = titel ?? '';
  };
  const anteil = (teil, basis) => (basis ? `${Math.round(100 * teil / basis)}%` : '–');
  let stand = null;
  let laedt = false;

  function zeige() {
    const d = stand;
    setze('stat-forderungen', String(d.forderungen), d.geloescht ? `${d.geloescht} gelöschte nicht gezählt` : '');
    setze('stat-forderungen-pro-person', d.nutzer ? (d.forderungen / d.nutzer).toFixed(1) : '–', `${d.forderungen} Forderungen / ${d.nutzer} Personen`);
    setze('stat-forderung-zahlung', anteil(d.durch_zahlung, d.anteile), `${d.durch_zahlung} von ${d.anteile} Anteilen`);
    setze('stat-forderung-manuell', anteil(d.manuell, d.anteile), `${d.manuell} von ${d.anteile} Anteilen`);
    const zeit = new Date(d.geladen_am).toLocaleString('de-AT', { timeZone: 'Europe/Vienna' });
    status.classList.remove('error');
    status.title = d.definition;
    status.textContent = d.anteile
      ? `Stand ${zeit} · ${d.nutzer} Personen ohne Testkonten · gezählt je Schuldner-Anteil (${d.anteile}): `
        + `${d.durch_zahlung} durch Zahlung, ${d.manuell} manuell, ${d.offen} offen, ${d.bestritten} bestritten`
      : `Stand ${zeit} · ${d.nutzer} Personen ohne Testkonten · noch keine Forderungen`;
  }

  function gueltig(d) {
    const zahl = (key) => Number.isInteger(d?.[key]) && d[key] >= 0;
    return d?.version === 1 && Number.isFinite(Date.parse(d.geladen_am))
      && ['nutzer', 'forderungen', 'geloescht', 'anteile', 'durch_zahlung', 'manuell', 'offen', 'bestritten'].every(zahl);
  }

  async function laden() {
    if (laedt || document.hidden) return;
    laedt = true;
    try {
      const res = await dashboardFetch('/forderungen.json');
      const daten = await res.json();
      if (!res.ok) throw new Error(daten.error || String(res.status));
      if (!gueltig(daten)) throw new Error('Ungültige Forderungsdaten.');
      stand = daten;
      zeige();
    } catch (fehler) {
      console.error('[Dashboard] Forderungen nicht geladen:', fehler);
      status.classList.add('error');
      status.textContent = `Forderungen nicht aktualisiert${stand ? ' · bisheriger Stand bleibt angezeigt' : ''}: ${fehler.message}`;
    } finally { laedt = false; }
  }

  document.addEventListener('visibilitychange', () => { if (!document.hidden) void laden(); });
  setInterval(() => void laden(), 60000);
  void laden();
})();
