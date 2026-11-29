const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{JSDOM}=require('jsdom');
const root=path.resolve(__dirname,'..'),html=fs.readFileSync(root+'/dashboard.html','utf8');
const dom=new JSDOM(html,{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true});
const w=dom.window,d=w.document,calls=[],charts=[],intervalle=[];
w.DASHBOARD_KONFIG={apiVersion:2};w.matchMedia=()=>({matches:false,addEventListener(){}});w.scrollTo=()=>{};w.console.error=()=>{};
w.setInterval=(f,ms)=>{intervalle.push({f,ms});return intervalle.length};
w.Chart=class{constructor(e,c){this.id=e.id;this.data=c.data;this.options=c.options;this.plugins=c.plugins;charts.push(this)}destroy(){this.destroyed=true}resize(){this.resized=true}update(){}};
const keys=['telefonnummer_eingegeben','telefonnummer_verifiziert','passwort_gesetzt','bank_gewaehlt','bank_verbunden','registrierung_beendet'];
const base={version:1,geladen_am:'2026-11-28T12:00:00Z',erster_versuch:'2026-11-27T10:00:00Z',versuche:4,unverknuepft:2,ohne_einstieg:1,ohne_abschluss:2,mit_erfassungsluecke:2,abgeschlossene_konten_ohne_versuch:5,
 schritte:keys.map((key,i)=>({key,anzahl:[3,2,3,1,2,2][i],client:[3,0,0,1,0,0][i],server:[0,2,3,0,2,2][i],vorstufen_fehlen:[0,0,1,0,1,1][i]})),definition:'<img src=x onerror=alert(1)>'};
let modus='gut',slow;
const response=data=>({ok:true,json:async()=>data});
w.dashboardFetch=async(url)=>{
 calls.push(url);
 if(url==='/onboarding.json'){
  if(modus==='fehler')return {ok:false,json:async()=>({error:'Testfehler <img src=x>'})};
  if(modus==='netz')throw Error('Testnetz');
  if(modus==='json')return {ok:true,json:async()=>{throw Error('Test-JSON')}};
  if(modus==='langsam')return new Promise(r=>slow=r);
  let b=structuredClone(base);
  if(modus==='reihenfolge')b.schritte.reverse();
  if(modus==='nenner')b.versuche=1;
  if(modus==='herkunft')b.schritte[0].server=99;
  if(modus==='datum')b.erster_versuch=null;
  if(modus==='luecke')b.schritte[1].vorstufen_fehlen=99;
  if(modus==='eingabe')b.ohne_einstieg=0;
  if(modus==='leer')b={...b,versuche:0,erster_versuch:null,unverknuepft:0,ohne_einstieg:0,ohne_abschluss:0,mit_erfassungsluecke:0,schritte:keys.map(key=>({key,anzahl:0,client:0,server:0,vorstufen_fehlen:0}))};
  return response(b);
 }
 if(url==='/nutzerliste')return response({eintraege:[],gesamt:0,naechster_cursor:null});
 if(url==='/kosten.json')return response({monate:[],quelle:'https://example.test',stand:'2026-11-28'});
 throw Error('Unerwarteter Rohdatenabruf: '+url);
};
for(const f of ['tracking-metriken.js','dashboard.js','funnel.js'])w.eval(fs.readFileSync(root+'/'+f,'utf8'));
const tick=()=>new Promise(r=>setTimeout(r,25));
const status=()=>d.getElementById('status-onboarding');
const letzte=()=>charts.filter(c=>c.id==='chart-onboarding'&&!c.destroyed).at(-1);
const neu=async()=>{d.getElementById('funnel-neu').dispatchEvent(new w.Event('click'));await tick()};
(async()=>{
 await tick();assert.equal(calls.filter(c=>c==='/onboarding.json').length,1);
 assert.deepEqual(Array.from(letzte().data.datasets[0].data),[3,2,3,1,2,2],'nichtmonotone Beobachtungen werden nicht geglättet');
 const t=d.getElementById('table-onboarding');const rows=t.querySelectorAll('tbody tr');assert.equal(rows.length,6);
 assert.equal(rows[0].cells[2].textContent,'75%','Anteil über alle vier Versuche, nicht nur drei vorhandene Einstiegsschritte');
 assert.equal(rows[2].cells[5].textContent,'1');assert.equal(rows[5].cells[1].textContent,'2');
 assert(status().textContent.includes('4 erfasste Versuche'));assert(status().textContent.includes('2 beobachtete Registrierungsabschlüsse (50%)'));
 assert(d.getElementById('funnel-stand').textContent.includes('2 unverknüpft'));
 assert(d.getElementById('funnel-stand').textContent.includes('5 abgeschlossene Konten ohne zugeordneten Messversuch'));
 assert(d.getElementById('funnel-stand').textContent.includes('Erster erfasster Versuch:'));
 assert(d.getElementById('funnel-hinweis').textContent.includes('nicht zwingend Abbruch'));
 assert.equal(d.querySelectorAll('#onboarding img').length,0,'keine Definition als HTML übernehmen');
 assert.equal(d.getElementById('stat-kontakte-freigegeben').textContent,'–');assert.equal(d.getElementById('stat-push-aktiviert').textContent,'–');
 assert(!d.querySelector('#onboarding .subsection-sub').textContent.includes('account.'));
 assert(t.hidden);d.querySelector('[data-target="table-onboarding"]').click();assert(!t.hidden);
 const label=[];const c=letzte();c.ctx={save(){},restore(){},fillText(t){label.push(t)}};c.getDatasetMeta=()=>({data:keys.map((_,i)=>({x:100,y:i*20}))});c.plugins[0].afterDatasetsDraw(c);
 assert.deepEqual(label,['3 (75%)','2 (50%)','3 (75%)','1 (25%)','2 (50%)','2 (50%)'],'Grafik und Tabelle teilen denselben Nenner');
 assert.equal(c.options.plugins.tooltip.callbacks.afterLabel({dataIndex:4}),'1 mit nicht erfassten Vorstufen');
 const cache=t.textContent;
 for(const fehler of ['fehler','netz','json','reihenfolge','nenner','herkunft','datum','luecke','eingabe']){
  modus=fehler;await neu();assert(status().classList.contains('error'),fehler);assert.equal(t.textContent,cache,fehler+' behält Cache');
 }
 w.dispatchEvent(new w.Event('dashboard-theme-geaendert'));assert(status().classList.contains('error'),'Theme löscht Fehler nicht');
 w.dispatchEvent(new w.Event('dashboard-groessen-geaendert'));assert(letzte().resized);
 modus='langsam';await neu();assert(slow);modus='gut';await neu();assert(!status().classList.contains('error'));
 const n=charts.length;slow(response({...base,versuche:999}));await tick();assert.equal(charts.length,n,'ältere Antwort wird ignoriert');assert(!status().textContent.includes('999'));
 Object.defineProperty(d,'hidden',{configurable:true,value:true});const requests=calls.length;intervalle.filter(i=>i.ms===60000).forEach(i=>i.f());await tick();assert.equal(calls.length,requests);
 Object.defineProperty(d,'hidden',{configurable:true,value:false});d.dispatchEvent(new w.Event('visibilitychange'));await tick();assert.equal(calls.length,requests+1);
 modus='leer';await neu();assert(!letzte());assert(!status().classList.contains('error'),'fehlende Messungen sind kein Ladefehler');
 assert(status().textContent.includes('Historische Abläufe'));assert(d.getElementById('funnel-stand').textContent.includes('5 abgeschlossene Konten'));
 assert.equal(t.querySelectorAll('tbody tr').length,6);assert.equal(t.querySelector('tbody tr').cells[2].textContent,'–','kein Nenner wird nicht zu 0%');
 assert(d.getElementById('chart-onboarding').parentElement.hidden);assert(!calls.some(c=>c==='/data.json'||c==='/tracking.json'));
 const legacy=new JSDOM(html,{runScripts:'outside-only'});legacy.window.eval(fs.readFileSync(root+'/funnel.js','utf8'));assert(!legacy.window.document.getElementById('funnel-neu'));legacy.window.close();
 console.log('OK: Funnel-Zähler/Nenner, Messlücken, sichere Texte, fehlende Freigaben, Cache/Antwortreihenfolge, Theme/Resize, Sichtbarkeit, leere Basis und Altmodus.');
 dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1});
