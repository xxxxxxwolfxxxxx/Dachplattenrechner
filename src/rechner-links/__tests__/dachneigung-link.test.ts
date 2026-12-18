import { describe, expect, test } from 'vitest';
import { berechneNeigung } from '../../utils/dachneigung';
import { dachneigungErgebnis, dachneigungLinkHtml, liesDachneigungLink } from '../dachneigung';

const q = (text: string) => new URLSearchParams(text);

describe('Dachneigung per Link', () => {
  test('Höhe 2,8 m, Breite 4 m: arctan(0,7) = 34,99°, Sparren 4,88 m', () => {
    const html = dachneigungLinkHtml(q('hoehe=2.8&breite=4'));
    expect(html).toContain('Neigung: 34,99°');
    expect(html).toContain('Steigung: 70,0 %');
    expect(html).toContain('Verhältnis: 1 : 1,43');
    expect(html).toContain('Flächenfaktor: 1,221');
    expect(html).toContain('Sparrenlänge ohne Überstand: 4,88 m');
    expect(html).toContain('Ergebnis: Geneigtes Dach');
  });

  test('gleiches Ergebnis wie das Modul der Seite', () => {
    const e = dachneigungErgebnis(liesDachneigungLink(q('grad=35&breite=4')))!;
    const m = berechneNeigung({ art: 'grad', wert: 35 })!;
    expect(e.prozent).toBe(m.prozent);
    expect(e.sparren).toBeCloseTo(4 * m.flaechenfaktor, 12);
  });

  test('Prozent mit Komma, Grad ohne Breite ohne Sparrenlänge', () => {
    expect(dachneigungLinkHtml(q('prozent=8,75'))).toContain('Neigung: 5,00°');
    expect(dachneigungLinkHtml(q('grad=3'))).toContain('Ergebnis: Flachdach');
    expect(dachneigungLinkHtml(q('grad=3'))).not.toContain('Sparrenlänge ohne Überstand');
  });

  test('widersprüchliche oder unvollständige Angaben werden gemeldet', () => {
    expect(dachneigungLinkHtml(q('grad=30&prozent=50'))).toContain('Nur eine Ausgangsangabe');
    expect(dachneigungLinkHtml(q('hoehe=2'))).toContain('Zur Höhe fehlt breite');
    expect(dachneigungLinkHtml(q('breite=4'))).toContain('Es fehlt grad, prozent oder hoehe');
    expect(dachneigungLinkHtml(q('grad=0'))).toContain('grad: erlaubt 0,01 bis 89,9 °');
    expect(dachneigungLinkHtml(q('grad=90'))).toContain('Es wurde nichts berechnet');
    expect(dachneigungLinkHtml(q('hoehe=1e9&breite=4'))).toContain('hoehe: keine Zahl');
  });

  test('statisch ohne Rechenwerte, HTML escaped', () => {
    expect(liesDachneigungLink(q('utm_source=x')).hatRechenwerte).toBe(false);
    expect(dachneigungLinkHtml(q(`grad=${encodeURIComponent('<b>1</b>')}`))).not.toContain('<b>1');
  });
});
