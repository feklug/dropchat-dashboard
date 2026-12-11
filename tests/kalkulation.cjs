const fs=require('fs'),assert=require('assert/strict');
const {JSDOM}=require('jsdom');
const dir=require('path').resolve(__dirname,'..');
const dom=new JSDOM(fs.readFileSync(dir+'/dashboard.html','utf8'),{runScripts:'outside-only',url:'http://localhost/',pretendToBeVisual:true});
const w=dom.window,d=w.document;
const fehler=[];w.console.error=(...a)=>fehler.push(a.join(' '));
w.eval(fs.readFileSync(dir+'/kalkulation.js','utf8'));
const $=id=>d.getElementById(id);
const text=id=>$(id).textContent.replace(/\s/g,' ');
const setze=(id,wert)=>{$(id).value=String(wert);$(id).dispatchEvent(new w.Event('input'));};
const schalte=(id,an)=>{$(id).checked=an;$(id).dispatchEvent(new w.Event('change'));};
const {rechne}=w.dashboardKalkulation;
const basis={n:10000,v:100,p:1,pay:true,intl:false,batch:false};
const nah=(a,b,m)=>assert(Math.abs(a-b)<1e-9,`${m}: ${a} ≠ ${b}`);

// Rechnung wie im Artefakt (Standardwerte): Access 250+800+900, Lizenz 1.000, Payment 2.000+2.400
let r=rechne(basis);
nah(r.access.summe,1950,'Access');nah(r.payment.summe,4400,'Payment');nah(r.gesamt,7350,'Gesamt');
nah(r.proNutzer,0.735,'pro Nutzer');nah(r.proNutzerOhnePayment,0.295,'ohne Payment');nah(r.anteilVolumen,0.00735,'% Volumen');
assert.deepEqual([...r.posten.map(x=>x[0])],['Access','PSD2-Lizenz','Payment']);
// Staffelgrenzen und Schalter
nah(rechne({...basis,n:25000,pay:false}).access.summe,250+800+900+15000*0.15,'Nutzer 25.000 mit 0,15 €');
nah(rechne({...basis,n:25001,pay:false}).access.summe,250+800+900+2250+0.12,'ab 25.001 mit 0,12 €');
nah(rechne({...basis,n:5000,pay:false}).gesamt,250+800+750,'Lizenz bis 5.000: 750 €');
nah(rechne({...basis,n:20000,pay:false}).gesamt,250+800+900+1500+1500,'Lizenz über 10.000: 1.500 €');
nah(rechne({...basis,intl:true,pay:false}).gesamt,1950+1000+50+160+175,'International');
nah(rechne({...basis,batch:true,pay:false}).gesamt,1950+1000+50+160+175,'Batch kostet wie International');
nah(rechne({...basis,intl:true,batch:true,pay:false}).gesamt,1950+1000+2*(50+160+175),'International und Batch zusammen');
for(const n of [0,1,999,1000,1001,5000,5001,10000,25000,25001,100000,100001,250000]){
 const i=rechne({...basis,n,intl:true,pay:false}).gesamt,b=rechne({...basis,n,batch:true,pay:false}).gesamt;
 nah(i,b,`Batch = International bei ${n} Nutzern`);
}
assert.deepEqual([...rechne({...basis,intl:true,batch:true}).posten.map(x=>x[0])],['Access','International','Batch','PSD2-Lizenz','Payment']);
nah(rechne({...basis,p:2}).payment.summe,4000*50*0.005+16000*50*0.004,'2 Zahlungen à 50 €');
r=rechne({...basis,n:0});
assert.equal(r.gesamt,0);assert.equal(r.proNutzer,null);assert.equal(r.posten.length,0);

// Oberfläche
assert.equal(d.querySelector('[data-dashboard-tab="kalkulation"] .seiten-name').textContent,'Kalkulation','Navigation');
for(const id of ['kalk-lic','kalk-27','kalk-sup'])assert.equal($(id),null,`${id} entfernt`);
assert.equal(d.querySelectorAll('.kalk-schalter .form-check').length,3,'Payment, International, Batch');
assert.equal(d.querySelector('[data-dashboard-tab="kalkulation"]').closest('#gruppe-finanziell-liste')?.id,'gruppe-finanziell-liste','unter Finanziell');
assert.deepEqual([...d.querySelectorAll('#gruppe-finanziell-liste .seiten-name')].map(e=>e.textContent),['Buchhaltung','finAPI','Kalkulation']);
assert(text('kalk-tot').includes('7.350,00'),text('kalk-tot'));
assert(text('kalk-jahr').includes('88.200'),text('kalk-jahr'));
assert(text('kalk-pu').includes('0,74'),text('kalk-pu'));
assert(text('kalk-pux').includes('0,30'),text('kalk-pux'));
assert.equal(text('kalk-pct'),'0,735 %');
assert.equal($('kalk-balken').children.length,3,'drei Posten');
assert.equal($('kalk-tab-access').querySelectorAll('thead tr').length,1);
setze('kalk-u',20000);setze('kalk-u',20000);
assert.equal($('kalk-tab-access').querySelectorAll('thead tr').length,1,'Kopfzeile stapelt nicht');
assert.equal($('kalk-u-regler').value,'20000','Regler folgt Zahl');
setze('kalk-v-regler',200);assert.equal($('kalk-v').value,'200','Zahl folgt Regler');
assert($('kalk-box-int').hidden,'International erst mit Schalter');
schalte('kalk-int',true);assert(!$('kalk-box-int').hidden);
assert(text('kalk-tab-int').includes('50 € pauschal'));
assert($('kalk-box-batch').hidden,'Batch erst mit Schalter');
schalte('kalk-batch',true);assert(!$('kalk-box-batch').hidden);
assert.equal(text('kalk-tab-batch'),text('kalk-tab-int'),'Batch-Tabelle wie International');
assert([...$('kalk-balken').querySelectorAll('.kalk-balken-zeile span:first-child')].some(e=>e.textContent==='Batch'),'Batch-Balken');
schalte('kalk-pay',false);assert(text('kalk-titel-payment').includes('deaktiviert'));
setze('kalk-u',0);assert.equal(text('kalk-pu'),'–');assert(text('kalk-balken').includes('Keine Kosten'));
// Merkt sich die Eingaben
const gemerkt=JSON.parse(w.localStorage.getItem('dashboard-kalkulation'));
assert.deepEqual(gemerkt,{n:0,v:200,p:1,pay:false,intl:true,batch:true});
assert.equal(fehler.length,0,fehler.join(' | '));
console.log('OK: Kalkulation unter Finanziell, Rechnung (Staffeln, Lizenz, International, Batch = International, Payment), alte Schalter entfernt, Anzeige, Regler, Tabellen, gemerkte Eingaben.');
