import { describe, expect, test } from 'vitest';
import { berechneRechteck } from '../../utils/platten/rechteck';
import { liesRechteckLink, rechteckLinkHtml } from '../rechteck';

const q = (t: string) => new URLSearchParams(t);

describe('Rechteck per Link', () => {
  test('10 × 8 m, 1,00/1,05: 10 Platten à 8 m, Überstand 0,05 m', () => {
    const html = rechteckLinkHtml(q('breite=10&hoehe=8&deckbreite=1&lieferbreite=1.05'));
    expect(html).toContain('10 Platten à 8,00 m</strong>, zusammen 80,00 m');
    expect(html).toContain('Verschnitt: Die letzte Platte steht 0,05 m über den Rand');
    expect(html).toContain('<td>10</td><td>9,00 – 10,00</td>');
  });

  test('gleiche Plattenzahl wie das Modul, auch von rechts', () => {
    const r = berechneRechteck({ breite: 6.3, hoehe: 4.25, deckbreite: 1.035, lieferbreite: 1.1, richtung: 'rechts' });
    const html = rechteckLinkHtml(q('breite=6,3&hoehe=4,25&deckbreite=1,035&lieferbreite=1,1&verlegerichtung=rechts'));
    expect(html).toContain(`${r.anzahlPlatten} Platten à 4,25 m`);
    expect(html).toContain('(von rechts 0,00)');
  });

  test('Standardwerte werden als Annahme genannt', () => {
    const link = liesRechteckLink(q('breite=5&hoehe=3'));
    expect(link.annahmen.map((f) => f.key)).toEqual(['deckbreite', 'lieferbreite', 'verlegerichtung']);
    expect(rechteckLinkHtml(q('breite=5&hoehe=3'))).toContain('Deckbreite der Platte: 1 m (Annahme');
  });

  test('fehlende, ungültige und widersprüchliche Werte', () => {
    expect(rechteckLinkHtml(q('breite=5'))).toContain('hoehe fehlt');
    expect(rechteckLinkHtml(q('breite=5&hoehe=3&deckbreite=1.1&lieferbreite=1'))).toContain('lieferbreite muss mindestens so groß wie deckbreite sein');
    expect(rechteckLinkHtml(q('breite=0&hoehe=3'))).toContain('breite: erlaubt 0,1 bis 100 m');
    expect(rechteckLinkHtml(q('breite=100&hoehe=3&deckbreite=0.1&lieferbreite=0.1'))).toContain('mehr als 300 Platten');
    expect(rechteckLinkHtml(q('breite=1e9&hoehe=3'))).toContain('Es wurde nichts berechnet');
  });

  test('statisch ohne Werte, HTML escaped', () => {
    expect(liesRechteckLink(q('utm_source=x&gclid=y')).hatRechenwerte).toBe(false);
    expect(rechteckLinkHtml(q(`breite=${encodeURIComponent('<i>')}&hoehe=2`))).not.toContain('<i>');
  });
});
