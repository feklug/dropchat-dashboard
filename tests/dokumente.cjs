const fs=require('fs'),assert=require('assert/strict');
const {JSDOM}=require('jsdom');
const dir=require('path').resolve(__dirname,'..');
const dom=new JSDOM(fs.readFileSync(dir+'/dashboard.html','utf8'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true});
const w=dom.window,d=w.document,calls=[];
w.console.error=()=>{};
const tick=(ms=20)=>new Promise(r=>setTimeout(r,ms));
let dateien=[{id:'1',name:'Version-1.md',updated_at:'2026-11-29T10:00:00Z',metadata:{size:2048}},{id:'2',name:'<img src=x onerror=alert(1)>.pdf',updated_at:'2026-11-28T10:00:00Z',metadata:{size:3*1024*1024}},{id:null,name:'ordner'},{id:'3',name:'.emptyFolderPlaceholder',metadata:{size:0}}];
let fehler=null,loeschErgebnis=null,fragen=[],antwort=true;
w.confirm=t=>{fragen.push(t);return antwort};
w.dashboardDokumente={
 liste:async()=>{calls.push(['liste']);return dateien},
 hochladen:async(name,datei,typ,ersetzen)=>{calls.push(['hochladen',name,typ,ersetzen]);if(fehler)throw fehler;},
 laden:async name=>{calls.push(['laden',name]);return {text:async()=>'# Version 1\n<b>kein HTML</b>'}},
 loeschen:async name=>{calls.push(['loeschen',name]);return loeschErgebnis??[{name}]},
};
w.eval(fs.readFileSync(dir+'/dokumente.js','utf8'));
const datei=(name,size=10,type='')=>Object.defineProperty(new w.File(['x'],name,{type}),'size',{value:size});
async function lade(liste){const e=d.getElementById('dokumente-datei');Object.defineProperty(e,'files',{value:liste,configurable:true});e.dispatchEvent(new w.Event('change'));await tick()}
const status=()=>d.getElementById('dokumente-status');
(async()=>{
 await tick();
 assert(d.querySelector('[data-dashboard-tab="dokumente"]'),'Navigation unter Overview');
 assert.equal(d.querySelectorAll('#dokumente-liste .dokument').length,2,'Ordner und Platzhalter ausgeblendet');
 assert.equal(d.querySelectorAll('#dokumente-liste img').length,0,'Namen werden nicht als HTML interpretiert');
 assert.equal(status().textContent,'2 Dokumente');
 assert(d.getElementById('dokumente-liste').textContent.includes('2 KB'));
 assert(d.getElementById('dokumente-liste').textContent.includes('3 MB'));
 assert.equal(d.querySelectorAll('#dokumente-liste .ansehen').length,1,'Ansehen nur für Text');
 d.querySelector('#dokumente-liste .ansehen').click();await tick();
 assert.equal(d.getElementById('dokument-ansicht').hidden,false);
 assert.equal(d.getElementById('dokument-ansicht-text').textContent,'# Version 1\n<b>kein HTML</b>','Text bleibt Text');
 assert.equal(d.querySelectorAll('#dokument-ansicht-text b').length,0);
 // Hochladen: Name bereinigt, Text-Typ, neue Datei ohne Rückfrage
 await lade([datei('Über/Plan ß.md')]);
 assert.deepEqual(calls.find(c=>c[0]==='hochladen'),['hochladen','Ueber_Plan ss.md','text/plain;charset=utf-8',false]);
 assert.equal(fragen.length,0);assert.equal(status().textContent,'1 Dokument hochgeladen');
 // Gleicher Name: Rückfrage, abgelehnt → nichts; angenommen → ersetzen
 antwort=false;calls.length=0;await lade([datei('Version-1.md',10,'text/markdown')]);
 assert.equal(fragen.length,1);assert(!calls.some(c=>c[0]==='hochladen'),'abgelehnt: nicht hochgeladen');
 antwort=true;calls.length=0;await lade([datei('Version-1.md',10,'text/markdown')]);
 assert.deepEqual(calls.find(c=>c[0]==='hochladen'),['hochladen','Version-1.md','text/markdown',true]);
 // Zu groß und Serverfehler werden angezeigt
 calls.length=0;await lade([datei('gross.pdf',21*1024*1024)]);
 assert(!calls.some(c=>c[0]==='hochladen'));assert(status().classList.contains('error'));assert(status().textContent.includes('größer als 20 MB'));
 fehler=Object.assign(new Error('x'),{status:409});await lade([datei('neu.txt')]);
 assert(status().textContent.includes('gibt es schon'));fehler=null;
 // Löschen: Rückfrage; ohne Ergebnis ist es ein Fehler, nicht still
 antwort=false;calls.length=0;d.querySelector('#dokumente-liste .loeschen').click();await tick();
 assert(!calls.some(c=>c[0]==='loeschen'),'abgebrochen');
 antwort=true;loeschErgebnis=[];d.querySelector('#dokumente-liste .loeschen').click();await tick();
 assert(status().classList.contains('error'));assert(status().textContent.includes('nicht gelöscht'));
 loeschErgebnis=null;dateien=dateien.slice(1);d.querySelector('#dokumente-liste .loeschen').click();await tick();
 assert.equal(status().textContent,'„Version-1.md“ gelöscht');assert.equal(d.getElementById('dokument-ansicht').hidden,true,'Ansicht der gelöschten Datei geschlossen');
 assert.equal(d.querySelectorAll('#dokumente-liste .dokument').length,1);
 // Ladefehler sichtbar
 w.dashboardDokumente.liste=async()=>{throw new Error('Kein Zugang')};
 d.getElementById('dokumente-hochladen').disabled=false;await lade([datei('a.md')]);
 assert(status().classList.contains('error'));
 console.log('OK: Dokumente-Liste, sichere Namen, Ansehen als Text, Hochladen/Ersetzen mit Rückfrage, Größengrenze, 409, Löschen mit Rückfrage und Fehleranzeige.');
 dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1});
