import { describe, expect, test } from 'vitest';
import { berechneRechteck, type RechteckEingabe } from '../rechteck';
// Ausgaben von public/tools-js/rechteck.js (berechneRechteck) vor der Umstellung, 2026-12-18
import alt from './fixtures/rechteck-alt.json';

/** Ergebnis im Format des alten Skripts (Zahlen als toFixed(2)-Text). */
function wieAlt(e: RechteckEingabe) {
  const r = berechneRechteck(e);
  return {
    schnittliste: r.platten.map((p) => ({
      plattenNr: p.plattenNr,
      ...(p.vonRechts !== undefined ? { positionVonRechts: p.vonRechts.toFixed(2) } : {}),
      positionVonLinks: p.von.toFixed(2),
      positionBis: p.bis.toFixed(2),
      benoetigteLaenge: p.laenge.toFixed(2),
      plattenbreite: p.plattenbreite.toFixed(2),
      richtung: e.richtung,
    })),
    anzahlPlatten: r.anzahlPlatten,
  };
}

describe('Rechteck wie das alte Skript', () => {
  test.each(alt)('$eingabe.breite × $eingabe.hoehe, $eingabe.deckbreite/$eingabe.lieferbreite, $eingabe.richtung', ({ eingabe, erwartet }) => {
    expect(wieAlt(eingabe as RechteckEingabe)).toEqual(erwartet);
  });
});

describe('Rechteck Zusatzwerte', () => {
  test('10 m breit, Deckbreite 1,00, Lieferbreite 1,05: 10 Platten, 0,05 m Überstand', () => {
    const r = berechneRechteck({ breite: 10, hoehe: 8, deckbreite: 1, lieferbreite: 1.05, richtung: 'links' });
    expect(r.anzahlPlatten).toBe(10);
    expect(r.ueberstand).toBeCloseTo(0.05, 10);
    expect(r.gesamtlaenge).toBe(80);
    expect(r.flaeche).toBe(80);
  });
});
