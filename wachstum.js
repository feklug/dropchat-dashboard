// Wachstumsansicht der App-Dev-API: belegte Abschlussdaten und unveränderte Quellenfilter.
(function () {
  'use strict';
  if (window.DASHBOARD_KONFIG?.apiVersion !== 2) return;
  const status = document.getElementById('status-wachstum');
  const quelle = document.getElementById('f2-quelle');
  const readout = document.getElementById('f2-chats-readout');
  const filter = { p_chats_min: 0, p_chats_max: null, p_quelle: quelle.value };
  let stand = null, chart = null, slider = null, timer, version = 0, laedt = false, obergrenze = 1;
  const neu = document.createElement('button');
  neu.type = 'button'; neu.id = 'wachstum-neu'; neu.className = 'btn btn-ghost-secondary btn-sm kopf-aktion'; neu.innerHTML = '<i class="ti ti-refresh me-1" aria-hidden="true"></i>Neu laden';
  document.querySelector('#wachstum .section-header').append(neu);
  const mehr = document.createElement('details'); mehr.className = 'messhinweis';
  mehr.innerHTML = '<summary>Wie wird gezählt?</summary>';
  const zaehlung = document.createElement('p'); zaehlung.id = 'wachstum-stand'; mehr.append(zaehlung); status.after(mehr);
  document.querySelector('#wachstum .section-sub').textContent = 'Neue Registrierungen mit erfasstem Abschlussdatum · Tagesgrenzen Europe/Vienna';

  function zeichne() {
    if (!stand) return;
    const reihe = stand.reihe;
    if (chart) { chart.destroy(); chart = null; }
    const tabelle = document.getElementById('table-wachstum');
    tabelle.replaceChildren();
    if (!reihe.length) {
      const leer = document.createElement('p');
      leer.textContent = 'Noch keine erfassten Registrierungsabschlüsse. Historische Zeitpunkte werden nicht nachträglich angenommen.';
      tabelle.append(leer);
      return;
    }
    const optionen = gemeinsameOptionen('Neue Nutzer', 'Tag seit erster erfasster Registrierung');
    optionen.plugins.tooltip.callbacks.title = (items) => reihe[items[0].dataIndex].tag;
    chart = new Chart(document.getElementById('chart-wachstum'), {
      type: 'bar', data: { labels: reihe.map((_, i) => i + 1), datasets: [{ data: reihe.map((e) => e.anzahl), backgroundColor: css('--series-3'), borderRadius: 4 }] },
      options: optionen,
    });
    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    for (const text of ['Tag', 'Datum (Wien)', 'Neue Nutzer']) {
      const th = document.createElement('th'); th.textContent = text; head.append(th);
    }
    const body = table.createTBody();
    reihe.forEach((e, i) => {
      const row = body.insertRow();
      for (const text of [String(i + 1), e.tag, String(e.anzahl)]) row.insertCell().textContent = text;
    });
    tabelle.append(table);
  }

  function sliderAktualisieren() {
    obergrenze = Math.max(1, stand.max_chats, filter.p_chats_min, filter.p_chats_max || 0);
    if (!slider) {
      let initial = true;
      slider = erstelleDualSlider(document.getElementById('f2-chats'), { max: obergrenze, onChange: (lo, hi) => {
        if (initial) return;
        filter.p_chats_min = lo;
        filter.p_chats_max = hi === obergrenze ? null : hi;
        readout.textContent = `${lo} – ${filter.p_chats_max ?? 'alle'}`;
        plane();
      } });
      initial = false;
    }
    slider.setzeGrenzen(obergrenze, filter.p_chats_min, filter.p_chats_max ?? obergrenze);
    readout.textContent = `${filter.p_chats_min} – ${filter.p_chats_max ?? 'alle'}`;
  }

  async function laden(nummer) {
    laedt = true; neu.disabled = true;
    status.classList.remove('error'); status.textContent = 'Lade Wachstum für die aktuellen Filter…';
    try {
      const res = await dashboardFetch('/wachstum', { method: 'POST', body: JSON.stringify(filter) });
      const daten = await res.json();
      if (nummer !== version) return;
      if (!res.ok) throw new Error(daten.error || String(res.status));
      if (daten.version !== 1 || !['max_chats', 'nutzer_im_filter', 'ohne_abschlussdatum', 'quelle_unbekannt'].every((k) => Number.isInteger(daten[k]) && daten[k] >= 0)
        || !Number.isFinite(Date.parse(daten.geladen_am)) || !Array.isArray(daten.reihe)
        || !daten.reihe.every((e, i) => /^\d{4}-\d{2}-\d{2}$/.test(e.tag) && Number.isInteger(e.anzahl) && e.anzahl >= 0 && (!i || e.tag > daten.reihe[i - 1].tag))) throw new Error('Ungültige Wachstumsdaten.');
      stand = daten;
      sliderAktualisieren(); zeichne();
      const anzahl = daten.reihe.reduce((s, e) => s + e.anzahl, 0);
      const zeit = new Date(daten.geladen_am).toLocaleString('de-AT', { timeZone: 'Europe/Vienna' });
      status.textContent = `${anzahl} neue Nutzer · Stand ${zeit}`;
      zaehlung.textContent = `${daten.nutzer_im_filter} Nutzer im Filter · ${daten.ohne_abschlussdatum} ohne erfasstes Abschlussdatum · ${daten.quelle_unbekannt} mit unbekannter Quelle im Chatfilter`;
    } catch (fehler) {
      if (nummer !== version) return;
      status.classList.add('error');
      status.textContent = `Wachstum nicht aktualisiert${stand ? ' · Anzeige zeigt den vorherigen Filter-/Datenstand' : ''}: ${fehler.message}`;
    } finally {
      if (nummer === version) { laedt = false; neu.disabled = false; }
    }
  }

  function plane() {
    clearTimeout(timer);
    const nummer = ++version;
    status.classList.remove('error'); status.textContent = 'Lade aktuelle Filter · bisherige Anzeige wird ersetzt…';
    timer = setTimeout(() => void laden(nummer), 180);
  }
  quelle.addEventListener('change', () => { filter.p_quelle = quelle.value; plane(); });
  neu.addEventListener('click', () => { clearTimeout(timer); void laden(++version); });
  window.addEventListener('dashboard-theme-geaendert', zeichne);
  window.addEventListener('dashboard-groessen-geaendert', () => chart?.resize());
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !laedt) { clearTimeout(timer); void laden(++version); } });
  setInterval(() => { if (!document.hidden && !laedt) { clearTimeout(timer); void laden(++version); } }, 60000);
  void laden(++version);
})();
