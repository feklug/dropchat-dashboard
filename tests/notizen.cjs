const fs=require('fs'),assert=require('assert/strict');
const {JSDOM}=require('jsdom');
const dir=require('path').resolve(__dirname,'..');
const dom=new JSDOM(fs.readFileSync(dir+'/dashboard.html','utf8'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true});
const w=dom.window,d=w.document,calls=[];
const fehler=[];w.console.error=(...a)=>fehler.push(a.join(' '));
w.confirm=()=>true;
const tick=(ms=20)=>new Promise(r=>setTimeout(r,ms));
// Datenbank-Attrappe wie dashboard_notiz* (Reihenfolge = Array-Reihenfolge).
const db={overview:[],rechtlich:[],strategie:[]};
let n=0,reihenFehler=null;
const zeit=()=>new Date(Date.UTC(2026,11,8,10,0,n++)).toISOString().replace('Z','123+00:00');
const seite=(bereich,titel)=>({seite_id:`${bereich}-${++n}`,bereich,titel,inhalt:'',geaendert_am:zeit(),geaendert_von:'admin@example.test'});
db.rechtlich.push(seite('rechtlich','AGB'),seite('rechtlich','Datenschutz'),seite('rechtlich','Impressum'));
const ok=x=>({ok:true,json:async()=>structuredClone(x)});
w.dashboardFetch=async(pfad,o={})=>{
 const b=o.body?JSON.parse(o.body):{};calls.push([pfad,b]);
 if(pfad==='/notizen')return ok(db[b.bereich]);
 if(pfad==='/notiz-anlegen'){const s=seite(b.bereich,'');db[b.bereich].push(s);return ok(s);}
 if(pfad==='/notiz-speichern'){const s=Object.values(db).flat().find(x=>x.seite_id===b.seite_id);Object.assign(s,{titel:b.titel,inhalt:b.inhalt,geaendert_am:zeit()});return ok(s);}
 if(pfad==='/notiz-loeschen'){for(const k in db)db[k]=db[k].filter(x=>x.seite_id!==b.seite_id);return ok(null);}
 if(pfad==='/notiz-reihenfolge'){
  if(reihenFehler)return {ok:false,json:async()=>({error:reihenFehler})};
  const alt=db[b.bereich];assert.equal(b.seiten.length,alt.length,'immer alle Seiten senden');
  db[b.bereich]=b.seiten.map(id=>alt.find(x=>x.seite_id===id));return ok(db[b.bereich]);
 }
 return {ok:false,json:async()=>({error:'nicht Teil dieses Tests'})};
};
w.eval(fs.readFileSync(dir+'/notizen.js','utf8'));
const W=b=>d.querySelector(`[data-notizen-bereich="${b}"]`);
const titel=b=>[...W(b).querySelectorAll('.notiz-seite')].map(e=>e.textContent);
const klick=e=>e.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const knopfMit=(b,text)=>[...W(b).querySelectorAll('button')].find(e=>e.textContent.trim()===text);
(async()=>{
 await tick();
 // Umbenennung: alle drei heißen „Notizen“
 for(const tab of ['aufgaben','ideen','recht-notizen']){
  assert.equal(d.querySelector(`[data-dashboard-tab="${tab}"] .seiten-name`).textContent,'Notizen',`Navigation ${tab}`);
  assert.equal(d.querySelector(`#${tab} .section-title`).textContent,'Notizen',`Titel ${tab}`);
 }
 assert.deepEqual(titel('rechtlich'),['AGB','Datenschutz','Impressum']);
 // Sortieren
 assert.equal(W('overview').querySelector('.notiz-sortieren').hidden,true,'Sortieren erst ab 2 Seiten');
 klick(knopfMit('rechtlich','Sortieren'));
 const pfeile=()=>[...W('rechtlich').querySelectorAll('.notiz-schieben')];
 assert.equal(pfeile().length,6,'je Seite hoch/runter');
 assert(pfeile()[0].disabled&&pfeile()[5].disabled,'erste kann nicht hoch, letzte nicht runter');
 klick(pfeile()[5-1]); // Impressum hoch
 klick(W('rechtlich').querySelectorAll('.notiz-schieben')[2]); // Impressum (jetzt 2.) nochmal hoch
 assert.deepEqual(titel('rechtlich'),['Impressum','AGB','Datenschutz'],'sofort sichtbar');
 await tick(450);
 const reihe=calls.filter(c=>c[0]==='/notiz-reihenfolge');
 assert.equal(reihe.length,1,'mehrere Klicks = ein Speicheraufruf');
 assert.deepEqual(db.rechtlich.map(s=>s.titel),['Impressum','AGB','Datenschutz'],'gespeichert');
 assert.equal(W('rechtlich').querySelector('.notiz-listen-status').textContent,'Reihenfolge gespeichert');
 klick(knopfMit('rechtlich','Fertig'));
 assert.equal(pfeile().length,0,'Fertig blendet Pfeile aus');
 // Fehler beim Umsortieren wird angezeigt
 klick(knopfMit('rechtlich','Sortieren'));reihenFehler='Die Seiten wurden inzwischen woanders geändert. Bitte neu laden.';
 klick(pfeile()[1]);await tick(450);
 assert(W('rechtlich').querySelector('.notiz-listen-status').classList.contains('error'),'Fehler sichtbar');
 assert(fehler.some(f=>f.includes('Reihenfolge')),'Fehler geloggt');
 reihenFehler=null;klick(knopfMit('rechtlich','Fertig'));
 // Handy-Ansicht: Seite öffnen -> Editor, „Alle Seiten“ -> Liste
 const r=W('rechtlich');
 assert(!r.classList.contains('ansicht-editor'),'Start in der Liste');
 klick(r.querySelectorAll('.notiz-seite')[2]);await tick();
 assert(r.classList.contains('ansicht-editor'),'Seite öffnen zeigt Editor');
 r.querySelector('.notiz-text').textContent='Text';r.querySelector('.notiz-text').dispatchEvent(new w.Event('input'));
 klick(knopfMit('rechtlich','Alle Seiten'));await tick(50);
 assert(!r.classList.contains('ansicht-editor'),'zurück zur Liste');
 assert(calls.some(c=>c[0]==='/notiz-speichern'&&c[1].inhalt==='Text'),'Zurück speichert sofort');
 // Neue Seite kommt ans Ende und öffnet den Editor
 klick(knopfMit('rechtlich','Neue Seite'));await tick();
 assert.equal(titel('rechtlich').at(-1),'Ohne Titel');
 assert(r.classList.contains('ansicht-editor'));
 // Löschen -> zurück in die Liste
 klick(knopfMit('rechtlich','Seite löschen'));await tick();
 assert(!r.classList.contains('ansicht-editor'),'nach Löschen Liste');
 assert.equal(titel('rechtlich').length,3);
 assert.equal(fehler.filter(f=>!f.includes('Reihenfolge')).length,0,fehler.join(' | '));
 // Fett: Speicherformat **so**, Editor zeigt <strong>; nie HTML gespeichert
 const {textZuKnoten,knotenZuText}=w.dashboardNotizFormat;
 const div=html=>{const e=d.createElement('div');e.innerHTML=html;return e;};
 const rund=t=>{const e=d.createElement('div');e.append(textZuKnoten(t));return knotenZuText(e);};
 for(const t of ['','a','a\nb','a\n','\n\nx','**fett**','a **b** c','**a\nb** c','Stern \\* bleibt','\\*\\*kein fett\\*\\*'])assert.equal(rund(t),t,`Rundweg ${JSON.stringify(t)}`);
 const e1=d.createElement('div');e1.append(textZuKnoten('a **b** <img src=x onerror=alert(1)>'));
 assert.equal(e1.querySelectorAll('strong').length,1,'fett als <strong>');assert.equal(e1.querySelectorAll('img').length,0,'kein HTML aus der Datenbank');
 assert.equal(rund('5 * 3'),'5 \\* 3','einzelner Stern wird geschützt gespeichert');
 assert.equal(knotenZuText(div('a<b>b</b>c')),'a**b**c','<b>');
 assert.equal(knotenZuText(div('a<span style="font-weight: bold">b</span>')),'a**b**','fett per Stil');
 assert.equal(knotenZuText(div('<strong>a</strong><strong>b</strong>')),'**ab**','benachbarte fette Teile zusammen');
 assert.equal(knotenZuText(div('eins<div>zwei</div><div><br></div><div>vier</div>')),'eins\nzwei\n\nvier','Zeilen als <div>');
 assert.equal(knotenZuText(div('a<br><br>')),'a\n','Platzhalter-<br> am Ende');
 assert.equal(knotenZuText(div('a&nbsp;b')),'a b','geschütztes Leerzeichen');
 assert.equal(knotenZuText(div('a <b>2*3</b>')),'a **2\\*3**','Stern im fetten Text');
 // Editor speichert das Format
 klick(r.querySelectorAll('.notiz-seite')[0]);await tick();
 r.querySelector('.notiz-text').replaceChildren(textZuKnoten('vorher **wichtig** nachher'));
 r.querySelector('.notiz-text').dispatchEvent(new w.Event('input'));await tick(900);
 assert(calls.some(c=>c[0]==='/notiz-speichern'&&c[1].inhalt==='vorher **wichtig** nachher'),'fett wird als **…** gespeichert');
 assert(r.querySelector('.notiz-werkzeug .notiz-format[aria-label^="Fett"]'),'Fett-Knopf');
 console.log('OK: Notizen heißen überall „Notizen“, Sortieren hoch/runter mit einem Speicheraufruf, Fehleranzeige, Handy Liste/Editor, Zurück speichert, neue Seite ans Ende, Löschen.');
 process.exit(0);
})().catch(e=>{console.error=console.log;console.log(e);process.exit(1);});
