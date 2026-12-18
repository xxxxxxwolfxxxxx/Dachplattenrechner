import { describe, expect, test } from 'vitest';
import { EINDECKUNGEN } from '../../data/eindeckungen';
import { SPARREN_FELDER } from '../sparren';
import { EINDECKUNG_FELD, berechneEindeckungsgewicht, gewichtLinkHtml, gewichtZeilen, liesGewichtLink } from '../gewicht';

const q = (text: string) => new URLSearchParams(text);

describe('Gewicht der Dacheindeckung per Link', () => {
  test('Dachziegel auf 120 m²: 0,55 × 120 = 66 kN ≈ 6.600 kg', () => {
    const html = gewichtLinkHtml(q('eindeckung=dachziegel&flaeche=120'));
    expect(html).toContain('Gesamt für 120 m²: 6.600 kg (66,00 kN), Spanne 4.800 kg bis 6.600 kg.');
    expect(html).toContain('Rechnung: 0,55 kN/m² × 120,00 m² = 66,00 kN');
    expect(html).not.toContain('Annahme');
  });

  test('gleiche Zahlen wie die Tabelle auf der Seite (kg = kN × 100)', () => {
    for (const e of EINDECKUNGEN) {
      const [zeile] = gewichtZeilen(berechneEindeckungsgewicht(e.id, null)!);
      expect(zeile).toContain(`(${Math.round(e.gewicht * 100)} kg/m²), typische Spanne ${Math.round(e.von * 100)}–${Math.round(e.bis * 100)} kg/m²`);
    }
  });

  test('ohne Fläche nur Werte je m², mit Hinweis', () => {
    const html = gewichtLinkHtml(q('eindeckung=trapezblech'));
    expect(html).toContain('Je m² Dachfläche: Rechenwert 0,10 kN/m² (10 kg/m²)');
    expect(html).toContain('Für das Gesamtgewicht flaeche in m² angeben.');
  });

  test('Dezimalkomma und Großschreibung', () => {
    expect(gewichtLinkHtml(q('EINDECKUNG=sandwich&flaeche=12,5'))).toContain('Gesamt für 12,50 m²: 188 kg (1,88 kN)');
  });

  test('fehlende Eindeckung, ungültige Werte und Obergrenze', () => {
    expect(gewichtLinkHtml(q('flaeche=50'))).toContain('eindeckung fehlt');
    expect(liesGewichtLink(q('eindeckung=stroh&flaeche=0')).ungueltig.map((u) => u.feld.key)).toEqual(['eindeckung', 'flaeche']);
    expect(liesGewichtLink(q('eindeckung=schiefer&flaeche=100000')).ungueltig[0].grund).toBe('erlaubt 0,1 bis 10000 m²');
    expect(gewichtLinkHtml(q('eindeckung=schiefer&flaeche=1e9'))).toContain('Es wurde nichts berechnet');
  });

  test('ohne Rechenwerte statisch, HTML wird escaped', () => {
    expect(liesGewichtLink(q('utm_source=x&gclid=1')).hatRechenwerte).toBe(false);
    const html = gewichtLinkHtml(q(`eindeckung=${encodeURIComponent('<img src=x>')}`));
    expect(html).not.toContain('<img');
  });

  test('Sparren-Rechner nutzt dasselbe Feld eindeckung', () => {
    expect(SPARREN_FELDER.find((f) => f.key === 'eindeckung')).toBe(EINDECKUNG_FELD);
  });
});
