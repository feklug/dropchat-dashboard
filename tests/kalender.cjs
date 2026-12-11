const fs=require('fs'),assert=require('assert/strict');
const {JSDOM}=require('jsdom');
const dir=require('path').resolve(__dirname,'..');
const dom=new JSDOM(fs.readFileSync(dir+'/dashboard.html','utf8'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true});
const w=dom.window,d=w.document,calls=[];
w.DASHBOARD_KONFIG={apiVersion:2};const fehler=[];w.console.error=(...a)=>fehler.push(a.join(' '));
w.confirm=()=>true;
// jsdom kennt showModal/close nicht
w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
const tick=(ms=20)=>new Promise(r=>setTimeout(r,ms));
const heute=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Vienna'}).format(new Date());
const monat=heute.slice(0,8);
const F='a1',M='a2';
const admins=[{auth_user_id:F,email:'felix.klug@gmx.at',name:'felix.klug'},{auth_user_id:M,email:'m@example.test',name:'<b>milan</b>'}];
let db=[
 {event_id:'e1',titel:'Steuerberatung',datum:monat+'10',uhrzeit:'14:30',notiz:'Unterlagen',personen:[F,M],geaendert_am:'2026-12-01T10:00:00Z',geaendert_von:'a@example.test'},
 {event_id:'e2',titel:'<img src=x onerror=alert(1)>',datum:monat+'10',uhrzeit:null,notiz:'',personen:[],geaendert_am:'2026-12-01T10:00:00Z',geaendert_von:null},
 {event_id:'e3',titel:'Frist AGB',datum:monat+'20',uhrzeit:null,notiz:'',personen:[M],geaendert_am:'2026-12-01T10:00:00Z',geaendert_von:null},
];
let n=10,speicherFehler=null;
w.dashboardFetch=async(p,o={})=>{const b=o.body?JSON.parse(o.body):{};calls.push([p,b]);
 const ok=x=>({ok:true,json:async()=>structuredClone(x)});
 if(p==='/kalender.json')return ok({events:db,admins});
 if(p==='/kalender-speichern'){if(speicherFehler)return {ok:false,json:async()=>({error:speicherFehler})};
  const e={event_id:b.event_id??'e'+(++n),titel:b.titel,datum:b.datum,uhrzeit:b.uhrzeit,notiz:b.notiz,personen:b.personen,geaendert_am:'2026-12-11T10:00:00Z',geaendert_von:'a@example.test'};
  db=db.filter(x=>x.event_id!==e.event_id).concat(e);return ok(e);}
 if(p==='/kalender-loeschen'){db=db.filter(x=>x.event_id!==b.event_id);return ok(null);}
 return {ok:false,json:async()=>({error:'nicht Teil dieses Tests'})};};
w.eval(fs.readFileSync(dir+'/kalender.js','utf8'));
const $=id=>d.getElementById(id);
const klick=e=>e.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const tagZelle=tag=>[...d.querySelectorAll('.kal-tag:not(.fremd)')].find(z=>z.querySelector('.kal-tag-nr').textContent===String(tag));
const tippe=(e,t)=>{e.value=t;e.dispatchEvent(new w.Event('input'));};
const boxen=()=>[...d.querySelectorAll('#kal-admin-liste input[type=checkbox]')];
const setze=(box,an)=>{box.checked=an;box.dispatchEvent(new w.Event('change',{bubbles:true}));};
const senden=()=>$('kal-form').dispatchEvent(new w.Event('submit',{cancelable:true}));
(async()=>{
 await tick();
 assert(!d.querySelector('#tab-kalender').classList.contains('seiten-platzhalter'),'kein Platzhalter mehr');
 assert.equal(d.querySelectorAll('.kal-wochentag').length,7);assert.equal(d.querySelector('.kal-wochentag').textContent,'Mo','Woche beginnt Montag');
 assert(d.querySelector('.kal-tag.heute'),'heute markiert');
 assert.equal(tagZelle(10).querySelectorAll('.kal-event').length,2);
 assert.equal(tagZelle(10).querySelector('.kal-event b').textContent,'14:30');
 assert.equal(d.querySelectorAll('.kal-raster img, #kal-agenda b').length,0,'Titel und Namen nicht als HTML');
 assert($('kal-status').textContent.startsWith('3 Events'));
 // Filter: alle Admins, nach ID
 assert.deepEqual([...$('kal-person').options].map(o=>[o.value,o.textContent]),[['','Alle Personen'],[F,'felix.klug'],[M,'<b>milan</b>']]);
 $('kal-person').value=F;$('kal-person').dispatchEvent(new w.Event('change'));
 assert.equal(d.querySelectorAll('.kal-raster .kal-event').length,1,'nur Felix');
 $('kal-person').value='';$('kal-person').dispatchEvent(new w.Event('change'));
 assert(d.getElementById('kal-agenda').textContent.includes('felix.klug, <b>milan</b>'),'Liste zeigt Namen der Admins');
 // Formular: keine freie Eingabe mehr, nur Kästchen für alle Admins
 assert.equal($('kal-person-eingabe'),null,'keine freie Namenseingabe');
 klick(tagZelle(15));
 assert($('kal-dialog').hasAttribute('open'));assert.equal($('kal-datum').value,monat+'15','Datum vom Tag');
 assert.equal(boxen().length,2,'ein Kästchen je Admin');assert(boxen().every(b=>!b.checked),'neu: niemand ausgewählt');
 assert(d.querySelector('#kal-admin-liste').textContent.includes('felix.klug@gmx.at'),'E-Mail sichtbar');
 // „Alle auswählen“
 setze($('kal-alle'),true);assert(boxen().every(b=>b.checked),'alle an');
 setze(boxen()[1],false);assert(!$('kal-alle').checked&&$('kal-alle').indeterminate,'teilweise = halb');
 setze(boxen()[1],true);assert($('kal-alle').checked&&!$('kal-alle').indeterminate,'wieder alle');
 senden();await tick();
 assert(!$('kal-fehler').hidden,'ohne Titel: Fehler');assert(!calls.some(c=>c[0]==='/kalender-speichern'));
 tippe($('kal-titel'),'  Team-Treffen ');tippe($('kal-uhrzeit'),'09:00');
 senden();await tick(50);
 const gesendet=calls.filter(c=>c[0]==='/kalender-speichern').at(-1)[1];
 assert.deepEqual(gesendet,{event_id:null,titel:'Team-Treffen',datum:monat+'15',uhrzeit:'09:00',personen:[F,M],notiz:''},'Admins als IDs gesendet');
 assert(!$('kal-dialog').hasAttribute('open'),'Dialog zu');
 assert.equal(tagZelle(15).querySelectorAll('.kal-event').length,1,'neues Event im Raster');
 // Neues Event mit Filter: gefilterter Admin vorausgewählt
 $('kal-person').value=M;$('kal-person').dispatchEvent(new w.Event('change'));
 klick($('kal-neu'));assert.deepEqual(boxen().filter(b=>b.checked).map(b=>b.value),[M],'Filter-Person vorausgewählt');
 klick($('kal-abbrechen'));$('kal-person').value='';$('kal-person').dispatchEvent(new w.Event('change'));
 // Bearbeiten: Kästchen nach Event gesetzt
 klick(tagZelle(10).querySelector('.kal-event'));
 assert.equal($('kal-form-titel').textContent,'Event bearbeiten');assert.equal($('kal-titel').value,'Steuerberatung');
 assert(boxen().every(b=>b.checked)&&$('kal-alle').checked,'beide ausgewählt');
 setze(boxen()[0],false);
 speicherFehler='Testfehler';senden();await tick(50);
 assert($('kal-fehler').textContent.includes('Testfehler'),'Fehler im Formular');assert($('kal-dialog').hasAttribute('open'),'bleibt offen');
 speicherFehler=null;senden();await tick(50);
 assert.deepEqual(db.find(e=>e.event_id==='e1').personen,[M]);
 // Löschen
 klick(tagZelle(20).querySelector('.kal-event'));klick($('kal-loeschen'));await tick(50);
 assert(!db.some(e=>e.event_id==='e3'));assert.equal(tagZelle(20).querySelectorAll('.kal-event').length,0);
 // Blättern
 const name=$('kal-monat').textContent;klick($('kal-vor'));assert.notEqual($('kal-monat').textContent,name);
 klick($('kal-heute'));assert.equal($('kal-monat').textContent,name);
 assert.equal(fehler.filter(f=>!f.includes('Testfehler')).length,0,fehler.join(' | '));
 console.log('OK: Kalender, Monatsraster ab Montag, Filter nach Admin, Personen nur Admins zum Ankreuzen, „Alle auswählen“ (auch halb), IDs gesendet, Bearbeiten, Fehler im Formular, Löschen, Blättern.');
 process.exit(0);
})().catch(e=>{console.log(e);process.exit(1);});
