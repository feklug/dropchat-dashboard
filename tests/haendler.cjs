const fs=require('fs'),assert=require('assert/strict');
const {JSDOM}=require('jsdom');
const dir=require('path').resolve(__dirname,'..');
const dom=new JSDOM(fs.readFileSync(dir+'/dashboard.html','utf8'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true});
const w=dom.window,d=w.document,calls=[];
w.DASHBOARD_KONFIG={apiVersion:2};const fehler=[];w.console.error=(...a)=>fehler.push(a.join(' '));
const tick=(ms=20)=>new Promise(r=>setTimeout(r,ms));
const kategorien=[{category_id:'k-leb',name:'Lebensmittel',farbe:'#3FA35A'},{category_id:'k-ges',name:'Gesundheit',farbe:'#D4537E'},{category_id:'k-sho',name:'Shopping',farbe:'#E0A030'}];
const h=(name,extra={})=>({merchant_id:'m-'+name,name,icon_url:null,domain:null,category_id:'k-leb',kategorie:'Lebensmittel',farbe:'#3FA35A',ausgaenge:0,ausgaenge_summe:0,ausgaenge_geloescht:0,andere_kategorie:0,eingaenge:0,eingaenge_summe:0,nutzer:0,erste:null,letzte:null,schluessel_iban:0,schluessel_creditor:0,schluessel_zweck:0,forderungen:0,orte:0,...extra});
let modus='gut',speicherFehler=null;
const daten={version:1,geladen_am:'2026-12-09T10:00:00Z',definition:'Test',kategorien,haendler:[
 h('Zara',{category_id:'k-sho',kategorie:'Shopping'}),
 h('billa',{icon_url:'https://www.google.com/s2/favicons?domain=billa.at&sz=64',domain:'billa.at',ausgaenge:4,ausgaenge_summe:-80.5,eingaenge:1,eingaenge_summe:5,nutzer:2,andere_kategorie:1,erste:'2026-11-01T10:00:00Z',letzte:'2026-12-01T10:00:00Z',schluessel_iban:1,schluessel_zweck:2,forderungen:1,ausgaenge_geloescht:1,orte:3}),
 h('Ärztin Dr. Muster',{category_id:'k-ges',kategorie:'Gesundheit',farbe:'red;background:url(x)'}),
 h('<img src=x onerror=alert(1)>',{kategorie:'<b>x</b>'}),
 h('Amazon',{icon_url:'javascript:alert(1)'}),
]};
w.dashboardFetch=async(p,o={})=>{const b=o.body?JSON.parse(o.body):{};calls.push([p,b]);
 if(p==='/haendler-aendern'){
  if(speicherFehler)return {ok:false,json:async()=>({error:speicherFehler})};
  const k=kategorien.find(x=>x.category_id===b.category_id);
  return {ok:true,json:async()=>({merchant_id:b.merchant_id,name:b.name,domain:b.domain,icon_url:b.domain?`https://www.google.com/s2/favicons?domain=${b.domain}&sz=256`:null,category_id:k.category_id,kategorie:k.name,farbe:k.farbe,ausgaenge_umgestellt:3})};
 }
 if(p!=='/haendler.json')return {ok:false,json:async()=>({error:'nicht Teil dieses Tests'})};
 if(modus==='fehler')return {ok:false,json:async()=>({error:'Testfehler'})};
 return {ok:true,json:async()=>daten};};
w.eval(fs.readFileSync(dir+'/kategorie-pixel.js','utf8'));
w.eval(fs.readFileSync(dir+'/haendler.js','utf8'));
const namen=()=>[...d.querySelectorAll('#haendler-liste .haendler-name')].map(e=>e.textContent);
const klick=e=>e.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));
const tippe=(e,t)=>{e.value=t;e.dispatchEvent(new w.Event('input',{bubbles:true}));};
(async()=>{
 await tick();
 // Navigation: eigene Gruppe „Händler“ wie Rechtlich/Finanziell
 const gruppe=d.getElementById('gruppe-haendler');
 assert.equal(gruppe.querySelector('.seiten-name').textContent,'Händler');
 assert(gruppe.classList.contains('seiten-gruppe'));
 assert(d.querySelector('#gruppe-haendler-liste [data-dashboard-tab="haendler"]'));
 assert(d.querySelector('meta[http-equiv="Content-Security-Policy"]').content.includes('img-src \'self\' data: https://www.google.com https://*.gstatic.com'),'Icons erlaubt');
 // Alphabetisch, Umlaute richtig, ohne Groß/Klein
 assert.deepEqual(namen(),['<img src=x onerror=alert(1)>','Amazon','Ärztin Dr. Muster','billa','Zara']);
 assert.equal(d.querySelectorAll('#haendler-liste img[src^="https://www.google.com"]').length,1,'Icon nur mit https');
 assert.equal(d.querySelectorAll('#haendler-liste img[src^="javascript"]').length,0,'kein javascript:-Icon');
 assert.equal(d.querySelectorAll('#haendler-liste img[onerror]').length,0,'Namen nicht als HTML');
 const arzt=[...d.querySelectorAll('.haendler')].find(e=>e.textContent.includes('Ärztin'));
 const objekt=arzt.querySelector('.haendler-icon .kategorie-objekt');
 assert(objekt,'ohne Icon: Pixel-Objekt der Kategorie');assert.equal(objekt.title,'Gesundheit');
 assert(objekt.querySelectorAll('svg path').length>1,'Objekt gezeichnet');
 assert.equal(objekt.querySelector('svg').getAttribute('width'),'24','36 px Rahmen: 2 px je Pixel wie in der App');
 const unbekannt=[...d.querySelectorAll('.haendler')].find(e=>e.textContent.includes('<img'));
 assert.equal(unbekannt.querySelector('.kategorie-objekt').querySelector('path').getAttribute('fill'),w.dashboardKategorieObjekt('Sonstiges',36).querySelector('path').getAttribute('fill'),'unbekannte Kategorie: Sonstiges');
 const amazon=[...d.querySelectorAll('.haendler')].find(e=>e.textContent.includes('Amazon'));
 assert(amazon.querySelector('.kategorie-objekt'),'unsichere Icon-Adresse: Objekt statt Bild');
 // Bild lädt nicht: Objekt der Kategorie
 const billaVorher=[...d.querySelectorAll('.haendler')].find(e=>e.textContent.includes('billa'));
 const img=billaVorher.querySelector('.haendler-kopf img');img.dispatchEvent(new w.Event('error'));
 assert.equal(billaVorher.querySelector('.haendler-kopf .kategorie-objekt').title,'Lebensmittel','Ladefehler: Objekt');
 // Aufklappen: oben Bearbeiten, darunter kompakte Daten
 const billa=[...d.querySelectorAll('.haendler')].find(e=>e.textContent.includes('billa'));
 const kopf=billa.querySelector('.haendler-kopf');
 assert.equal(billa.querySelector('.haendler-anzahl').textContent,'5','Transaktionen im Kopf');
 klick(kopf);
 const details=billa.querySelector('.haendler-details');
 assert.equal(details.firstElementChild.className,'haendler-bearbeiten','zuerst Bearbeiten');
 assert.equal(details.lastElementChild.className,'haendler-daten','darunter die Daten');
 const name=billa.querySelector('input[id^="haendler-name-"]'),kat=billa.querySelector('select[id^="haendler-kategorie-"]'),dom_=billa.querySelector('input[id^="haendler-domain-"]');
 assert.equal(name.value,'billa');assert.equal(kat.value,'k-leb');assert.equal(dom_.value,'billa.at');
 assert.deepEqual([...kat.options].map(o=>o.textContent),['Lebensmittel','Gesundheit','Shopping'],'alle Kategorien zur Auswahl');
 const speichern=[...billa.querySelectorAll('button')].find(b=>b.textContent==='Speichern');
 assert(speichern.disabled,'ohne Änderung nicht speicherbar');
 const text=billa.querySelector('.haendler-daten').textContent.replace(/\s/g,' ');
 for(const t of ['Transaktionen5','4 Ausgänge · 1 Eingang','80,50','Ø € 20,13','Nutzer2','In der App anders zugeordnet1 Ausgang','IBAN 1 · Creditor 0 · Zweck 2','Forderungen1','Gelöschte Ausgänge1','Orte erfasst3'])
  assert(text.includes(t),`Daten enthalten „${t}“: ${text}`);
 // Vorschau: Domain leeren zeigt das Objekt der gewählten Kategorie
 tippe(dom_,'');await tick(450);
 assert.equal(billa.querySelector('.haendler-icon-gross .kategorie-objekt')?.title,'Lebensmittel','Vorschau ohne Domain: Objekt');
 kat.value='k-ges';kat.dispatchEvent(new w.Event('change',{bubbles:true}));
 assert.equal(billa.querySelector('.haendler-icon-gross .kategorie-objekt')?.title,'Gesundheit','Vorschau folgt der Kategorie');
 assert.equal(billa.querySelector('.haendler-icon-gross svg').getAttribute('width'),'36','56 px Rahmen: 3 px je Pixel');
 // Bearbeiten und speichern
 tippe(name,' BILLA ');kat.value='k-sho';kat.dispatchEvent(new w.Event('change',{bubbles:true}));tippe(dom_,'https://www.Billa.at/filialen');
 assert(!speichern.disabled,'Änderung: speicherbar');
 billa.querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick(50);
 const gesendet=calls.filter(c=>c[0]==='/haendler-aendern').at(-1)[1];
 assert.deepEqual(gesendet,{merchant_id:'m-billa',name:'BILLA',category_id:'k-sho',domain:'billa.at'},'Name getrimmt, Domain bereinigt');
 assert.equal(billa.querySelector('.haendler-name').textContent,'BILLA','Kopf: neuer Name');
 assert.equal(billa.querySelector('.haendler-kategorie').textContent,'Shopping','Kopf: neue Kategorie');
 assert(billa.querySelector('.haendler-speicherstatus').textContent.includes('3 Ausgänge auf „Shopping“ umgestellt'));
 assert(speichern.disabled,'nach dem Speichern wieder unverändert');
 // Fehler (z. B. Name vergeben) bleibt im Formular sichtbar
 tippe(name,'Zara');speicherFehler='Es gibt schon einen Händler mit diesem Namen.';
 billa.querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick(50);
 assert(billa.querySelector('.haendler-speicherstatus').classList.contains('error'));
 assert(billa.querySelector('.haendler-speicherstatus').textContent.includes('schon einen Händler'));
 assert.equal(billa.querySelector('.haendler-name').textContent,'BILLA','Kopf unverändert bei Fehler');
 // Zurücksetzen
 klick([...billa.querySelectorAll('button')].find(b=>b.textContent==='Zurücksetzen'));
 assert.equal(name.value,'BILLA');
 // Leerer Name wird nicht gesendet
 speicherFehler=null;const vorher=calls.length;tippe(name,'   ');billa.querySelector('form').dispatchEvent(new w.Event('submit',{cancelable:true}));await tick();
 assert.equal(calls.length,vorher,'leerer Name: kein Aufruf');
 klick(kopf);assert(billa.querySelector('.haendler-details').hidden,'wieder zu');
 // Suche nach Name, Kategorie, Domain
 const suche=d.getElementById('haendler-suche');
 const such=t=>{suche.value=t;suche.dispatchEvent(new w.Event('input'));};
 such('BILLA');assert.deepEqual(namen(),['BILLA']);
 such('gesundheit');assert.deepEqual(namen(),['Ärztin Dr. Muster']);
 such('billa.at');assert.deepEqual(namen(),['BILLA']);
 such('gibtsnicht');assert.equal(namen().length,0);assert(!d.getElementById('haendler-leer').hidden);
 such('');assert.equal(namen().length,5);
 assert(d.getElementById('haendler-status').textContent.startsWith('5 Händler'));
 assert.equal(fehler.filter(f=>!f.includes('schon einen Händler')).length,0,fehler.join(' | '));
 console.log('OK: Händler-Gruppe, alphabetisch, Icons nur https, ohne Icon Kategorie-Objekt wie in der App, sichere Texte, Aufklappen: Bearbeiten (Name, Kategorie, Domain/Icon) über kompakten Daten, Speichern/Fehler/Zurücksetzen, Suche.');
 process.exit(0);
})().catch(e=>{console.log(e);process.exit(1);});
