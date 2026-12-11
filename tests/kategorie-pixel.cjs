// Prüft, dass die Pixel-Objekte im Dashboard (kategorie-pixel.js) genau denen der App entsprechen (src/ui/Pixel.tsx).
const fs=require('fs'),assert=require('assert/strict'),path=require('path');
const {JSDOM}=require('jsdom');
const dir=path.resolve(__dirname,'..');
const app=[path.resolve(dir,'../DropChat App Dev ohne Map/src/ui/Pixel.tsx'),path.resolve(dir,'../DropChat App Dev/src/ui/Pixel.tsx')].find(f=>fs.existsSync(f));
const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'outside-only'});
const w=dom.window;
const js=fs.readFileSync(dir+'/kategorie-pixel.js','utf8');
w.eval(js);
const kategorien=['Lebensmittel','Ausgehen','Mobilität','Shopping','Wohnen','Gesundheit','Reisen','Personen','Freizeit & Kultur','Sparen/Finanzen','Subscriptions','Sonstiges'];
for(const k of kategorien){const o=w.dashboardKategorieObjekt(k,48);assert(o.querySelectorAll('path').length>1,k);assert.equal(o.title,k);}
assert.equal(w.dashboardKategorieBild('Abos'),w.dashboardKategorieBild('Subscriptions'),'alter Name Abos');
assert.equal(w.dashboardKategorieBild('Gibt es nicht'),w.dashboardKategorieBild('Sonstiges'),'unbekannt = Sonstiges');
assert.equal(w.dashboardKategorieBild(null),w.dashboardKategorieBild('Sonstiges'));
if(app){
 const quelle=fs.readFileSync(app,'utf8');
 const block=n=>{let a=quelle.indexOf('= {',quelle.indexOf(n))+2,t=0,i=a;for(;;i++){if(quelle[i]==='{')t++;else if(quelle[i]==='}'&&--t===0)return JSON.parse(quelle.slice(a,i+1));}};
 const appSprites=block('const SPRITES'),appKategorien=block('export const KATEGORIEN');
 const dashKategorien=JSON.parse(js.match(/const KATEGORIEN = (\{.*?\});\n/)[1]);
 const dashSprites=JSON.parse(js.match(/const SPRITES = (\{.*?\});\n/)[1]);
 assert.deepEqual(dashKategorien,appKategorien,'Kategorien wie in der App');
 for(const [name,s] of Object.entries(dashSprites))assert.deepEqual(s,appSprites[name],`Objekt ${name} wie in der App`);
 console.log(`OK: Pixel-Objekte aller 12 Kategorien, Alias und Rückfall; identisch mit ${path.relative(dir,app)}.`);
}else{
 console.log('OK: Pixel-Objekte aller 12 Kategorien, Alias und Rückfall (App-Quelle nicht gefunden, Vergleich übersprungen).');
}
