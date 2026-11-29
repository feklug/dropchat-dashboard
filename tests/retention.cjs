const fs=require('fs'),assert=require('assert/strict'),path=require('path');
const {JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(root+'/dashboard.html','utf8');
const dom=new JSDOM(html,{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true});
const w=dom.window,d=w.document,calls=[],charts=[],intervalle=[];
w.DASHBOARD_KONFIG={apiVersion:2};w.matchMedia=()=>({matches:false,addEventListener(){}});w.scrollTo=()=>{};w.console.error=()=>{};
w.setInterval=(f,ms)=>{intervalle.push({f,ms});return intervalle.length};
w.Chart=class{constructor(e,c){this.id=e.id;this.data=c.data;this.options=c.options;charts.push(this)}destroy(){this.destroyed=true}resize(){this.resized=true}update(){}};
const tick=(ms=25)=>new Promise(r=>setTimeout(r,ms));
const base={version:1,geladen_am:'2026-11-28T11:00:00Z',messbeginn:'2026-11-26T10:00:00Z',modus:'kalender',max_chats:3,nutzer_im_filter:5,ohne_abschlussdatum:1,ohne_beobachtung:1,quelle_unbekannt:2,
 reihe:[
  {tag:'2026-11-26',alter:null,nutzer:2,nicht_beobachtet:1,instrumentiert:0,teilweise:2,oeffnungen:0,minuten:0,oeffnungen_pro_nutzer:null,minuten_pro_nutzer:null},
  {tag:'2026-11-27',alter:null,nutzer:3,nicht_beobachtet:1,instrumentiert:2,teilweise:0,oeffnungen:2,minuten:3,oeffnungen_pro_nutzer:2/3,minuten_pro_nutzer:1},
  {tag:'2026-11-28',alter:null,nutzer:4,nicht_beobachtet:1,instrumentiert:3,teilweise:4,oeffnungen:0,minuten:0,oeffnungen_pro_nutzer:0,minuten_pro_nutzer:0},
 ],app_versionen:[{plattform:'ios',app_version:'<img src=x onerror=alert(1)>',sitzungen:3,nutzer:2}]};
let slow,antwort='gut',max=3;
const response=data=>({ok:true,json:async()=>data});
function daten(args){
 const b=structuredClone(base);b.modus=args.p_modus;b.max_chats=max;
 if(args.p_modus==='kohorte')b.reihe.forEach((e,i)=>{e.tag=null;e.alter=i});
 if(args.p_quelle==='schattenchat')b.reihe.forEach(e=>{e.oeffnungen=0;e.minuten=0;if(e.instrumentiert){e.oeffnungen_pro_nutzer=0;e.minuten_pro_nutzer=0}});
 return b;
}
w.dashboardFetch=async(url,o={})=>{
 const args=o.body?JSON.parse(o.body):{};calls.push({url,args});
 if(url==='/retention'){
  if(antwort==='fehler')return {ok:false,json:async()=>({error:'Testfehler'})};
  if(antwort==='netz')throw Error('Testnetz');
  if(antwort==='json')return {ok:true,json:async()=>{throw Error('Test-JSON')}};
  const b=daten(args);
  if(antwort==='modus')b.modus=args.p_modus==='kalender'?'kohorte':'kalender';
  if(antwort==='datum')b.reihe[0].tag='2026-02-30';
  if(antwort==='abdeckung')b.reihe[1].instrumentiert=999;
  if(antwort==='nullwert')b.reihe[0].oeffnungen_pro_nutzer=0;
  if(antwort==='mittelwert')b.reihe[1].minuten_pro_nutzer=999;
  if(antwort==='leerer-filter')b.reihe.forEach(e=>{for(const k of ['nutzer','instrumentiert','teilweise','oeffnungen','minuten'])e[k]=0;e.oeffnungen_pro_nutzer=null;e.minuten_pro_nutzer=null});
  if(antwort==='leer'){b.reihe=[];b.app_versionen=[]}
  if(antwort==='kein-client'){b.app_versionen=[];b.reihe.forEach(e=>{e.instrumentiert=0;e.oeffnungen=0;e.minuten=0;e.oeffnungen_pro_nutzer=null;e.minuten_pro_nutzer=null})}
  if(args.p_quelle==='schattengruppe'&&antwort==='gut')return new Promise(r=>slow=r);
  return response(b);
 }
 if(url==='/nutzerliste')return response({eintraege:[],gesamt:0,naechster_cursor:null});
 if(url==='/kosten.json')return response({monate:[],quelle:'https://example.test',stand:'2026-11-28'});
 throw Error('Unerwarteter Endpunkt: '+url);
};
for(const f of ['tracking-metriken.js','dashboard.js','retention.js'])w.eval(fs.readFileSync(root+'/'+f,'utf8'));
const letzte=id=>charts.filter(c=>c.id==='chart-'+id&&!c.destroyed).at(-1);
const requests=()=>calls.filter(c=>c.url==='/retention');
const status=()=>d.getElementById('status-retention');
const refresh=async()=>{d.getElementById('retention-neu').click();await tick()};
(async()=>{
 await tick();
 assert.equal(requests().length,1,'Aufbau ohne doppelten Abruf');
 assert.deepEqual(requests()[0].args,{p_modus:'kalender',p_chats_min:0,p_chats_max:null,p_quelle:'alle'});
 assert.deepEqual(Array.from(letzte('oeffnungen').data.labels),['2026-11-26','2026-11-27','2026-11-28']);
 assert.deepEqual(Array.from(letzte('oeffnungen').data.datasets[0].data),[null,2/3,0],'unbekannte Messung und bekannte Null bleiben verschieden');
 assert.equal(letzte('minuten').data.datasets[0].spanGaps,false,'keine Linie über Messlücke');
 const zeilen=d.querySelectorAll('#table-oeffnungen tbody tr');
 assert.equal(zeilen.length,3);assert.equal(zeilen[0].cells[1].textContent,'–');
 assert.equal(zeilen[1].cells[3].textContent,'3');assert.equal(zeilen[1].cells[4].textContent,'2/3');
 assert(d.getElementById('retention-stand').textContent.includes('Abdeckung 3/4'));
 assert(d.getElementById('retention-stand').textContent.includes('1 ohne erfasstes Abschlussdatum'));
 assert(d.getElementById('retention-stand').textContent.includes('2 mit unbekannter Quelle'));
 assert(d.getElementById('tracking-aktualisierung').textContent.includes('Messbeginn:'));
 assert(d.getElementById('retention-hinweis').textContent.includes('keine Installationsquote'));
 assert(d.getElementById('retention-versionen').textContent.includes('<img src=x'));
 assert.equal(d.querySelectorAll('#retention-versionen img').length,0,'Version ist Text, kein HTML');
 assert.deepEqual(Array.from(letzte('minuten').options.plugins.tooltip.callbacks.afterLabel({dataIndex:2})),['Nenner: 4 Nutzer','Abdeckung: 3/4','4 Nutzer mit laufendem/erstem Messtag']);
 const table=d.getElementById('table-oeffnungen');assert(table.hidden);
 d.querySelector('[data-target="table-oeffnungen"]').click();assert(!table.hidden,'vorhandener Tabellenumschalter funktioniert');
 const kohorte=d.querySelector('#f-tracking-modus [data-value="kohorte"]');kohorte.click();await tick(210);
 assert.equal(requests().at(-1).args.p_modus,'kohorte');assert.equal(kohorte.getAttribute('aria-pressed'),'true');
 assert.deepEqual(Array.from(letzte('minuten').data.labels),['Tag 0','Tag 1','Tag 2']);
 const vorher=requests().length;kohorte.click();await tick(210);assert.equal(requests().length,vorher,'erneuter Klick auf gewählten Modus lädt nicht neu');
 const quelle=d.getElementById('f-quelle');quelle.value='schattengruppe';quelle.dispatchEvent(new w.Event('change'));await tick(210);assert(slow);
 quelle.value='schattenchat';quelle.dispatchEvent(new w.Event('change'));await tick(210);
 assert.equal(requests().at(-1).args.p_quelle,'schattenchat');
 assert.deepEqual(Array.from(letzte('minuten').data.datasets[0].data),[null,0,0]);
 const chartanzahl=charts.length;slow(response({...daten({p_modus:'kohorte'}),nutzer_im_filter:999}));await tick();
 assert.equal(charts.length,chartanzahl,'verspätete Antwort ersetzt aktuellen Filter nicht');assert(!(status().textContent+d.getElementById('retention-stand').textContent).includes('999'));
 const hi=d.querySelector('#f-chats .range-max'),lo=d.querySelector('#f-chats .range-min');
 max=8;hi.value='2';hi.dispatchEvent(new w.Event('input'));await tick(210);
 assert.equal(requests().at(-1).args.p_chats_max,2);assert.equal(hi.max,'8');assert.equal(hi.value,'2','gewählte endliche Grenze bleibt erhalten');
 hi.value='8';hi.dispatchEvent(new w.Event('input'));lo.value='1';lo.dispatchEvent(new w.Event('input'));await tick(210);
 assert.equal(requests().at(-1).args.p_chats_max,null);assert.equal(requests().at(-1).args.p_chats_min,1);
 max=10;await refresh();assert.equal(hi.max,'10');assert.equal(hi.value,'10');assert.equal(requests().at(-1).args.p_chats_max,null);
 const cache=table.textContent,versioncache=d.getElementById('retention-versionen').textContent;
 antwort='fehler';await refresh();assert(status().classList.contains('error'));assert(status().textContent.includes('vorherigen Filter-/Datenstand'));assert.equal(table.textContent,cache);
 w.dispatchEvent(new w.Event('dashboard-theme-geaendert'));assert(status().classList.contains('error'),'Theme löscht Ladefehler nicht');
 w.dispatchEvent(new w.Event('dashboard-groessen-geaendert'));assert(letzte('minuten').resized);
 d.querySelector('#f-tracking-modus [data-value="kalender"]').click();await tick(210);
 assert.deepEqual(Array.from(letzte('minuten').data.labels),['Tag 0','Tag 1','Tag 2'],'bei fehlgeschlagenem Moduswechsel behält Cache seine tatsächliche Achse');
 for(const fehler of ['netz','json','modus','datum','abdeckung','nullwert','mittelwert']){
  antwort=fehler;await refresh();assert(status().classList.contains('error'),fehler);assert.equal(table.textContent,cache,fehler+' überschreibt Cache nicht');
  assert.equal(d.getElementById('retention-versionen').textContent,versioncache);
 }
 antwort='gut';quelle.value='alle';quelle.dispatchEvent(new w.Event('change'));await tick(210);assert(!status().classList.contains('error'));
 const n=requests().length;Object.defineProperty(d,'hidden',{configurable:true,value:true});
 intervalle.filter(i=>i.ms===60000).forEach(i=>i.f());await tick();assert.equal(requests().length,n,'verborgener Tab pollt nicht');
 Object.defineProperty(d,'hidden',{configurable:true,value:false});d.dispatchEvent(new w.Event('visibilitychange'));await tick();assert.equal(requests().length,n+1);
 antwort='kein-client';await refresh();assert(!letzte('minuten'));assert(!letzte('oeffnungen'));
 assert(d.getElementById('retention-stand').textContent.includes('Noch keine auswertbare Nutzung'));assert.equal(table.querySelector('tbody tr').cells[1].textContent,'–');
 assert(d.getElementById('retention-versionen').textContent.includes('Noch keine erfassten App-Versionen'));
 antwort='leerer-filter';await refresh();assert(!letzte('minuten'));assert.equal(table.querySelectorAll('tbody tr').length,3,'globale Tage bleiben im leeren Filter erhalten');
 antwort='leer';await refresh();assert(!letzte('minuten'));assert(table.textContent.includes('Noch keine beobachtbaren Messtage'));
 kohorte.click();await tick(210);assert(table.textContent.includes('Historische Zeitpunkte bleiben unbekannt'));assert(!status().classList.contains('error'));
 assert(!calls.some(c=>c.url==='/data.json'||c.url==='/tracking.json'),'API 2 lädt keine Rohdaten');
 const legacy=new JSDOM(html,{runScripts:'outside-only'});legacy.window.eval(fs.readFileSync(root+'/retention.js','utf8'));
 assert(!legacy.window.document.getElementById('retention-neu'),'alter Modus bleibt unverändert');legacy.window.close();
 console.log('OK: Retention-Modi, Messlücken/Nenner/Abdeckung, sichere Versionen, Filter/Slider, Antwortreihenfolge, Fehlercache, Theme/Resize, Sichtbarkeit und leere Reihen.');
 dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1});
