// DropChat Dashboard (dashboard_live) – Sitzung und Datenzugriff.
//
// 1. Prüft beim Öffnen: angemeldet und Admin (dashboard_ich)? Sonst zurück
//    zum Login (index.html).
// 2. dashboardFetch(url, optionen): leitet die Adressen, die dashboard.js
//    aufruft ('/data.json', '/tracking.json' …), auf die
//    Datenbankfunktionen aus dashboard/sql/dashboard_lesen.sql und
//    dashboard_schreiben.sql um. Gibt ein Response-ähnliches Objekt zurück
//    ({ ok, status, json() }).
//
// Geprüft wird in der Datenbank. Was hier passiert, ist nur Komfort.
(function () {
  'use strict';

  const konfig = window.DASHBOARD_KONFIG;
  const db = window.supabase.createClient(konfig.supabaseUrl, konfig.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
  });

  function zumLogin() {
    location.replace('index.html');
  }

  // Alle Datenabrufe warten, bis der Zugang bestätigt ist.
  const bereit = (async () => {
    const { data: sitzung } = await db.auth.getSession();
    if (!sitzung.session) {
      zumLogin();
      throw new Error('Nicht angemeldet.');
    }
    const { data, error } = await db.rpc('dashboard_ich');
    if (error || data?.admin !== true) {
      if (error) console.error('[Dashboard] dashboard_ich fehlgeschlagen:', error);
      zumLogin();
      throw new Error('Kein Zugang.');
    }
    return sitzung.session;
  })();

  bereit.then((sitzung) => {
    const wer = document.getElementById('angemeldet-als');
    if (wer) wer.textContent = sitzung.user.email ?? '';
  }).catch(() => {});

  document.getElementById('abmelden')?.addEventListener('click', async () => {
    const { error } = await db.auth.signOut();
    if (error) console.error('[Dashboard] Abmelden fehlgeschlagen:', error);
    zumLogin();
  });

  // ── Datenbank ───────────────────────────────────────────────────────
  async function rpc(name, args) {
    const { data, error } = await db.rpc(name, args);
    if (error) {
      // Zugang inzwischen entzogen oder Sitzung abgelaufen.
      if (error.code === '42501' || error.status === 401) zumLogin();
      throw new Error(error.message || error.code || 'Datenbankfehler');
    }
    return data;
  }

  // Seiten zu 5000 Zeilen (dashboard_tabelle), bis eine kürzere kommt.
  async function alleZeilen(name) {
    const alle = [];
    for (let seite = 0; ; seite++) {
      const zeilen = await rpc('dashboard_tabelle', { p_name: name, p_seite: seite });
      alle.push(...zeilen);
      if (zeilen.length < 5000) return alle;
    }
  }

  // Die Datenquellen von dashboard_tabelle (dashboard_lesen.sql).
  const QUELLEN = [
    'screen_besuch', 'friendship', 'account', 'bank_connection', 'chat_member', 'university', 'chat',
    'message', 'expense', 'onboarding_event', 'notification_settings', 'report',
    'audit_log', 'dashboard_bearbeitet', 'app_config', 'einladung_gesendet', 'person_status',
    'schatten_mitglied', 'einladung_empfaenger', 'kontakte_bei_registrierung',
    'bank_flow_event', 'drops', 'eingang', 'category', 'bonus_mitglied',
  ];

  // Höchstens 4 Abfragen gleichzeitig – schont Datenbank und Handy-Netz.
  async function nacheinander(namen, je) {
    const ergebnis = {};
    let i = 0;
    async function arbeiter() {
      while (i < namen.length) {
        const name = namen[i++];
        ergebnis[name] = await je(name);
      }
    }
    await Promise.all([arbeiter(), arbeiter(), arbeiter(), arbeiter()]);
    return ergebnis;
  }

  async function ladeDaten() {
    const daten = await nacheinander(QUELLEN, alleZeilen);
    daten.tracking_geladen_am = new Date().toISOString();
    return daten;
  }

  async function ladeTracking() {
    const [screen_besuch, account] = await Promise.all([alleZeilen('screen_besuch'), alleZeilen('tracking_account')]);
    return { screen_besuch, account, geladen_am: new Date().toISOString() };
  }

  // Nutzer je Monat und Preise aus der Datenbank, Rechnung hier.
  async function ladeKosten() {
    const { preise, monate } = await rpc('dashboard_kosten');
    const K = window.FinapiKosten;
    const mitRechnung = monate.map((m) => ({ ...m, rechnung: K.monatsRechnung(m.nutzer, preise) }));
    const aktuell = mitRechnung[mitRechnung.length - 1];
    let naechsterSprung = null;
    if (aktuell) {
      const grenzen = aktuell.rechnung.posten.map((p) => p.naechsteGrenze).filter((g) => g !== null);
      if (grenzen.length) {
        const abNutzer = Math.min(...grenzen);
        naechsterSprung = { abNutzer, summeCent: K.monatsRechnung(abNutzer, preise).summeCent };
      }
    }
    return { quelle: preise.quelle, stand: preise.stand, monate: mitRechnung, naechsterSprung };
  }

  // Endpunkte des alten Servers -> Datenbankfunktionen
  // (dashboard/sql/dashboard_lesen.sql, dashboard_schreiben.sql).
  const ENDPUNKTE = {
    'GET /bestand.json': () => rpc('dashboard_bestand'),
    'GET /chat-kohorte.json': () => rpc('dashboard_chat_kohorte'),
    'GET /forderungen.json': () => rpc('dashboard_forderungen'),
    'GET /haendler.json': () => rpc('dashboard_haendler'),
    'POST /haendler-aendern': (body) => rpc('dashboard_haendler_aendern', {
      p_merchant_id: body.merchant_id, p_name: body.name, p_category_id: body.category_id, p_domain: body.domain ?? null,
    }),
    // Kalender (App-Repo …101_dashboard_kalender, …102 Personen = Admins)
    'GET /kalender.json': () => rpc('dashboard_kalender'),
    'POST /kalender-speichern': (body) => rpc('dashboard_kalender_speichern', {
      p_event_id: body.event_id ?? null, p_titel: body.titel, p_datum: body.datum, p_uhrzeit: body.uhrzeit || null,
      p_personen: body.personen ?? [], p_notiz: body.notiz ?? '', // personen = auth_user_ids der Admins (…102)
    }),
    'POST /kalender-loeschen': (body) => rpc('dashboard_kalender_loeschen', { p_event_id: body.event_id }),
    'GET /website.json': () => rpc('dashboard_website'),
    // Tracking-Links (…68_website_links): anlegen, löschen, Klicks je Tag.
    'GET /website-links.json': () => rpc('dashboard_website_links'),
    'POST /website-link-anlegen': (body) => rpc('dashboard_website_link_anlegen', {
      p_name: body.name, p_ziel: body.ziel, p_code: body.code || null,
    }),
    'POST /website-link-loeschen': (body) => rpc('dashboard_website_link_loeschen', { p_link_id: body.link_id }),
    'GET /onboarding.json': () => rpc('dashboard_onboarding'),
    'POST /retention': (body) => rpc('dashboard_retention', {
      p_modus: body.p_modus ?? 'kalender', p_chats_min: body.p_chats_min ?? 0,
      p_chats_max: body.p_chats_max ?? null, p_quelle: body.p_quelle ?? 'alle',
    }),
    'POST /wachstum': (body) => rpc('dashboard_wachstum', {
      p_chats_min: body.p_chats_min ?? 0, p_chats_max: body.p_chats_max ?? null, p_quelle: body.p_quelle ?? 'alle',
    }),
    'GET /data.json': () => ladeDaten(),
    'GET /tracking.json': () => ladeTracking(),
    'GET /kosten.json': () => ladeKosten(),
    'GET /nutzerliste.json': () => rpc('dashboard_nutzerliste'),
    'POST /nutzerliste': (body) => rpc('dashboard_nutzerliste', {
      p_limit: body.p_limit ?? 100, p_vor: body.p_vor ?? null, p_vor_id: body.p_vor_id ?? null, p_suche: body.p_suche ?? '',
    }),
    'POST /anfragen': (body) => rpc('dashboard_anfragen', {
      p_quelle: body.p_quelle, p_limit: body.p_limit ?? 100, p_vor: body.p_vor ?? null, p_vor_id: body.p_vor_id ?? null,
    }),
    // Es gibt keinen Zwischenspeicher mehr: Neu laden = Seite neu laden.
    'POST /reload-data': async () => ({ ok: true }),

    'POST /markiere-bearbeitet': (body) => rpc('dashboard_markiere_bearbeitet', { p_quelle: body.quelle, p_eintrag_id: body.eintragId }),
    // Wartungsmodus (…44_wartungsmodus): die eine Zeile ist für alle lesbar, die App liest sie genauso.
    'GET /wartungsmodus.json': async () => {
      const { data, error } = await db.from('app_config').select('wartungsmodus, senden_ausgeloggt, senden_eingeloggt').eq('id', 1).single();
      if (error) throw new Error(error.message || 'Wartungsmodus nicht geladen');
      return data;
    },
    'POST /setze-wartungsmodus': (body) => rpc('dashboard_setze_wartungsmodus', { p_aktiv: body.aktiv }),
    // Senden-Knopf (…64_senden_knopf): je Zustand (ausgeloggt/eingeloggt) an oder aus.
    'POST /setze-senden': (body) => rpc('dashboard_setze_senden', { p_zustand: body.zustand, p_an: body.an }),

    // Notizen (…40_dashboard_notizen, …57). stand = geaendert_am als Text, unverändert zurück (Mikrosekunden).
    'POST /notizen': (body) => rpc('dashboard_notizen', { p_bereich: body.bereich }),
    'POST /notiz-anlegen': (body) => rpc('dashboard_notiz_anlegen', { p_bereich: body.bereich }),
    'POST /notiz-speichern': (body) => rpc('dashboard_notiz_speichern', {
      p_seite_id: body.seite_id, p_titel: body.titel, p_inhalt: body.inhalt, p_stand: body.stand,
    }),
    'POST /notiz-loeschen': (body) => rpc('dashboard_notiz_loeschen', { p_seite_id: body.seite_id }),
    'POST /notiz-reihenfolge': (body) => rpc('dashboard_notiz_reihenfolge', { p_bereich: body.bereich, p_seiten: body.seiten }),
  };

  // Dokumente (App-Repo …56_dashboard_dokumente): privater Bucket, Regeln in der Datenbank (nur Admins).
  // Fehler tragen den HTTP-Status (409 = Datei gibt es schon).
  async function speicher(aufruf) {
    await bereit;
    const { data, error } = await aufruf(db.storage.from('dashboard-dokumente'));
    if (error) {
      // statusCode ist der fachliche Code (z. B. "409"), status der HTTP-Status (dann 400).
      const status = Number(error.statusCode ?? error.status) || 0;
      if (status === 401) zumLogin();
      throw Object.assign(new Error(error.message || 'Speicherfehler'), { status });
    }
    return data;
  }
  window.dashboardDokumente = {
    liste: () => speicher((b) => b.list('', { limit: 1000, sortBy: { column: 'name', order: 'asc' } })),
    hochladen: (name, datei, typ, ersetzen) => speicher((b) => b.upload(name, datei, { contentType: typ, upsert: ersetzen })),
    laden: (name) => speicher((b) => b.download(name)),
    loeschen: (name) => speicher((b) => b.remove([name])),
  };

  function antwort(status, inhalt) {
    return { ok: status >= 200 && status < 300, status, json: async () => inhalt };
  }

  window.dashboardFetch = async function dashboardFetch(url, optionen = {}) {
    const methode = (optionen.method || 'GET').toUpperCase();
    const pfad = String(url).split('?')[0];
    const ziel = ENDPUNKTE[`${methode} ${pfad}`];
    if (!ziel) return antwort(404, { error: `Unbekannt: ${methode} ${pfad}` });
    try {
      await bereit;
      const body = optionen.body ? JSON.parse(optionen.body) : {};
      return antwort(200, await ziel(body));
    } catch (fehler) {
      console.error(`[Dashboard] ${methode} ${pfad} fehlgeschlagen:`, fehler);
      return antwort(500, { error: fehler.message });
    }
  };
})();
