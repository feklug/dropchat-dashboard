// Onboarding der App-Dev-API: beobachtete Versuche und sichtbare Lücken, keine Rohereignisse im Browser.
(function () {
  'use strict';
  if (window.DASHBOARD_KONFIG?.apiVersion !== 2) return;
  const schritte = [
    ['telefonnummer_eingegeben', 'Telefonnummer eingegeben'], ['telefonnummer_verifiziert', 'Telefonnummer verifiziert'],
    ['passwort_gesetzt', 'Passwort gesetzt'], ['bank_gewaehlt', 'Bank ausgewählt'],
    ['bank_verbunden', 'Bank verbunden'], ['registrierung_beendet', 'Registrierung beendet'],
  ];
  const status = document.getElementById('status-onboarding');
  const canvas = document.getElementById('chart-onboarding');
  const table = document.getElementById('table-onboarding');
  let stand = null, chart = null, generation = 0, laedt = false;
  const neu = document.createElement('button');
  neu.id = 'funnel-neu'; neu.type = 'button'; neu.className = 'btn btn-ghost-secondary btn-sm kopf-aktion'; neu.innerHTML = '<i class="ti ti-refresh me-1" aria-hidden="true"></i>Neu laden';
  document.querySelector('#onboarding .section-header').append(neu);
  const mehr = document.createElement('details'); mehr.className = 'messhinweis';
  mehr.innerHTML = '<summary>Wie wird gezählt?</summary>'; status.after(mehr);
  const details = document.createElement('p'); details.id = 'funnel-stand'; mehr.append(details);
  const hinweis = document.createElement('p'); hinweis.id = 'funnel-hinweis';
  hinweis.textContent = 'Gezählt werden erfasste Registrierungsversuche, keine eindeutigen Personen. Fehlende Vorstufen werden nicht ergänzt. Ohne beobachteten Abschluss bedeutet nicht zwingend Abbruch. Die Anteile beziehen sich auf alle erfassten Versuche.';
  details.after(hinweis);
  const leer = document.createElement('p'); leer.className = 'section-sub'; leer.hidden = true;
  leer.style.margin = '16px'; leer.textContent = 'Noch keine Registrierungsversuche erfasst. Historische Abläufe bleiben unbekannt.';
  canvas.parentElement.before(leer);
  document.querySelector('#onboarding .section-sub').textContent = 'Beobachtete Schritte je Registrierungsversuch · von der Telefonnummer bis zum Abschluss';
  document.querySelector('#onboarding .subsection-sub').textContent = 'Noch keine verlässlichen Angaben zu den Freigaben verfügbar. Nicht erfasst bedeutet unbekannt.';
  for (const id of ['stat-kontakte-freigegeben', 'stat-mitteilungen-freigegeben', 'stat-push-aktiviert']) document.getElementById(id).textContent = '–';

  const ganz = (v) => Number.isSafeInteger(v) && v >= 0;
  const zeit = (v) => typeof v === 'string' && Number.isFinite(Date.parse(v));
  const anteil = (n) => stand.versuche ? `${(100 * n / stand.versuche).toLocaleString('de-AT', { maximumFractionDigits: 1 })}%` : '–';
  function pruefen(d) {
    return d && d.version === 1 && zeit(d.geladen_am)
      && ['versuche', 'unverknuepft', 'ohne_einstieg', 'ohne_abschluss', 'mit_erfassungsluecke', 'abgeschlossene_konten_ohne_versuch'].every((k) => ganz(d[k]))
      && ['unverknuepft', 'ohne_einstieg', 'ohne_abschluss', 'mit_erfassungsluecke'].every((k) => d[k] <= d.versuche)
      && (d.versuche ? zeit(d.erster_versuch) : d.erster_versuch === null)
      && Array.isArray(d.schritte) && d.schritte.length === 6 && d.schritte.every((s, i) => s && s.key === schritte[i][0]
        && ['anzahl', 'client', 'server', 'vorstufen_fehlen'].every((k) => ganz(s[k]))
        && s.anzahl <= d.versuche && s.client + s.server === s.anzahl && s.vorstufen_fehlen <= s.anzahl)
      && d.schritte[0].vorstufen_fehlen === 0 && d.ohne_einstieg === d.versuche - d.schritte[0].anzahl
      && d.ohne_abschluss === d.versuche - d.schritte[5].anzahl;
  }
  function zeichne() {
    if (!stand) return;
    chart?.destroy(); chart = null;
    leer.hidden = stand.versuche > 0; canvas.parentElement.hidden = !stand.versuche;
    if (stand.versuche) {
      const labels = stand.schritte.map((s) => `${s.anzahl.toLocaleString('de-AT')} (${anteil(s.anzahl)})`);
      const options = gemeinsameOptionen('Schritt', 'Erfasste Versuche');
      options.indexAxis = 'y'; options.scales.x.beginAtZero = true;
      options.scales.x.ticks.precision = 0; options.scales.x.grid = { color: css('--gridline') }; options.scales.y.grid.display = false;
      options.scales.y.title.display = false; options.scales.y.ticks.color = css('--text-primary');
      options.layout = { padding: { right: Math.max(...labels.map((s) => s.length)) * 7 + 16 } };
      options.plugins.tooltip.callbacks.title = (items) => schritte[items[0].dataIndex][1];
      options.plugins.tooltip.callbacks.label = (item) => `${item.raw} Versuche (${anteil(item.raw)})`;
      options.plugins.tooltip.callbacks.afterLabel = (item) => `${stand.schritte[item.dataIndex].vorstufen_fehlen} mit nicht erfassten Vorstufen`;
      chart = new Chart(canvas, {
        type: 'bar', data: { labels: schritte.map((s) => s[1]), datasets: [{ data: stand.schritte.map((s) => s.anzahl), backgroundColor: css('--series-6'), borderRadius: 4, barPercentage: 0.6 }] },
        options, plugins: [{ id: 'funnelZahlen', afterDatasetsDraw(c) {
          c.ctx.save(); c.ctx.fillStyle = css('--text-primary'); c.ctx.font = '600 12px system-ui, sans-serif'; c.ctx.textBaseline = 'middle';
          c.getDatasetMeta(0).data.forEach((bar, i) => c.ctx.fillText(labels[i], bar.x + 8, bar.y)); c.ctx.restore();
        } }],
      });
    }
    table.replaceChildren();
    const t = document.createElement('table'), head = t.createTHead().insertRow();
    for (const text of ['Schritt', 'Versuche', 'Anteil aller Versuche', 'Von der App gemeldet', 'Server bestätigt', 'Vorstufen nicht erfasst']) {
      const th = document.createElement('th'); th.scope = 'col'; th.textContent = text; head.append(th);
    }
    const body = t.createTBody();
    stand.schritte.forEach((s, i) => {
      const row = body.insertRow();
      for (const text of [schritte[i][1], s.anzahl.toLocaleString('de-AT'), anteil(s.anzahl), String(s.client), String(s.server), String(s.vorstufen_fehlen)]) row.insertCell().textContent = text;
    });
    table.append(t);
  }
  async function laden(nummer) {
    laedt = true; neu.disabled = true; status.classList.remove('error'); status.textContent = 'Lade beobachtete Registrierungsschritte…';
    try {
      const res = await dashboardFetch('/onboarding.json'); const daten = await res.json();
      if (nummer !== generation) return;
      if (!res.ok) throw new Error(daten?.error || String(res.status));
      if (!pruefen(daten)) throw new Error('Ungültige Funnel-Daten.');
      stand = daten; zeichne();
      const beendet = daten.schritte[5].anzahl;
      status.textContent = daten.versuche ? `${daten.versuche} erfasste Versuche · ${beendet} beobachtete Registrierungsabschlüsse (${anteil(beendet)})`
        : 'Noch keine Registrierungsversuche erfasst. Historische Abläufe werden nicht angenommen.';
      const formatZeit = (s) => new Date(s).toLocaleString('de-AT', { timeZone: 'Europe/Vienna' });
      details.textContent = `Stand: ${formatZeit(daten.geladen_am)} · Erster erfasster Versuch: ${daten.erster_versuch ? formatZeit(daten.erster_versuch) : '–'} · ${daten.unverknuepft} unverknüpft · ${daten.ohne_abschluss} ohne beobachteten Abschluss · ${daten.mit_erfassungsluecke} mit fehlenden Vorstufen · ${daten.ohne_einstieg} ohne erfassten Eingabeschritt · ${daten.abgeschlossene_konten_ohne_versuch} abgeschlossene Konten ohne zugeordneten Messversuch`;
    } catch (fehler) {
      if (nummer !== generation) return;
      status.classList.add('error'); status.textContent = `Funnel nicht aktualisiert${stand ? ' · Anzeige zeigt den vorherigen Datenstand' : ''}: ${fehler.message}`;
    } finally { if (nummer === generation) { laedt = false; neu.disabled = false; } }
  }
  neu.addEventListener('click', () => void laden(++generation));
  window.addEventListener('dashboard-theme-geaendert', zeichne);
  window.addEventListener('dashboard-groessen-geaendert', () => chart?.resize());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !laedt) void laden(++generation); });
  setInterval(() => { if (!document.hidden && !laedt) void laden(++generation); }, 60000);
  void laden(++generation);
})();
