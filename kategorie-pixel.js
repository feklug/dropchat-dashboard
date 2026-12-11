// Pixel-Objekte je Kategorie wie in der App: übernommen aus dem App-Repo src/ui/Pixel.tsx (SPRITES, KATEGORIEN, ALIAS),
// Stand 11.12.2026. Ändern sich die Objekte dort, hier neu übernehmen. Ohne Händler-Logo zeigt die App dieses Objekt
// (HaendlerIcon → KategorieObjekt); das Dashboard macht es genauso. Gezeichnet als SVG, ein Pfad je Farbe.
(function () {
  'use strict';
  const SPRITES = {"apfel":{"zeilen":[".....b.gg...","......bg....","..oooobooo..",".ommmmmmmmo.","omhmmmmmmmno","omhmmmmmmmno","ommmmmmmmmno","ommmmmmmmmno",".ommmmmmmno.",".ommmmmmnno.","..omnoonno..","...oo..oo..."],"farben":{"o":"#16130F","m":"#D93A22","n":"#A22F1D","h":"#FBF6EC","g":"#4E8F3A","b":"#7E4526"}},"haus":{"zeilen":[".....oo.....","....ommo....","...ommmno...","..ommmmmno..",".oooooooooo.","..ohhhhhho..","..ohyyhhho..","..ohyyhnno..","..ohhhhnno..","..ohhhhnno..","..oooooooo.."],"farben":{"o":"#16130F","m":"#3E5DA8","n":"#33487D","h":"#FBF6EC","y":"#F4C04E"}},"kapsel":{"zeilen":["........oo..","......oolmo.",".....ollmmmo","....ollmmmno","...oolmmmno.","..owwommnno.",".owwhhonno..",".owhhhhoo...","owhhhhko....","ohhhhko.....",".ohhoo......","..oo........"],"farben":{"o":"#16130F","k":"#D2CDC4","m":"#4FAE95","n":"#3F836F","l":"#99D0C2","h":"#FBF6EC","w":"#FFFFFF"}},"koffer":{"zeilen":["....oooo....","...o....o...",".oooooooooo.",".olmmmmmmmo.",".omnmmmmnmo.",".omnmmmmnmo.",".oooooooooo.",".omnmrrmnmo.",".omnmrrmnmo.",".ommmmmmmmo.",".oooooooooo.","..o......o.."],"farben":{"o":"#16130F","m":"#7DB2D8","n":"#6085A0","l":"#B4D2E8","r":"#D93A22"}},"leute":{"zeilen":["...oo.........","..ollo........",".ollllo..oo...",".ollllo.olmo..","..ollo.ommmno.","...oo..ommmno.","........omno..","..oooo...oo...",".ollllo.......","ollllllooooo..","ollllllommmmo.","olllllommmmmno","oooooooooooooo"],"farben":{"o":"#16130F","m":"#2E6E74","n":"#275558","l":"#86ABAE"}},"schwein":{"zeilen":["......oo......",".....oyyo.....",".....owyo.oo..","....oooooomo..","..oommnnmmmmo.","oolmmmmmmmkoo.","oolmmmmmmmmnko",".ommmmmmmmmoo.","..ommmmmmmno..","..ommoooommo..","..ommo..ommo..","..oooo..oooo.."],"farben":{"o":"#16130F","k":"#16130F","m":"#EE9DB0","n":"#B27683","l":"#F5C6D1","w":"#FFFFFF","y":"#F4B63A"}},"spritz":{"zeilen":[".oooooooooo.",".ohhhhhhhho.",".ollllllllo.",".ohmyyymmno.",".ohmyzymmno.","..omyyymno..","...ommmno...","....onno....",".....oo.....",".....oo.....","...oooooo..."],"farben":{"o":"#16130F","m":"#EC7A2E","n":"#B05D25","l":"#F4B286","h":"#FBF6EC","y":"#F7A23B","z":"#FCDCAE"}},"taxi":{"zeilen":["......oo......",".....ohho.....","...oooooooo...","..offoffffo...",".ommmmmmmmmmmo","ormmmmmmmmmmho","onnnnnnnnnnnno","ookhkooookhkoo","..kkk....kkk.."],"farben":{"o":"#16130F","k":"#16130F","m":"#F2BE2E","n":"#B48E25","h":"#FBF6EC","f":"#46505A","r":"#D93A22"}},"ticket":{"zeilen":["oooo.ooooooooo","ommmommmmmmmmo","ommmhmmmmhmmmo","ohhmmmmmhhhmmo","ommmhmmhhhhhmo","ohhmmmmmhhhmmo","ommmhmmmhmhmmo","onnnonnnnnnnno","oooo.ooooooooo"],"farben":{"o":"#16130F","m":"#B8456E","n":"#8B3753","h":"#FBF6EC"}},"tropfen":{"zeilen":["....oo....","...ommo...","...ommo...","..ommmmo..","..ommmmo..",".olmmmmmo.",".olmmmmmo.","olmmmmmmno","olmmmmmmno","ommmmmmmno","ommmmmmnno",".ommmmnno.","..oooooo.."],"farben":{"o":"#16130F","m":"#A39C8F","n":"#7C766B","l":"#CAC6BE"}},"tuete":{"zeilen":["....oooo....","...o....o...","...o....o...",".oooooooooo.",".ohmmmmmmmo.",".ommmmmmmno.",".ommmhhmmno.",".ommmhhmmno.",".ommmmmmmno.",".ommmmmmmno.",".oooooooooo."],"farben":{"o":"#16130F","m":"#B07A48","n":"#855D38","h":"#FBF6EC"}},"tv":{"zeilen":["...o....o...","....o..o....",".....oo.....","oooooooooooo","ommmhmmmmhho","ommmhhmmmkho","ommmhhhmmhho","ommmhhmmmkho","ommmhmmmmhho","oooooooooooo",".o........o."],"farben":{"o":"#16130F","k":"#16130F","m":"#3A342D","h":"#FBF6EC"}}};
  const KATEGORIEN = {"Lebensmittel":{"bild":"apfel","farbe":"#D93A22"},"Ausgehen":{"bild":"spritz","farbe":"#EC7A2E"},"Mobilität":{"bild":"taxi","farbe":"#F2BE2E"},"Shopping":{"bild":"tuete","farbe":"#B07A48"},"Wohnen":{"bild":"haus","farbe":"#3E5DA8"},"Gesundheit":{"bild":"kapsel","farbe":"#4FAE95"},"Reisen":{"bild":"koffer","farbe":"#7DB2D8"},"Personen":{"bild":"leute","farbe":"#2E6E74"},"Freizeit & Kultur":{"bild":"ticket","farbe":"#B8456E"},"Sparen/Finanzen":{"bild":"schwein","farbe":"#EE9DB0"},"Subscriptions":{"bild":"tv","farbe":"#3A342D"},"Sonstiges":{"bild":"tropfen","farbe":"#A39C8F"}};
  const ALIAS = {"Abos":"Subscriptions","Überweisung an Personen":"Personen"};
  const SVG = 'http://www.w3.org/2000/svg';

  /** Objekt-Name zur Kategorie (Name wie in der Tabelle `category`); unbekannt → Sonstiges. */
  function bildFuer(name) {
    const n = name ? (ALIAS[name] ?? name) : 'Sonstiges';
    return (KATEGORIEN[n] ?? KATEGORIEN.Sonstiges).bild;
  }

  /** Größte ganzzahlige Pixelgröße, die in den Rahmen passt (14 Spalten als Maß), wie pixelFuer in der App. */
  const pixelFuer = (groesse) => Math.max(2, Math.floor((groesse - 4) / 14));

  /** Kategorie als Objekt im Rahmen (Creme, Kontur Tinte), wie KategorieObjekt in der App. */
  function kategorieObjekt(kategorie, groesse = 48) {
    const s = SPRITES[bildFuer(kategorie)] ?? SPRITES.tropfen;
    const p = pixelFuer(groesse);
    const breite = s.zeilen[0].length, hoehe = s.zeilen.length;
    const pfade = {};
    s.zeilen.forEach((zeile, y) => {
      for (let x = 0; x < zeile.length; x++) {
        const c = zeile[x];
        if (s.farben[c]) pfade[c] = (pfade[c] ?? '') + `M${x} ${y}h1v1h-1z`;
      }
    });
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('width', String(breite * p));
    svg.setAttribute('height', String(hoehe * p));
    svg.setAttribute('viewBox', `0 0 ${breite} ${hoehe}`);
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    for (const [c, d] of Object.entries(pfade)) {
      const pfad = document.createElementNS(SVG, 'path');
      pfad.setAttribute('d', d);
      pfad.setAttribute('fill', s.farben[c]);
      svg.append(pfad);
    }
    const rahmen = document.createElement('span');
    rahmen.className = 'kategorie-objekt';
    rahmen.style.borderRadius = groesse >= 64 ? '16px' : '12px';
    rahmen.title = kategorie || 'Sonstiges';
    rahmen.append(svg);
    return rahmen;
  }

  window.dashboardKategorieObjekt = kategorieObjekt;
  window.dashboardKategorieBild = bildFuer;
})();
