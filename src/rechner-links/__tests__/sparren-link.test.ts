import { describe, expect, test } from 'vitest';
import { EINDECKUNGEN } from '../../data/eindeckungen';
import { berechneSparren, pruefeQuerschnitte, schneelastSk } from '../../utils/sparren';
import { beispielPfad, rechnerFuerPfad, setzeLinkErgebnis } from '../index';
import { liesSparrenLink, sparrenEingabeAusLink, sparrenLinkHtml } from '../sparren';

const q = (text: string) => new URLSearchParams(text);
const VOLL = 'stuetzweite=4.5&abstand=0.8&neigung=35&eindeckung=dachziegel&zone=2&hoehe=300';

describe('Sparren-Link', () => {
  test('vollständiger Link rechnet wie berechneSparren mit denselben Werten', () => {
    const r = sparrenEingabeAusLink(liesSparrenLink(q(`${VOLL}&querschnittBreite=80&querschnittHoehe=200`)))!;
    const erwartet = berechneSparren({
      stuetzweite: 4.5,
      abstand: 0.8,
      neigung: 35,
      breite: 80,
      hoehe: 200,
      eindeckung: EINDECKUNGEN.find((e) => e.id === 'dachziegel')!.gewicht,
      sk: schneelastSk('2', 300),
      festigkeitsklasse: 'C24',
      nutzungsklasse: 1,
      hoeheNN: 300,
    });
    expect(berechneSparren(r.eingabe)).toEqual(erwartet);
    const html = sparrenLinkHtml(q(`${VOLL}&querschnittBreite=80&querschnittHoehe=200`));
    expect(html).toContain('Ergebnis für 8 × 20 cm');
    expect(html).toContain(`höchste Ausnutzung ${Math.round(erwartet.maxAusnutzung * 100)} %`);
    expect(html).toContain('ersetzt keinen Standsicherheitsnachweis'.replace('ersetzt', 'Ersetzt'));
  });

  test('ohne Querschnitt nur der Vergleich, Standardwerte als Annahme genannt', () => {
    const link = liesSparrenLink(q(VOLL));
    expect(link.annahmen.map((f) => f.key)).toEqual(['klasse', 'nkl']);
    const html = sparrenLinkHtml(q(VOLL));
    expect(html).not.toContain('Ergebnis für 8 × 20 cm');
    expect(html).toContain('Festigkeitsklasse: C24 (Konstruktionsvollholz KVH) (Annahme, nicht im Link angegeben)');
    const eingabe = sparrenEingabeAusLink(link)!.eingabe;
    const gruen = pruefeQuerschnitte(eingabe).find((z) => z.ampel === 'gruen')!;
    expect(html).toContain(`Kleinster geeigneter Standardquerschnitt (höchstens 80 % Ausnutzung): <strong>${gruen.breite / 10} × ${gruen.hoehe / 10} cm</strong>`);
  });

  test('alter Link der Ortsseiten: Werte übernommen, Fehlendes gemeldet, keine Beispielwerte', () => {
    const link = liesSparrenLink(q('zone=2&hoehe=450&ort=Mayen'));
    expect(link.hatRechenwerte).toBe(true);
    expect(link.fehlend.map((f) => f.key)).toEqual(['stuetzweite', 'abstand', 'neigung', 'eindeckung']);
    expect(sparrenEingabeAusLink(link)).toBeNull();
    const html = sparrenLinkHtml(q('zone=2&hoehe=450&ort=Mayen'));
    expect(html).toContain('Für ein Ergebnis fehlen');
    expect(html).toContain('Es wurde nichts berechnet.');
    expect(html).not.toContain('Standardquerschnitte im Vergleich');
  });

  test('ohne Rechenwerte bleibt die Seite statisch', () => {
    for (const text of ['', 'utm_source=chatgpt.com', 'gclid=abc', 'ort=Mayen', 'stuetzweite=']) {
      expect([text, liesSparrenLink(q(text)).hatRechenwerte]).toEqual([text, false]);
    }
  });

  test('Dezimalkomma und Punkt ergeben dasselbe', () => {
    expect(sparrenLinkHtml(q(VOLL.replace('4.5', '4,5')))).toBe(sparrenLinkHtml(q(VOLL)));
  });

  test('0 ist gültig, wo es fachlich passt', () => {
    const link = liesSparrenLink(q(VOLL.replace('neigung=35', 'neigung=0').replace('hoehe=300', 'hoehe=0')));
    expect(link.ungueltig).toEqual([]);
    expect(link.werte.neigung).toBe(0);
    expect(link.werte.hoehe).toBe(0);
    expect(liesSparrenLink(q(VOLL.replace('stuetzweite=4.5', 'stuetzweite=0'))).ungueltig.map((u) => u.feld.key)).toEqual(['stuetzweite']);
  });

  test('sehr große und ungültige Werte werden gemeldet, nicht ersetzt', () => {
    const link = liesSparrenLink(q(VOLL.replace('4.5', '1e9').replace('dachziegel', 'stroh').replace('zone=2', 'zone=9')));
    expect(link.ungueltig.map((u) => u.feld.key)).toEqual(['stuetzweite', 'eindeckung', 'zone']);
    expect(sparrenEingabeAusLink(link)).toBeNull();
    expect(liesSparrenLink(q(VOLL.replace('4.5', '99999999'))).ungueltig[0].grund).toBe('erlaubt 0,5 bis 12 m');
  });

  test('HTML im Parameter wird nie ungefiltert ausgegeben', () => {
    const boese = '<script>alert(1)</script>';
    const html = sparrenLinkHtml(q(`${VOLL}&ort=${encodeURIComponent(boese)}&eindeckung=${encodeURIComponent('<b>x</b>')}`));
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<b>x');
    expect(html).toContain('&lt;script&gt;');
  });

  test('halber Querschnitt gilt als fehlend', () => {
    const link = liesSparrenLink(q(`${VOLL}&querschnittBreite=80`));
    expect(link.fehlend.map((f) => f.key)).toEqual(['querschnittHoehe']);
  });

  test('Feldnamen ohne Rücksicht auf Groß- und Kleinschreibung', () => {
    const link = liesSparrenLink(q(`${VOLL}&querschnittbreite=80&QUERSCHNITTHOEHE=200`));
    expect(link.werte.querschnittBreite).toBe(80);
    expect(link.werte.querschnittHoehe).toBe(200);
  });

  test('Beispiel-Link rechnet vollständig', () => {
    const r = rechnerFuerPfad('/tools/sparren-rechner')!;
    const params = new URL(`https://x.test${beispielPfad(r)}`).searchParams;
    expect(r.hatRechenwerte(params)).toBe(true);
    expect(sparrenEingabeAusLink(liesSparrenLink(params))).not.toBeNull();
  });
});

describe('setzeLinkErgebnis', () => {
  test('ersetzt nur den Platzhalter und lässt $-Zeichen stehen', () => {
    const html = '<main><div id="link-ergebnis"></div><p>rest</p></main>';
    expect(setzeLinkErgebnis(html, '<p>$& $1</p>')).toBe(
      '<main><section id="link-ergebnis" class="link-ergebnis" aria-label="Ergebnis für diesen Link"><p>$& $1</p></section><p>rest</p></main>',
    );
    expect(setzeLinkErgebnis('<main></main>', 'x')).toBeNull();
  });
});
