const fs=require('fs'),assert=require('assert/strict');
const {JSDOM}=require('jsdom');
const dir=require('path').resolve(__dirname,'..');
const dom=new JSDOM(fs.readFileSync(dir+'/dashboard.html','utf8'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true});
const w=dom.window,d=w.document,calls=[],charts=[];
w.DASHBOARD_KONFIG={apiVersion:2};w.matchMedia=()=>({matches:false,addEventListener(){}});w.scrollTo=()=>{};
const fehler=[];w.console.error=(...a)=>fehler.push(a.join(' '));
w.addEventListener('error',(e)=>fehler.push(String(e.message)));
w.Chart=class{constructor(e,c){this.data=c.data;this.options=c.options;charts.push(this)}destroy(){this.weg=true}update(){}resize(){}};
const tick=()=>new Promise(r=>setTimeout(r,20));
let modus='gut';
const kohorte={version:1,geladen_am:'2026-12-01T11:00:00Z',nutzer:3,ohne_abschlussdatum:1,definition:'Test',
 reihe:[{alter:0,nutzer:2,text:1,forderung:0,zahlung:1},{alter:1,nutzer:1,text:1,forderung:0,zahlung:0},{alter:2,nutzer:1,text:0,forderung:1,zahlung:0}]};
w.dashboardFetch=async path=>{
 calls.push(path);
 if(path==='/chat-kohorte.json'){
  if(modus==='fehler')return {ok:false,json:async()=>({error:'Testfehler'})};
  if(modus==='ungueltig')return {ok:true,json:async()=>({...kohorte,reihe:[{alter:0}]})};
  if(modus==='leer')return {ok:true,json:async()=>({...kohorte,nutzer:0,ohne_abschlussdatum:0,reihe:[]})};
  return {ok:true,json:async()=>kohorte};
 }
 return {ok:false,json:async()=>({error:'nicht Teil dieses Tests'})};
};
w.eval(fs.readFileSync(dir+'/dashboard.js','utf8'));
w.eval(fs.readFileSync(dir+'/chathealth.js','utf8'));
const aktuell=()=>charts.filter(c=>!c.weg).at(-1);
const klick=(wert)=>d.querySelector(`#f4-kategorie button[data-value="${wert}"]`).dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
(async()=>{
 await tick();
 fehler.length=0; // andere Bereiche sind nicht Teil dieses Tests
 assert(calls.includes('/chat-kohorte.json'),'lädt Chat-Kohorte');
 assert(!calls.includes('/data.json'),'API 2 lädt keine alten Rohdaten');
 assert.deepEqual(aktuell().data.datasets[0].data,[1,1,1],'Alles: (Text+Forderung+Zahlung)/Nutzer');
 assert.deepEqual(aktuell().data.labels,[0,1,2]);
 assert.equal(aktuell().options.scales.y.title.text,'Nachrichten / Nutzer');
 assert(d.getElementById('chathealth-kohorte-hinweis').textContent.includes('1 von 3'),'Hinweis auf fehlende Abschlussdaten');
 klick('text');
 assert.deepEqual(aktuell().data.datasets[0].data,[0.5,1,0],'Text');
 assert.equal(aktuell().options.scales.y.title.text,'Text / Nutzer');
 klick('forderung');
 assert.deepEqual(aktuell().data.datasets[0].data,[0,0,1],'Forderungen');
 klick('zahlung');
 assert.deepEqual(aktuell().data.datasets[0].data,[0.5,0,0],'Zahlungen');
 assert(d.querySelector('#f4-kategorie button[data-value="zahlung"]').classList.contains('active'));
 assert(d.getElementById('table-chathealth').textContent.includes('Tag 2'),'Tabelle');
 assert.equal(fehler.length,0,'keine Fehler beim Umschalten: '+fehler.join(' | '));
 modus='fehler';d.dispatchEvent(new w.Event('visibilitychange'));await tick();
 assert(d.getElementById('chathealth-kohorte-hinweis').textContent.includes('bisheriger Stand'),'Fehler sichtbar, Stand bleibt');
 assert.deepEqual(aktuell().data.datasets[0].data,[0.5,0,0],'Diagramm bleibt bei Fehler');
 modus='ungueltig';fehler.length=0;d.dispatchEvent(new w.Event('visibilitychange'));await tick();
 assert(d.getElementById('chathealth-kohorte-hinweis').textContent.includes('Ungültige'));
 modus='leer';d.dispatchEvent(new w.Event('visibilitychange'));await tick();
 assert(!aktuell(),'kein Diagramm ohne Kohorte');
 assert(d.getElementById('table-chathealth').textContent.includes('Noch keine Konten'));
 console.log('OK: Chat-Kohorte über API 2, alle vier Kategorien, Nenner je Tag, Hinweis ohne Abschlussdatum, Fehler/ungültig/leer, keine Rohdaten.');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
