// Chat Health → „Nachrichten gesendet / Nutzer“ (API 2): Tagessummen aus dashboard_chat_kohorte
// (App-Repo: supabase/migrations/…58_dashboard_chat_kohorte.sql). Keine Nachrichten im Browser.
(function () {
  'use strict';
  if (window.DASHBOARD_KONFIG?.apiVersion !== 2) return;
  const KATEGORIEN = { alles: 'Nachrichten', text: 'Text', forderung: 'Forderungen', zahlung: 'Zahlungen' };
  const filter = document.getElementById('f4-kategorie');
  const tabelle = document.getElementById('table-chathealth');
  const hinweis = document.createElement('p');
  hinweis.className = 'settings-note';
  hinweis.id = 'chathealth-kohorte-hinweis';
  document.getElementById('chart-chathealth').closest('.chart-card').after(hinweis);
  let stand = null;
  let chart = null;
  let laedt = false;

  const kategorie = () => filter.querySelector('button.active')?.dataset.value ?? 'alles';
  const anzahl = (e, k) => (k === 'alles' ? e.text + e.forderung + e.zahlung : e[k]);

  function zeichne() {
    if (!stand) return;
    const k = kategorie();
    const label = KATEGORIEN[k];
    const reihe = stand.reihe;
    if (chart) { chart.destroy(); chart = null; }
    tabelle.replaceChildren();
    const ohne = stand.ohne_abschlussdatum;
    hinweis.textContent = ohne
      ? `${ohne} von ${stand.nutzer} Konten ohne erfasstes Registrierungsdatum sind nicht enthalten.`
      : '';
    if (!reihe.length) {
      const leer = document.createElement('p');
      leer.textContent = 'Noch keine Konten mit erfasstem Registrierungsdatum.';
      tabelle.append(leer);
      return;
    }
    const werte = reihe.map((e) => (e.nutzer ? anzahl(e, k) / e.nutzer : 0));
    const optionen = gemeinsameOptionen(`${label} / Nutzer`);
    optionen.plugins.tooltip.callbacks.label = (item) => {
      const e = reihe[item.dataIndex];
      return `${werte[item.dataIndex].toFixed(2)} (${anzahl(e, k)} ${label} / ${e.nutzer} Nutzer)`;
    };
    chart = new Chart(document.getElementById('chart-chathealth'), {
      type: 'bar',
      data: { labels: reihe.map((e) => e.alter), datasets: [{ data: werte, backgroundColor: css('--series-9'), borderRadius: 4, barPercentage: 0.55 }] },
      options: optionen,
    });
    const table = document.createElement('table');
    const kopf = table.createTHead().insertRow();
    for (const text of ['Tag', label, 'Nutzer', `${label} / Nutzer`]) {
      const th = document.createElement('th'); th.textContent = text; kopf.append(th);
    }
    const body = table.createTBody();
    reihe.forEach((e, i) => {
      const row = body.insertRow();
      for (const text of [`Tag ${e.alter}`, String(anzahl(e, k)), String(e.nutzer), werte[i].toFixed(2)]) row.insertCell().textContent = text;
    });
    tabelle.append(table);
  }

  function gueltig(d) {
    const zahl = (o, key) => Number.isInteger(o?.[key]) && o[key] >= 0;
    return d?.version === 1 && zahl(d, 'nutzer') && zahl(d, 'ohne_abschlussdatum') && Array.isArray(d.reihe)
      && d.reihe.every((e) => ['alter', 'nutzer', 'text', 'forderung', 'zahlung'].every((key) => zahl(e, key)));
  }

  async function laden() {
    if (laedt || document.hidden) return;
    laedt = true;
    try {
      const res = await dashboardFetch('/chat-kohorte.json');
      const daten = await res.json();
      if (!res.ok) throw new Error(daten.error || String(res.status));
      if (!gueltig(daten)) throw new Error('Ungültige Chat-Daten.');
      stand = daten;
      zeichne();
    } catch (fehler) {
      console.error('[Dashboard] Chat Health (Nachrichten) nicht geladen:', fehler);
      hinweis.textContent = `Nachrichten/Nutzer nicht aktualisiert${stand ? ' · bisheriger Stand bleibt angezeigt' : ''}: ${fehler.message}`;
    } finally { laedt = false; }
  }

  // dashboard.js schaltet die aktive Schaltfläche um; hier nur neu zeichnen.
  filter.addEventListener('click', (e) => { if (e.target.closest('button')) zeichne(); });
  window.addEventListener('dashboard-theme-geaendert', () => zeichne());
  window.addEventListener('dashboard-groessen-geaendert', () => chart?.resize());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void laden(); });
  setInterval(() => void laden(), 60000);
  void laden();
})();
