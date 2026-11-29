// App-Dev-Retention: ausschließlich Serveraggregate, mit sichtbaren Messlücken und Nennern.
(function () {
  'use strict';
  if (window.DASHBOARD_KONFIG?.apiVersion !== 2) return;
  const status = document.getElementById('status-retention');
  const aktualisierung = document.getElementById('tracking-aktualisierung');
  const quelle = document.getElementById('f-quelle');
  const readout = document.getElementById('f-chats-readout');
  const modus = document.getElementById('f-tracking-modus');
  const filter = { p_modus: 'kalender', p_chats_min: 0, p_chats_max: null, p_quelle: quelle.value };
  const charts = new Map();
  let stand = null, slider = null, timer, generation = 0, laedt = false, obergrenze = 1;
  const neu = document.createElement('button');
  neu.type = 'button'; neu.id = 'retention-neu'; neu.className = 'btn btn-ghost-secondary btn-sm kopf-aktion'; neu.innerHTML = '<i class="ti ti-refresh me-1" aria-hidden="true"></i>Neu laden';
  document.querySelector('#retention .section-header').append(neu);
  // Fachdetails (Nenner, Abdeckung, Messbeginn, App-Versionen) eingeklappt unter der Statuszeile.
  const mehr = document.createElement('details'); mehr.className = 'messhinweis';
  mehr.innerHTML = '<summary>Wie wird gezählt?</summary>';
  status.after(mehr); mehr.append(aktualisierung);
  const zaehlung = document.createElement('p'); zaehlung.id = 'retention-stand'; aktualisierung.before(zaehlung);
  document.querySelector('#retention .section-sub').textContent = 'Erfasste Öffnungen und aktive Minuten · Durchschnitt über alle beobachtbaren registrierten Nutzer';
  document.querySelector('#chart-oeffnungen').closest('figure').querySelector('.card-title').textContent = 'Erfasste Öffnungen / Nutzer';
  document.querySelector('#chart-minuten').closest('figure').querySelector('.card-title').textContent = 'Erfasste aktive Minuten / Nutzer';
  const hinweis = document.createElement('p');
  hinweis.id = 'retention-hinweis'; hinweis.className = 'section-sub';
  hinweis.textContent = 'Abdeckung = Nutzer mit mindestens einer erfassten Sitzung bis zum jeweiligen Tag / alle beobachtbaren registrierten Nutzer. Das ist keine Installationsquote. Fehlende oder ältere App-Versionen können die Nutzung untererfassen. Ohne erfasste Sitzung bleibt der Mittelwert unbekannt (–). Tagesgrenzen: Europe/Vienna.';
  mehr.append(hinweis);
  const details = document.createElement('details');
  const zusammenfassung = document.createElement('summary'); zusammenfassung.textContent = 'Erfasste App-Versionen';
  const versionen = document.createElement('div'); versionen.id = 'retention-versionen'; versionen.className = 'table-view';
  details.append(zusammenfassung, versionen); mehr.append(details);

  const ganz = (n) => Number.isSafeInteger(n) && n >= 0;
  const zahl = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const zeit = (s) => typeof s === 'string' && Number.isFinite(Date.parse(s));
  const datum = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s)
    && zeit(s) && new Date(s).toISOString().slice(0, 10) === s;
  const format = (n) => n === null ? '–' : n.toLocaleString('de-AT', { maximumFractionDigits: 2 });
  function pruefen(d, anfrage) {
    if (!d || d.version !== 1 || d.modus !== anfrage.p_modus || !zeit(d.geladen_am) || !zeit(d.messbeginn)
      || !['max_chats', 'nutzer_im_filter', 'ohne_abschlussdatum', 'ohne_beobachtung', 'quelle_unbekannt'].every((k) => ganz(d[k]))
      || d.ohne_abschlussdatum > d.nutzer_im_filter || d.ohne_beobachtung > d.nutzer_im_filter
      || !Array.isArray(d.reihe) || !Array.isArray(d.app_versionen)) return false;
    const kalender = d.modus === 'kalender';
    if (!d.reihe.every((e, i) => {
      if (!e || !['nutzer', 'nicht_beobachtet', 'instrumentiert', 'teilweise', 'oeffnungen'].every((k) => ganz(e[k]))
        || !zahl(e.minuten) || e.nutzer > d.nutzer_im_filter || e.instrumentiert > e.nutzer || e.teilweise > e.nutzer
        || (kalender ? !datum(e.tag) || e.alter !== null || (i > 0 && Date.parse(e.tag) - Date.parse(d.reihe[i - 1].tag) !== 86400000)
          : e.tag !== null || e.alter !== i)) return false;
      return [['oeffnungen_pro_nutzer', e.oeffnungen], ['minuten_pro_nutzer', e.minuten]].every(([k, summe]) =>
        !e.nutzer || !e.instrumentiert ? e[k] === null
          : zahl(e[k]) && Math.abs(e[k] - summe / e.nutzer) <= 1e-7 * Math.max(1, e[k]));
    })) return false;
    const gesehen = new Set();
    return d.app_versionen.every((v) => {
      if (!v || !['ios', 'android', 'web'].includes(v.plattform) || typeof v.app_version !== 'string'
        || !v.app_version.length || v.app_version.length > 64 || !ganz(v.sitzungen) || !v.sitzungen
        || !ganz(v.nutzer) || !v.nutzer || v.nutzer > d.nutzer_im_filter || v.nutzer > v.sitzungen) return false;
      const key = JSON.stringify([v.plattform, v.app_version]);
      if (gesehen.has(key)) return false;
      gesehen.add(key); return true;
    });
  }

  function tabelle(container, spalten, zeilen) {
    container.replaceChildren();
    const table = document.createElement('table');
    const head = table.createTHead().insertRow();
    spalten.forEach((text) => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = text; head.append(th); });
    const body = table.createTBody();
    zeilen.forEach((werte) => { const row = body.insertRow(); werte.forEach((text) => { row.insertCell().textContent = text; }); });
    container.append(table);
  }
  function leer(container, text) {
    const p = document.createElement('p'); p.textContent = text; container.replaceChildren(p);
  }
  function zeichne() {
    if (!stand) return;
    const kalender = stand.modus === 'kalender';
    const labels = stand.reihe.map((e) => kalender ? e.tag : `Tag ${e.alter}`);
    for (const [id, feld, summe, titel, farbe, typ] of [
      ['oeffnungen', 'oeffnungen_pro_nutzer', 'oeffnungen', 'Erfasste Öffnungen / Nutzer', '--series-1', 'bar'],
      ['minuten', 'minuten_pro_nutzer', 'minuten', 'Erfasste Minuten / Nutzer', '--series-2', 'line'],
    ]) {
      charts.get(id)?.destroy(); charts.delete(id);
      const container = document.getElementById(`table-${id}`);
      if (!stand.reihe.length) {
        leer(container, kalender ? 'Noch keine beobachtbaren Messtage.' : 'Keine bekannten Registrierungsabschlüsse für eine Kohortenachse. Historische Zeitpunkte bleiben unbekannt.');
        continue;
      }
      // null bleibt eine Lücke; auch eine vollständig unbekannte Messreihe erzeugt keine Nullkurve.
      if (stand.reihe.some((e) => e[feld] !== null)) {
        const optionen = gemeinsameOptionen(titel, kalender ? 'Kalendertag (Europe/Vienna)' : 'Tag seit Registrierung');
        optionen.plugins.tooltip.callbacks.title = (items) => labels[items[0].dataIndex];
        optionen.plugins.tooltip.callbacks.afterLabel = (item) => {
          const e = stand.reihe[item.dataIndex];
          return [`Nenner: ${e.nutzer} Nutzer`, `Abdeckung: ${e.instrumentiert}/${e.nutzer}`,
            ...(e.teilweise ? [`${e.teilweise} Nutzer mit laufendem/erstem Messtag`] : [])];
        };
        charts.set(id, new Chart(document.getElementById(`chart-${id}`), {
          type: typ, data: { labels, datasets: [{ data: stand.reihe.map((e) => e[feld]),
            backgroundColor: css(farbe), borderColor: css(farbe), borderWidth: typ === 'line' ? 2 : 0,
            borderRadius: 4, pointRadius: 3, tension: 0, spanGaps: false }] }, options: optionen,
        }));
      }
      tabelle(container, [kalender ? 'Datum (Wien)' : 'Seit Registrierung', 'Erfasst / Nutzer', 'Erfasst gesamt', 'Nenner', 'Abdeckung', 'Nicht beobachtbar', 'Teilweise beobachtet'],
        stand.reihe.map((e, i) => [labels[i], format(e[feld]), format(e[summe]), String(e.nutzer), `${e.instrumentiert}/${e.nutzer}`, String(e.nicht_beobachtet), String(e.teilweise)]));
    }
    if (stand.app_versionen.length) {
      tabelle(versionen, ['Plattform', 'Version', 'Sitzungen', 'Nutzer'], stand.app_versionen.map((v) => [v.plattform, v.app_version, String(v.sitzungen), String(v.nutzer)]));
    } else leer(versionen, 'Noch keine erfassten App-Versionen für diesen Filter.');
  }

  function sliderAktualisieren() {
    obergrenze = Math.max(1, stand.max_chats, filter.p_chats_min, filter.p_chats_max || 0);
    if (!slider) {
      let initial = true;
      slider = erstelleDualSlider(document.getElementById('f-chats'), { max: obergrenze, onChange: (lo, hi) => {
        if (initial) return;
        filter.p_chats_min = lo; filter.p_chats_max = hi === obergrenze ? null : hi;
        readout.textContent = `${lo} – ${filter.p_chats_max ?? 'alle'}`; plane();
      } });
      initial = false;
    }
    slider.setzeGrenzen(obergrenze, filter.p_chats_min, filter.p_chats_max ?? obergrenze);
    readout.textContent = `${filter.p_chats_min} – ${filter.p_chats_max ?? 'alle'}`;
  }
  async function laden(nummer) {
    laedt = true; neu.disabled = true;
    const anfrage = { ...filter };
    status.classList.remove('error'); status.textContent = 'Lade Retention für die aktuellen Filter…';
    try {
      const res = await dashboardFetch('/retention', { method: 'POST', body: JSON.stringify(anfrage) });
      const daten = await res.json();
      if (nummer !== generation) return;
      if (!res.ok) throw new Error(daten?.error || String(res.status));
      if (!pruefen(daten, anfrage)) throw new Error('Ungültige Retention-Daten.');
      stand = daten; sliderAktualisieren(); zeichne();
      const letztes = daten.reihe.at(-1);
      const auswertbar = daten.reihe.some((e) => e.oeffnungen_pro_nutzer !== null);
      const datumzeit = (s) => new Date(s).toLocaleString('de-AT', { timeZone: 'Europe/Vienna' });
      status.textContent = `${daten.nutzer_im_filter} Nutzer im Filter · Stand ${datumzeit(daten.geladen_am)}`;
      zaehlung.textContent = `${daten.modus === 'kalender' ? 'Kalendertage' : 'Seit Registrierung'} · ${auswertbar
        ? `Letzter Tag: Nenner ${letztes.nutzer}, Abdeckung ${letztes.instrumentiert}/${letztes.nutzer}`
        : 'Noch keine auswertbare Nutzung für diesen Filter'} · ${daten.ohne_abschlussdatum} ohne erfasstes Abschlussdatum · ${daten.ohne_beobachtung} ohne Beobachtungsbeginn · ${daten.quelle_unbekannt} mit unbekannter Quelle im Chatfilter`;
      aktualisierung.textContent = `Stand: ${datumzeit(daten.geladen_am)} · Messbeginn: ${datumzeit(daten.messbeginn)} · Laufende Tage und der erste Messtag sind teilweise beobachtet. Kohorten enthalten nur bekannte Abschlussdaten; frühere, nicht beobachtbare Tage zählen nicht als Nullnutzung.`;
    } catch (fehler) {
      if (nummer !== generation) return;
      status.classList.add('error'); status.textContent = `Retention nicht aktualisiert${stand ? ' · Anzeige zeigt den vorherigen Filter-/Datenstand' : ''}: ${fehler.message}`;
    } finally {
      if (nummer === generation) { laedt = false; neu.disabled = false; }
    }
  }
  function plane() {
    clearTimeout(timer);
    const nummer = ++generation;
    status.classList.remove('error'); status.textContent = 'Lade aktuelle Filter · bisherige Anzeige wird ersetzt…';
    timer = setTimeout(() => void laden(nummer), 180);
  }
  quelle.addEventListener('change', () => { filter.p_quelle = quelle.value; plane(); });
  modus.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-value]');
    if (!button || button.dataset.value === filter.p_modus) return;
    filter.p_modus = button.dataset.value;
    modus.querySelectorAll('button').forEach((b) => { b.classList.toggle('active', b === button); b.setAttribute('aria-pressed', String(b === button)); });
    plane();
  });
  neu.addEventListener('click', () => { clearTimeout(timer); void laden(++generation); });
  window.addEventListener('dashboard-theme-geaendert', zeichne);
  window.addEventListener('dashboard-groessen-geaendert', () => charts.forEach((c) => c.resize()));
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !laedt) { clearTimeout(timer); void laden(++generation); } });
  setInterval(() => { if (!document.hidden && !laedt) { clearTimeout(timer); void laden(++generation); } }, 60000);
  void laden(++generation);
})();
