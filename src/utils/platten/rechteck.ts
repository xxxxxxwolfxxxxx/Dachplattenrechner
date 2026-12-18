// Trapezplatten auf einer Rechteckfläche. Reine Rechnung ohne DOM.
// Aus public/tools-js/rechteck.js übernommen, Verhalten unverändert
// (Vergleich: __tests__/rechteck.test.ts gegen die Werte des alten Skripts).

export type Verlegerichtung = 'links' | 'rechts';

export interface RechteckEingabe {
  /** Breite der Fläche quer zu den Platten, m */
  breite: number;
  /** Höhe = Plattenlänge, m */
  hoehe: number;
  /** nutzbare Breite einer Platte, m */
  deckbreite: number;
  /** tatsächliche Breite einer Platte inkl. Überlappung, m */
  lieferbreite: number;
  richtung: Verlegerichtung;
}

export interface RechteckPlatte {
  plattenNr: number;
  /** Lage von links, m */
  von: number;
  bis: number;
  /** nur bei Verlegung von rechts: Abstand vom rechten Rand, m */
  vonRechts?: number;
  /** Zuschnittlänge, m */
  laenge: number;
  /** Lieferbreite, m */
  plattenbreite: number;
}

export interface RechteckErgebnis {
  platten: RechteckPlatte[];
  anzahlPlatten: number;
  /** Lieferbreite − Deckbreite, m */
  ueberlappung: number;
  /** Breite × Höhe, m² */
  flaeche: number;
  /** Wie weit die letzte Platte über den Rand hinausreicht, m (wird abgeschnitten oder steht über) */
  ueberstand: number;
  /** Gesamtlänge aller Platten, m */
  gesamtlaenge: number;
}

export function berechneRechteck(e: RechteckEingabe): RechteckErgebnis {
  const { breite, hoehe, deckbreite, lieferbreite, richtung } = e;
  const anzahl = Math.ceil((breite - lieferbreite + deckbreite) / deckbreite);
  const platten: RechteckPlatte[] = [];

  for (let i = 0; i < anzahl; i++) {
    const versatz = i === 0 ? 0 : i * deckbreite;
    if (richtung === 'links') {
      if (versatz < breite) {
        platten.push({
          plattenNr: i + 1,
          von: versatz,
          bis: Math.min(versatz + lieferbreite, breite),
          laenge: hoehe,
          plattenbreite: lieferbreite,
        });
      }
    } else {
      const von = Math.max(0, breite - versatz - lieferbreite);
      if (versatz < breite) {
        platten.push({ plattenNr: i + 1, vonRechts: versatz, von, bis: von + lieferbreite, laenge: hoehe, plattenbreite: lieferbreite });
      }
    }
  }

  const letzte = platten.length ? (platten.length - 1) * deckbreite + lieferbreite : 0;
  return {
    platten,
    anzahlPlatten: platten.length,
    ueberlappung: lieferbreite - deckbreite,
    flaeche: breite * hoehe,
    ueberstand: Math.max(0, letzte - breite),
    gesamtlaenge: platten.length * hoehe,
  };
}
