const fs=require('fs'),assert=require('assert/strict');
const {JSDOM}=require('jsdom');
const dir=require('path').resolve(__dirname,'..');
const dom=new JSDOM(fs.readFileSync(dir+'/dashboard.html','utf8'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true});
const w=dom.window,d=w.document,calls=[];
w.DASHBOARD_KONFIG={apiVersion:2};w.matchMedia=()=>({matches:false,addEventListener(){}});w.scrollTo=()=>{};w.console.error=()=>{};
w.Chart=class{constructor(e,c){this.data=c.data;this.options=c.options}destroy(){}update(){}resize(){}};
const tick=()=>new Promise(r=>setTimeout(r,20));
let modus='gut';
const bestand={version:1,geladen_am:'2026-11-28T11:00:00Z',nutzer:2,bank_aktiv:1,definition:'Testdefinition',
 ausgaenge:{gesamt:2,alle:3,geloescht:1,nutzer:1,mit_haendler:1,kategorien:[{label:'<img src=x onerror=alert(1)>',wert:1},{label:'Ohne Kategorie',wert:1}]},
 eingaenge:{gesamt:3,nutzer:2,mit_haendler:1,zuordnung:[{label:'Offen',wert:1},{label:'Zugeordnet',wert:1}]},
 chat:{einzel:3,gruppen:2,mitglieder_pro_gruppe:3,archiviert:1,schatten:1,blockiert:1,forderungen:2,mit_ausgang:1}};
w.dashboardFetch=async path=>{
 calls.push(path);
 let daten;
 if(path==='/bestand.json'){
  if(modus==='fehler')return {ok:false,json:async()=>({error:'Testfehler'})};
  if(modus==='ungueltig')daten={...bestand,chat:{}};
  else if(modus==='leer')daten={...bestand,nutzer:0,bank_aktiv:0,ausgaenge:{gesamt:0,alle:0,geloescht:0,nutzer:0,mit_haendler:0,kategorien:[]},eingaenge:{gesamt:0,nutzer:0,mit_haendler:0,zuordnung:[]},chat:{einzel:0,gruppen:0,mitglieder_pro_gruppe:null,archiviert:0,schatten:0,blockiert:0,forderungen:0,mit_ausgang:0}};
  else daten=bestand;
 }else if(path==='/nutzerliste')daten={eintraege:[],gesamt:0,naechster_cursor:null};
 else if(path==='/kosten.json')daten={monate:[],quelle:'https://example.test',stand:'2026-11-28'};
 else return {ok:false,json:async()=>({error:'Unerwarteter Rohdatenabruf'})};
 return {ok:true,json:async()=>daten};
};
w.eval(fs.readFileSync(dir+'/tracking-metriken.js','utf8'));
w.eval(fs.readFileSync(dir+'/dashboard.js','utf8'));
w.eval(fs.readFileSync(dir+'/bestand.js','utf8'));
(async()=>{
 await tick();
 assert.equal(d.getElementById('stat-drops-gesamt').textContent,'2');
 assert.equal(d.getElementById('stat-drops-pro-nutzer').textContent,'2.0');
 assert.equal(d.getElementById('stat-drops-haendler').textContent,'50%');
 assert.equal(d.getElementById('stat-drops-geloescht').textContent,'33%');
 assert.equal(d.getElementById('stat-eingang-pro-nutzer').textContent,'1.5');
 assert.equal(d.getElementById('stat-einzelchats-pro-nutzer').textContent,'1.5');
 assert.equal(d.getElementById('stat-archivierte-chats-pro-nutzer').textContent,'0.5');
 assert.equal(d.getElementById('stat-mitglieder-pro-gruppe').textContent,'3.0');
 assert.equal(d.getElementById('stat-forderung-mit-drop').textContent,'50%');
 assert.equal(d.getElementById('stat-bank-aktiv').textContent,'1');
 assert.equal(d.querySelectorAll('#table-drops-kategorien img').length,0,'Kategorien nicht als HTML ausführen');
 assert(d.getElementById('table-drops-kategorien').textContent.includes('<img'));
 assert(!calls.includes('/data.json'),'API 2 lädt keine alten Rohdaten');
 assert(!calls.includes('/tracking.json'),'API 2 lädt kein altes Tracking');
 modus='fehler';d.dispatchEvent(new w.Event('visibilitychange'));await tick();
 assert(d.getElementById('status-drops').classList.contains('error'));
 assert.equal(d.getElementById('stat-drops-gesamt').textContent,'2','Bestand bei Fehler erhalten');
 w.dispatchEvent(new w.Event('dashboard-theme-geaendert'));
 assert(d.getElementById('status-drops').classList.contains('error'),'Theme löscht Fehlerstatus nicht');
 modus='ungueltig';d.dispatchEvent(new w.Event('visibilitychange'));await tick();
 assert(d.getElementById('status-drops').textContent.includes('Ungültige'));
 w.dispatchEvent(new w.Event('dashboard-theme-geaendert'));
 assert.equal(d.getElementById('stat-drops-gesamt').textContent,'2','ungültiger Vertrag ersetzt Cache nicht');
 modus='leer';d.dispatchEvent(new w.Event('visibilitychange'));await tick();
 assert.equal(d.getElementById('stat-drops-gesamt').textContent,'0','bekannte Null darstellbar');
 assert.equal(d.getElementById('stat-drops-pro-nutzer').textContent,'–','kein Durchschnitt ohne Nenner');
 assert.equal(d.getElementById('stat-mitglieder-pro-gruppe').textContent,'–');
 assert(!d.getElementById('status-drops').classList.contains('error'));
 console.log('OK: Bestandsmetriken, Nenner, Statusanteile, sichere Kategorien, API-2-Rohdatenisolation, Cache bei Fehler, Theme und leere Kohorte.');
 dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1});
