import { describe, expect, test } from 'vitest';
import { berechneUWert } from '../../utils/u-wert';
import { liesUWertLink, schichtenFuerRechnung, uWertLinkHtml } from '../u-wert';

const q = (text: string) => new URLSearchParams(text);
const STANDARD = 'schicht=gipskarton:12.5&schicht=vapor-barrier:1&schicht=mineral-wool-035:160&schicht=usb-diffoff:1&schicht=wood-soft:20';

describe('U-Wert-Link', () => {
  test('Standardaufbau als Dach: Handrechnung 0,203 W/(m²K)', () => {
    const html = uWertLinkHtml(q(`bauteil=dach&${STANDARD}`));
    expect(html).toContain('U-Wert: 0,203 W/(m²K)');
    expect(html).toContain('R_T = R_si + Σ(d/λ) + R_se = 0,10 + 4,793 + 0,04 = 4,933 m²K/W');
    expect(html).toContain('Erfüllt den Sanierungs-Höchstwert');
    expect(html).toContain('Kein Tauwasser');
  });

  test('Link rechnet wie das Modul mit denselben Schichten', () => {
    const link = liesUWertLink(q(STANDARD));
    const { U } = berechneUWert(schichtenFuerRechnung(link.schichten), 'ROOF');
    expect(uWertLinkHtml(q(STANDARD))).toContain(`U-Wert: ${U.toFixed(3).replace('.', ',')} W/(m²K)`);
  });

  test('Standardwerte für Bauteil und Klima werden als Annahme genannt', () => {
    const link = liesUWertLink(q(STANDARD));
    expect(link.annahmen.map((f) => f.key)).toEqual(['bauteil', 'ti', 'ta', 'phii', 'phia']);
    expect(uWertLinkHtml(q(STANDARD))).toContain('Bauteil: Dach / Decke (Wärmestrom nach oben) (Annahme, nicht im Link angegeben)');
  });

  test('Tauwasser bei dichter Folie außen', () => {
    const html = uWertLinkHtml(q('schicht=gipskarton:12.5&schicht=mineral-wool-035:200&schicht=pe-folie:0.2&schicht=wood-soft:24'));
    expect(html).toContain('Tauwasser möglich');
  });

  test('Dezimalkomma, eigenes λ und Groß-/Kleinschreibung', () => {
    const link = liesUWertLink(q('SCHICHT=Mineral-Wool-035:160,5:0,032'));
    expect(link.ungueltig).toEqual([]);
    expect(link.schichten[0]).toMatchObject({ dicke: 160.5, lambda: 0.032, lambdaEigen: true, muEigen: false });
    expect(liesUWertLink(q('schicht=osb:18:0.13:200')).schichten[0]).toMatchObject({ mu: 200, muEigen: true, lambdaEigen: false });
  });

  test('ohne Schicht wird nichts berechnet, ohne Rechenwerte bleibt es statisch', () => {
    expect(liesUWertLink(q('bauteil=wand')).fehlend.map((f) => f.key)).toEqual(['schicht']);
    expect(uWertLinkHtml(q('bauteil=wand'))).toContain('Es wurde nichts berechnet');
    for (const text of ['', 'utm_source=x', 'schicht=']) expect([text, liesUWertLink(q(text)).hatRechenwerte]).toEqual([text, false]);
  });

  test('ungültige Schichten, Grenzen und zu viele Schichten', () => {
    const fehler = (text: string) => liesUWertLink(q(text)).ungueltig.map((u) => u.grund);
    expect(fehler('schicht=pappkarton:100')).toEqual(['Schicht 1: unbekanntes Material (Liste in /llms.txt)']);
    expect(fehler('schicht=osb:0')).toEqual(['Schicht 1: Dicke 0,1 bis 1000 mm']);
    expect(fehler('schicht=osb:1e9')).toEqual(['Schicht 1: Dicke 0,1 bis 1000 mm']);
    expect(fehler('schicht=osb:20:0')).toEqual(['Schicht 1: λ 0,001 bis 500 W/(m·K)']);
    expect(fehler('schicht=osb')).toEqual(['Schicht 1: Format Material:Dicke, Material:Dicke:λ oder Material:Dicke:λ:μ']);
    expect(fehler('schicht=osb:20:0.13:-1')).toEqual(['Schicht 1: μ 0 bis 1.000.000']);
    expect(fehler(Array.from({ length: 16 }, () => 'schicht=osb:10').join('&'))).toEqual(['höchstens 15 Schichten, angegeben 16']);
    expect(liesUWertLink(q(`${STANDARD}&ti=99`)).ungueltig.map((u) => u.feld.key)).toEqual(['ti']);
  });

  test('0 °C und 0 % sind gültig', () => {
    const link = liesUWertLink(q(`${STANDARD}&ta=0&phia=0`));
    expect(link.ungueltig).toEqual([]);
    expect(link.werte.ta).toBe(0);
  });

  test('HTML im Parameter wird nicht ausgegeben', () => {
    const html = uWertLinkHtml(q(`schicht=${encodeURIComponent('<script>x</script>:10')}&bauteil=${encodeURIComponent('<b>')}`));
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>');
  });
});

describe('uWertLinkAus', () => {
  test('Link aus dem Zustand liest sich zurück in denselben Aufbau', async () => {
    const { uWertLinkAus } = await import('../u-wert');
    const pfad = uWertLinkAus({
      bauteil: 'WALL',
      ti: 21,
      ta: -10,
      phii: 55,
      phia: 80,
      schichten: [
        { id: 'gipskarton', dicke: 12.5, lambda: 0.21, mu: 10 },
        { id: 'mineral-wool-035', dicke: 160, lambda: 0.032, mu: 1 },
        { id: 'osb', dicke: 18, lambda: 0.13, mu: 200 },
      ],
    });
    expect(pfad).toBe('/tools/u-wert/?bauteil=wand&ti=21&ta=-10&phii=55&schicht=gipskarton:12.5&schicht=mineral-wool-035:160:0.032&schicht=osb:18:0.13:200');
    const link = liesUWertLink(new URL(`https://x.test${pfad}`).searchParams);
    expect(link.ungueltig).toEqual([]);
    expect(link.werte).toMatchObject({ bauteil: 'wand', ti: 21, ta: -10, phii: 55, phia: 80 });
    expect(link.schichten.map((s) => [s.material.id, s.dicke, s.lambda, s.mu])).toEqual([
      ['gipskarton', 12.5, 0.21, 10],
      ['mineral-wool-035', 160, 0.032, 1],
      ['osb', 18, 0.13, 200],
    ]);
  });
});
