const fs=require('fs'),assert=require('assert/strict');
const {JSDOM}=require('jsdom');
const dir=require('path').resolve(__dirname,'..');
const dom=new JSDOM(fs.readFileSync(dir+'/dashboard.html','utf8'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true});
const w=dom.window,d=w.document,calls=[];
w.DASHBOARD_KONFIG={apiVersion:2};w.matchMedia=()=>({matches:false,addEventListener(){}});w.scrollTo=()=>{};w.console.error=()=>{};
w.Chart=class{constructor(e,c){this.data=c.data;this.options=c.options}destroy(){}update(){}resize(){}};
const tick=()=>new Promise(r=>setTimeout(r,20));
let meldungenFehler=true, supportFehler=false, markierenFehler=true, markResolve;
const response=data=>({ok:true,json:async()=>data});
const eintrag=(id,art)=>({eintrag_id:id,art,email:'reply@example.test',text:'<img src=x onerror=alert(1)>',person_id:null,zeit:'2026-11-28T10:00:00Z',bearbeitet_am:null});
w.dashboardFetch=async(path,o={})=>{
 const args=o.body?JSON.parse(o.body):{};calls.push({path,args});
 if(path==='/anfragen'){
  if((args.p_quelle==='meldung'&&meldungenFehler)||(args.p_quelle==='support_anfrage'&&supportFehler))return {ok:false,json:async()=>({error:'Testfehler'})};
  if(args.p_quelle==='meldung')return response({eintraege:[{eintrag_id:'m',person_id:'melder',objekt_typ:'person',objekt_id:'objekt',zeit:'2026-11-28T10:00:00Z'}],gesamt:1,offen:1,offen_nach_art:{},naechster_cursor:null});
  return response({eintraege:args.p_vor?[eintrag('b','problem'),eintrag('c','feedback')]:[eintrag('a','hilfe')],gesamt:201,offen:201,offen_nach_art:{hilfe:199,problem:1,feedback:1},naechster_cursor:args.p_vor?null:{zeit:'2026-11-28T10:00:00Z',id:'a'}});
 }
 if(path==='/markiere-bearbeitet'){
  if(markierenFehler)return {ok:false,json:async()=>({error:'Nicht gespeichert'})};
  return new Promise(resolve=>markResolve=()=>resolve(response({bearbeitet_am:'2026-11-28T11:00:00Z'})));
 }
 if(path==='/nutzerliste')return response({eintraege:[],gesamt:0,naechster_cursor:null});
 if(path==='/kosten.json')return response({monate:[],quelle:'https://example.test',stand:'2026-11-28'});
 return {ok:false,json:async()=>({error:'Metriken nicht verbunden'})};
};
w.eval(fs.readFileSync(dir+'/tracking-metriken.js','utf8'));
w.eval(fs.readFileSync(dir+'/dashboard.js','utf8'));
w.eval(fs.readFileSync(dir+'/support.js','utf8'));
(async()=>{
 await tick();
 assert.equal(d.getElementById('support-offen').textContent,'201','Offenzahl aus allen Seiten');
 assert.equal(d.getElementById('support-offen-hilfe').textContent,'199','Kategoriezähler nicht nur aus geladener Seite');
 assert.equal(d.querySelectorAll('#support-liste-hilfe .support-eintrag').length,1);
 assert(d.getElementById('support-liste-hilfe').textContent.includes('ohne Konto · reply@example.test'));
 assert.equal(d.querySelectorAll('#support-liste-hilfe img').length,0,'kein HTML aus Freitext');
 assert(d.getElementById('meldungen-data-status').classList.contains('error'),'Meldungsfehler isoliert');
 assert(!d.getElementById('support-data-status').classList.contains('error'),'Metrik-/Meldungsfehler überschreiben Support nicht');
 assert(d.getElementById('betrieb-offen').hidden,'unbekannte Gesamtzahl nicht als Teilzahl ausweisen');
 assert(d.getElementById('support-liste-feedback').textContent.includes('bisher geladenen'),'keine falsche globale Leermeldung bei Teilseite');
 meldungenFehler=false;d.getElementById('meldungen-neu').click();await tick();
 assert.equal(d.getElementById('betrieb-offen').textContent,'202');
 assert(d.getElementById('support-liste-meldungen').textContent.includes('objekt'));
 d.getElementById('support-mehr').click();await tick();
 assert.equal(calls.filter(c=>c.path==='/anfragen'&&c.args.p_quelle==='support_anfrage').at(-1).args.p_vor_id,'a');
 assert.equal(d.querySelectorAll('[data-dashboard-sheet="support"] .support-eintrag').length,3);
 assert(d.getElementById('support-mehr').hidden);
 const b=d.querySelector('#support-liste-problem .bearbeitet-btn');b.click();await tick();
 assert.equal(d.getElementById('support-offen-problem').textContent,'1','fehlgeschlagene Bearbeitung verändert keine Zähler');
 assert.equal(d.querySelectorAll('#support-liste-problem .bearbeitet-badge').length,0);
 assert(!b.disabled,'Retry möglich');
 markierenFehler=false;b.click();await tick();
 const anzahl=calls.filter(c=>c.path==='/markiere-bearbeitet').length;
 b.click();d.getElementById('support-neu').click();await tick();
 assert.equal(calls.filter(c=>c.path==='/markiere-bearbeitet').length,anzahl,'Doppelklick während Speichern ohne Zusatzrequest');
 assert(d.getElementById('support-neu').disabled,'kein konkurrierendes Neuladen');
 markResolve();await tick();
 assert.equal(d.querySelectorAll('#support-liste-problem .bearbeitet-badge').length,1);
 assert.equal(d.getElementById('support-offen').textContent,'200');
 assert(d.getElementById('support-offen-problem').hidden);
 assert.equal(d.querySelectorAll('[data-dashboard-sheet="support"] .support-eintrag').length,3,'Bearbeiten erhält nachgeladene Einträge');
 supportFehler=true;d.getElementById('support-neu').click();await tick();
 assert(d.getElementById('support-data-status').classList.contains('error'));
 assert.equal(d.querySelectorAll('[data-dashboard-sheet="support"] .support-eintrag').length,3,'Ladefehler löscht alten Stand nicht');
 assert.equal(d.getElementById('support-offen').textContent,'200');
 console.log('OK: Support/Meldungen unabhängig, vollständige Zähler, Cursor, Gast-E-Mail, XSS, Bearbeiten/Retry, Doppelklickschutz, Erhalt nachgeladener Einträge.');
 dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1});
