// Finanziell → Kalkulation: finAPI-Kostenrechner (übernommen aus dem Artefakt „finAPI Kostenrechner“,
// claude.ai/artifact/KXtLkAYb2wkVNa2MARijjQ). Rechnet nur im Browser, keine Datenbank.
// Preise stehen fest unten in ACCESS / ADD_ON / PAYMENT / psd2Lizenz – bei neuem Angebot hier ändern.
// Die PSD2-Lizenzgebühr ist immer enthalten (Schalter „eigene Lizenz“, „ab 2027“ und Premium-Support entfernt, 08.12.2026).
// Hinweis: Die Seite finAPI → Kosten rechnet mit den Listenpreisen aus der Datenbank (dashboard_finapi_preise).
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  if (!$('kalkulation')) return;

  const eur = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' });
  const eur0 = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const eur3 = new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 3 });
  const zahl = new Intl.NumberFormat('de-DE'); // Tausenderpunkt wie bei Staffeln und Beträgen (de-AT nimmt ein Leerzeichen)
  const prozent = new Intl.NumberFormat('de-AT', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 3 });

  // [bis einschließlich, Preis je Einheit (null = Pauschale), Beschriftung]
  const ACCESS = [[1000, null, '1 – 1.000'], [5000, 0.20, '1.001 – 5.000'], [10000, 0.18, '5.001 – 10.000'],
    [25000, 0.15, '10.001 – 25.000'], [100000, 0.12, '25.001 – 100.000'], [Infinity, 0.10, 'ab 100.001']];
  // Add-On International und Add-On Batch: gleiche Preise und Staffeln.
  const ADD_ON = [[1000, null, '1 – 1.000'], [5000, 0.04, '1.001 – 5.000'], [10000, 0.035, '5.001 – 10.000'],
    [25000, 0.03, '10.001 – 25.000'], [100000, 0.025, '25.001 – 100.000'], [Infinity, 0.02, 'ab 100.001']];
  const PAYMENT = [[4000, 0.005, 'bis 4.000'], [20000, 0.004, '4.001 – 20.000'], [100000, 0.0035, '20.001 – 100.000'],
    [200000, 0.003, '100.001 – 200.000'], [400000, 0.002, '200.001 – 400.000'], [Infinity, 0.001, 'ab 400.001']];
  const ACCESS_PAUSCHALE = 250;
  const ADD_ON_PAUSCHALE = 50;

  function staffeln(n, tabelle, pauschale) {
    let vorher = 0, summe = 0;
    const zeilen = [];
    for (const [bis, preis, label] of tabelle) {
      const anzahl = Math.max(0, Math.min(n, bis) - vorher);
      const kosten = preis === null ? (n > 0 ? pauschale : 0) : anzahl * preis;
      summe += kosten;
      zeilen.push({ label, preis, anzahl, kosten });
      vorher = bis;
    }
    return { summe, zeilen };
  }

  function paymentStaffeln(zahlungen, betrag) {
    let vorher = 0, summe = 0;
    const zeilen = [];
    for (const [bis, preis, label] of PAYMENT) {
      const anzahl = Math.max(0, Math.min(zahlungen, bis) - vorher);
      const kosten = anzahl * betrag * preis;
      summe += kosten;
      zeilen.push({ label, preis, anzahl, kosten });
      vorher = bis;
    }
    return { summe, zeilen };
  }

  function psd2Lizenz(n) {
    if (n <= 0) return 0;
    return n <= 5000 ? 750 : n <= 10000 ? 1000 : 1500;
  }

  // Reine Rechnung (auch für tests/kalkulation.cjs).
  function rechne({ n, v, p, pay, intl, batch }) {
    const access = staffeln(n, ACCESS, ACCESS_PAUSCHALE);
    const addOn = staffeln(n, ADD_ON, ADD_ON_PAUSCHALE); // International und Batch kosten gleich viel
    const zahlungen = n * p;
    const betrag = p > 0 ? v / p : 0;
    const payment = paymentStaffeln(zahlungen, betrag);
    const posten = [
      ['Access', access.summe],
      ['International', intl ? addOn.summe : 0],
      ['Batch', batch ? addOn.summe : 0],
      ['PSD2-Lizenz', psd2Lizenz(n)],
      ['Payment', pay ? payment.summe : 0],
    ].filter((x) => x[1] > 0);
    const gesamt = posten.reduce((s, x) => s + x[1], 0);
    const paymentAnteil = pay ? payment.summe : 0;
    const volumen = n * v;
    return {
      access, addOn, payment, posten, gesamt, zahlungen, betrag,
      proNutzer: n ? gesamt / n : null,
      proNutzerOhnePayment: n ? (gesamt - paymentAnteil) / n : null,
      anteilVolumen: volumen ? gesamt / volumen : null,
    };
  }

  // ── Oberfläche ──────────────────────────────────────────────────
  const FELDER = ['u', 'v', 'p'];
  const SCHALTER = { pay: 'kalk-pay', intl: 'kalk-int', batch: 'kalk-batch' };
  const SPEICHER = 'dashboard-kalkulation';

  function zelle(zeile, text, tag = 'td') {
    const c = document.createElement(tag);
    c.textContent = text;
    zeile.append(c);
  }

  function tabelle(el, zeilen, einheit, preisText, summe) {
    el.replaceChildren();
    const kopf = el.createTHead().insertRow();
    for (const t of [einheit, 'Anzahl', 'Preis', 'Kosten']) zelle(kopf, t, 'th');
    const body = el.createTBody();
    for (const z of zeilen) {
      const row = body.insertRow();
      row.className = z.anzahl > 0 ? 'an' : 'aus';
      for (const t of [z.label, zahl.format(Math.round(z.anzahl)), preisText(z), eur.format(z.kosten)]) zelle(row, t);
    }
    const fuss = el.createTFoot().insertRow();
    for (const t of ['Summe', '', '', eur.format(summe)]) zelle(fuss, t);
  }

  function eingaben() {
    const wert = (id) => Math.max(0, Number($(`kalk-${id}`).value) || 0);
    const e = { n: Math.floor(wert('u')), v: wert('v'), p: wert('p') };
    for (const [k, id] of Object.entries(SCHALTER)) e[k] = $(id).checked;
    return e;
  }

  function zeige() {
    const e = eingaben();
    try { localStorage.setItem(SPEICHER, JSON.stringify(e)); } catch { /* nur Komfort */ }
    const r = rechne(e);
    $('kalk-tot').textContent = eur.format(r.gesamt);
    $('kalk-jahr').textContent = `${eur0.format(r.gesamt * 12)} pro Jahr`;
    $('kalk-pu').textContent = r.proNutzer === null ? '–' : eur.format(r.proNutzer);
    $('kalk-pux').textContent = r.proNutzerOhnePayment === null ? '–' : eur.format(r.proNutzerOhnePayment);
    $('kalk-pct').textContent = r.anteilVolumen === null ? '–' : prozent.format(r.anteilVolumen);

    const balken = $('kalk-balken');
    if (!r.posten.length) {
      const leer = document.createElement('div');
      leer.className = 'kalk-label';
      leer.textContent = 'Keine Kosten bei 0 Nutzern.';
      balken.replaceChildren(leer);
    } else {
      const max = Math.max(1, ...r.posten.map((x) => x[1]));
      balken.replaceChildren(...r.posten.map(([name, kosten]) => {
        const zeile = document.createElement('div');
        zeile.className = 'kalk-balken-zeile';
        const label = document.createElement('span'); label.textContent = name;
        const spur = document.createElement('span');
        const b = document.createElement('b'); b.style.width = `${(kosten / max * 100).toFixed(1)}%`;
        spur.append(b);
        const betrag = document.createElement('em'); betrag.textContent = eur0.format(kosten);
        zeile.append(label, spur, betrag);
        return zeile;
      }));
    }

    tabelle($('kalk-tab-access'), r.access.zeilen, 'Nutzer',
      (z) => (z.preis === null ? `${ACCESS_PAUSCHALE} € pauschal` : eur.format(z.preis)), r.access.summe);
    const addOnPreis = (z) => (z.preis === null ? `${ADD_ON_PAUSCHALE} € pauschal` : eur3.format(z.preis));
    for (const [an, box, tab] of [[e.intl, 'kalk-box-int', 'kalk-tab-int'], [e.batch, 'kalk-box-batch', 'kalk-tab-batch']]) {
      $(box).hidden = !an;
      if (an) tabelle($(tab), r.addOn.zeilen, 'Nutzer', addOnPreis, r.addOn.summe);
    }
    $('kalk-titel-payment').textContent = 'Payment nach Staffel' + (e.pay
      ? ` (${zahl.format(Math.round(r.zahlungen))} Zahlungen à ${eur.format(r.betrag)})`
      : ' (deaktiviert)');
    tabelle($('kalk-tab-payment'), r.payment.zeilen, 'Zahlungen', (z) => prozent.format(z.preis), e.pay ? r.payment.summe : 0);
  }

  // Zahl und Schieberegler gleich halten.
  for (const f of FELDER) {
    const feld = $(`kalk-${f}`), regler = $(`kalk-${f}-regler`);
    feld.addEventListener('input', () => { regler.value = feld.value; zeige(); });
    regler.addEventListener('input', () => { feld.value = regler.value; zeige(); });
  }
  for (const id of Object.values(SCHALTER)) $(id).addEventListener('change', zeige);

  // Letzte Eingaben wiederherstellen (nur in diesem Browser).
  try {
    const s = JSON.parse(localStorage.getItem(SPEICHER) || 'null');
    if (s && typeof s === 'object') {
      for (const [f, k] of [['u', 'n'], ['v', 'v'], ['p', 'p']]) {
        if (Number.isFinite(s[k]) && s[k] >= 0) $(`kalk-${f}`).value = $(`kalk-${f}-regler`).value = s[k];
      }
      for (const [k, id] of Object.entries(SCHALTER)) if (typeof s[k] === 'boolean') $(id).checked = s[k];
    }
  } catch { /* gespeicherter Stand unlesbar: Standardwerte */ }

  window.dashboardKalkulation = { rechne };
  zeige();
})();
