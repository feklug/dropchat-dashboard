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
const website={version:1,geladen_am:'2026-12-07T11:00:00Z',heute:'2026-12-07',definition:'Test',zeilen:[
 {tag:'2026-10-01',pfad:'/agb',aufrufe:5},
 {tag:'2026-12-01',pfad:'/',aufrufe:3},
 {tag:'2026-12-06',pfad:'/forderung',aufrufe:2},
 {tag:'2026-12-07',pfad:'/',aufrufe:4},
 {tag:'2026-12-07',pfad:'/forderung',aufrufe:1}]};
const linkDaten={version:1,geladen_am:'2026-12-07T11:00:00Z',heute:'2026-12-07',
 links:[{link_id:'a1',code:'insta',name:'Instagram <b>Bio</b>',ziel:'https://getdrop.chat/',erstellt_am:'2026-12-01T10:00:00Z'},
        {link_id:'b2',code:'k7m2qx',name:'Flyer',ziel:'https://apps.apple.com/app/id1',erstellt_am:'2026-11-01T10:00:00Z'}],
 klicks:[{link_id:'a1',tag:'2026-10-01',klicks:10},{link_id:'a1',tag:'2026-12-07',klicks:3},{link_id:'b2',tag:'2026-12-05',klicks:2}]};
const gesendet=[];let linkFehler=null;
w.dashboardFetch=async (path,opt={})=>{
 calls.push(path);
 if(path==='/website-links.json')return {ok:true,json:async()=>linkDaten};
 if(path==='/website-link-anlegen'||path==='/website-link-loeschen'){
  gesendet.push([path,JSON.parse(opt.body)]);
  if(linkFehler)return {ok:false,json:async()=>({error:linkFehler})};
  if(path==='/website-link-anlegen'){const b=JSON.parse(opt.body);const neu={link_id:'c3',code:b.code||'zufal7',name:b.name,ziel:b.ziel,erstellt_am:'2026-12-07T12:00:00Z'};linkDaten.links.unshift(neu);return {ok:true,json:async()=>neu};}
  linkDaten.links=linkDaten.links.filter(l=>l.link_id!==JSON.parse(opt.body).link_id);return {ok:true,json:async()=>null};
 }
 if(path==='/website.json'){
  if(modus==='fehler')return {ok:false,json:async()=>({error:'Testfehler'})};
  if(modus==='ungueltig')return {ok:true,json:async()=>({...website,zeilen:[{tag:'x'}]})};
  if(modus==='leer')return {ok:true,json:async()=>({...website,zeilen:[]})};
  return {ok:true,json:async()=>website};
 }
 return {ok:false,json:async()=>({error:'nicht Teil dieses Tests'})};
};
w.eval(fs.readFileSync(dir+'/dashboard.js','utf8'));
w.eval(fs.readFileSync(dir+'/website.js','utf8'));
const roh=(x)=>JSON.parse(JSON.stringify(x));
const aktuell=()=>charts.filter(c=>!c.weg&&c.options.scales?.y?.title?.text==='Aufrufe').at(-1);
const text=(id)=>d.getElementById(id).textContent;
const klick=(wert)=>d.querySelector(`#f9-zeitraum button[data-value="${wert}"]`).dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
(async()=>{
 await tick();
 fehler.length=0; // andere Bereiche sind nicht Teil dieses Tests
 assert(calls.includes('/website.json'),'lädt Website-Aufrufe');
 assert(d.querySelector('[data-dashboard-metrik="website"]').textContent.includes('09'),'Menüpunkt 09 Website');
 assert.equal(text('stat-website-heute'),'5','heute');
 assert.equal(text('stat-website-7'),'10','7 Tage');
 assert.equal(text('stat-website-30'),'10','30 Tage');
 assert.equal(text('stat-website-gesamt'),'15','gesamt');
 assert(text('stat-website-gesamt-label').includes('1.10.2026'),'seit Messbeginn');
 // 30 Tage: Achse 8.11.–7.12., gestapelt je Seite
 assert.equal(aktuell().data.labels.length,30);
 assert.equal(aktuell().data.labels.at(-1),'Heute');
 assert.deepEqual(roh(aktuell().data.datasets.map(s=>s.label)),['Startseite','Forderungs-Link']);
 assert.deepEqual(roh(aktuell().data.datasets[0].data.slice(-7)),[3,0,0,0,0,0,4]);
 assert.deepEqual(roh(aktuell().data.datasets[1].data.slice(-2)),[2,1]);
 assert(aktuell().options.scales.y.stacked,'gestapelt');
 assert(text('table-website-seiten').includes('Startseite7'),'Seitentabelle');
 assert(text('table-website-seiten').includes('70 %'),'Anteil');
 klick('7');
 assert.equal(aktuell().data.labels.length,7,'7 Tage');
 assert(!text('table-website-seiten').includes('AGB'));
 klick('alles');
 assert.equal(aktuell().data.labels.length,68,'Alles ab erstem Tag');
 assert.deepEqual(roh(aktuell().data.datasets.map(s=>s.label)),['Startseite','AGB','Forderungs-Link'],'feste Reihenfolge');
 assert(text('table-website-tage').includes('Gesamt'),'Tagestabelle');
 assert(d.querySelector('#f9-zeitraum button[data-value="alles"]').classList.contains('active'));
 assert.equal(fehler.length,0,'keine Fehler: '+fehler.join(' | '));
 // Links
 const zeilen=()=>[...d.querySelectorAll('#table-website-links tbody tr')].map(r=>[...r.cells].map(c=>c.textContent));
 klick('30');
 assert(calls.includes('/website-links.json'),'lädt Links');
 assert.deepEqual(roh(zeilen()[0].slice(0,4)),['Instagram <b>Bio</b>','getdrop.chat/l/?c=insta','3','13'],'Link-Zeile ohne Ziel, Name als Text');
 assert(!text('table-website-links').includes('Ziel'),'keine Ziel-Spalte');
 assert(!d.getElementById('link-ziel'),'kein Ziel-Feld');
 assert(!d.querySelector('#table-website-links b'),'kein HTML aus Namen');
 assert.deepEqual(roh(zeilen()[1].slice(2,4)),['2','2']);
 klick('alles');
 assert.equal(zeilen()[0][2],'13','Zeitraum alles');
 assert(text('table-website-links').includes('Klicks (alles)'));
 const feld=(id,v)=>{d.getElementById(id).value=v;};
 const absenden=()=>d.getElementById('link-formular').dispatchEvent(new w.Event('submit',{cancelable:true}));
 feld('link-name','  ');absenden();await tick();
 assert.equal(gesendet.length,0,'ohne Namen nicht gesendet');
 assert(text('link-status').includes('Namen'));
 feld('link-name','Story');feld('link-code','Story-1');absenden();await tick();await tick();
 assert.deepEqual(roh(gesendet.at(-1)),['/website-link-anlegen',{name:'Story',ziel:'https://getdrop.chat/app/',code:'story-1'}],'anlegen: Ziel immer /app, Kürzel klein');
 assert(text('link-status').includes('getdrop.chat/l/?c=story-1'),'neuer Link angezeigt');
 assert.equal(zeilen()[0][0],'Story','neuer Link in Liste');
 assert.equal(d.getElementById('link-name').value,'','Formular geleert');
 linkFehler='Kürzel „story-1“ gibt es schon';
 feld('link-name','X');feld('link-code','story-1');absenden();await tick();
 assert(text('link-status').includes('gibt es schon'),'Serverfehler sichtbar');
 linkFehler=null;
 w.confirm=()=>false;
 d.querySelector('#table-website-links tbody tr .link-aktionen button:last-child').click();await tick();
 assert.equal(gesendet.at(-1)[0],'/website-link-anlegen','Abbrechen löscht nicht');
 w.confirm=()=>true;
 d.querySelector('#table-website-links tbody tr .link-aktionen button:last-child').click();await tick();await tick();
 assert.deepEqual(roh(gesendet.at(-1)),['/website-link-loeschen',{link_id:'c3'}],'löschen');
 assert(!text('table-website-links').includes('Story'),'gelöscht aus Liste');
 assert.equal(fehler.length,0,'keine Fehler bei Links: '+fehler.join(' | '));
 modus='fehler';d.dispatchEvent(new w.Event('visibilitychange'));await tick();
 assert(text('status-website').includes('bisheriger Stand'),'Fehler sichtbar, Stand bleibt');
 assert.equal(text('stat-website-gesamt'),'15');
 modus='ungueltig';d.dispatchEvent(new w.Event('visibilitychange'));await tick();
 assert(text('status-website').includes('Ungültige'));
 modus='leer';d.dispatchEvent(new w.Event('visibilitychange'));await tick();
 assert.equal(text('stat-website-gesamt'),'0');
 assert(text('status-website').includes('noch keine Aufrufe'));
 assert(text('table-website-seiten').includes('noch keine Aufrufe'));
 console.log('OK: Website-Aufrufe über API 2, Kacheln, Zeitraumfilter, gestapelt je Seite, Tabellen, Fehler/ungültig/leer, Links anlegen/kopieren/löschen.');
 process.exit(0);
})().catch(e=>{console.error(e);process.exit(1);});
