// Dachneigung per Link. Rechnet nur über src/utils/dachneigung.ts.

import { berechneNeigung, einordnung, type NeigungEingabe, type NeigungErgebnis } from '../utils/dachneigung.ts';
import { dezimal, escapeHtml, feldWertText, liesLinkWerte, type LinkFeld, type LinkWerte } from './werte.ts';

export const DACHNEIGUNG_PFAD = '/tools/dachneigung/';

export const DACHNEIGUNG_FELDER: readonly LinkFeld[] = [
  { art: 'zahl', key: 'grad', label: 'Dachneigung', einheit: '°', min: 0.01, max: 89.9, stellen: 2, pflicht: false },
  { art: 'zahl', key: 'prozent', label: 'Steigung', einheit: '%', min: 0.01, max: 10000, stellen: 2, pflicht: false },
  { art: 'zahl', key: 'hoehe', label: 'Höhe Traufe bis First', einheit: 'm', min: 0.01, max: 100, stellen: 3, pflicht: false },
  {
    art: 'zahl',
    key: 'breite',
    label: 'Waagerechte Breite (bei Satteldach halbe Gebäudebreite)',
    einheit: 'm',
    min: 0.01,
    max: 100,
    stellen: 3,
    pflicht: false,
  },
];

export const DACHNEIGUNG_BEISPIEL: readonly (readonly [string, string | number])[] = [
  ['hoehe', 2.8],
  ['breite', 4],
];

export interface DachneigungLink extends LinkWerte {
  eingabe: NeigungEingabe | null;
  /** Breite für die Sparrenlänge bei Grad oder Prozent */
  breiteZusatz: number | null;
  /** Grund, warum nicht gerechnet wird (zusätzlich zu fehlend/ungueltig) */
  konflikt: string | null;
}

const num = (w: LinkWerte['werte'], key: string): number | null => (typeof w[key] === 'number' ? (w[key] as number) : null);

export function liesDachneigungLink(params: URLSearchParams): DachneigungLink {
  const link = liesLinkWerte(DACHNEIGUNG_FELDER, params);
  const grad = num(link.werte, 'grad');
  const prozent = num(link.werte, 'prozent');
  const hoehe = num(link.werte, 'hoehe');
  const breite = num(link.werte, 'breite');
  const basis = { ...link, eingabe: null, breiteZusatz: null, konflikt: null };
  const ungueltigeKeys = new Set(link.ungueltig.map((u) => u.feld.key));
  const angegeben = (['grad', 'prozent', 'hoehe'] as const).filter((k) => num(link.werte, k) !== null || ungueltigeKeys.has(k));
  if (angegeben.length > 1) {
    return { ...basis, konflikt: `Nur eine Ausgangsangabe: grad, prozent oder hoehe mit breite (angegeben: ${angegeben.join(', ')}).` };
  }
  if (angegeben.length === 0) {
    return { ...basis, konflikt: link.hatRechenwerte ? 'Es fehlt grad, prozent oder hoehe (mit breite).' : null };
  }
  if (link.ungueltig.length) return basis;
  if (grad !== null) return { ...basis, eingabe: { art: 'grad', wert: grad }, breiteZusatz: breite };
  if (prozent !== null) return { ...basis, eingabe: { art: 'prozent', wert: prozent }, breiteZusatz: breite };
  if (breite === null) return { ...basis, konflikt: 'Zur Höhe fehlt breite in m.' };
  return { ...basis, eingabe: { art: 'massen', hoehe: hoehe!, breite } };
}

/** Ergebnis wie auf der Seite, inklusive Sparrenlänge aus der Zusatzbreite. */
export function dachneigungErgebnis(link: DachneigungLink): (NeigungErgebnis & { sparren?: number }) | null {
  if (!link.eingabe) return null;
  const e = berechneNeigung(link.eingabe);
  if (!e) return null;
  const sparren = e.sparrenlaenge ?? (link.breiteZusatz !== null ? link.breiteZusatz * e.flaechenfaktor : undefined);
  return { ...e, sparren };
}

const li = (text: string) => `<li>${escapeHtml(text)}</li>`;

export function dachneigungLinkHtml(params: URLSearchParams): string {
  const link = liesDachneigungLink(params);
  const teile = [`<h2>Ergebnis für diesen Link</h2>`];
  const angaben = DACHNEIGUNG_FELDER.filter((f) => f.key in link.werte).map((f) => li(`${f.label}: ${feldWertText(f, link.werte[f.key])}`));
  if (angaben.length) teile.push(`<h3>Angaben aus dem Link</h3><ul>${angaben.join('')}</ul>`);
  const e = dachneigungErgebnis(link);
  const probleme = [...link.ungueltig.map(({ feld, grund }) => li(`${feld.key}: ${grund}`)), ...(link.konflikt ? [li(link.konflikt)] : [])];
  if (!e || probleme.length) {
    teile.push(
      `<div class="link-ergebnis-fehler" role="alert"><p><strong>Für ein Ergebnis fehlt oder stimmt nicht:</strong></p><ul>${probleme.join('')}</ul><p>Es wurde nichts berechnet.</p></div>`,
    );
    return teile.join('');
  }
  const zeilen = [
    `Neigung: ${dezimal(e.grad, 2)}°`,
    `Steigung: ${dezimal(e.prozent, 1)} % (${dezimal(e.gefaelleCmProM, 1)} cm Höhe je m Breite)`,
    `Verhältnis: 1 : ${dezimal(e.verhaeltnis, 2)}`,
    `Flächenfaktor: ${dezimal(e.flaechenfaktor, 3)} (Dachfläche = Grundfläche × Faktor)`,
    ...(e.sparren !== undefined ? [`Sparrenlänge ohne Überstand: ${dezimal(e.sparren, 2)} m`] : []),
  ];
  teile.push(
    `<h3>Ergebnis: ${escapeHtml(einordnung(e.grad).label)}</h3><ul>${zeilen.map(li).join('')}</ul>`,
    `<h3>Rechenweg</h3><ul>${li(
      link.eingabe!.art === 'massen'
        ? `Neigung = arctan(Höhe / Breite) = arctan(${dezimal(link.eingabe!.hoehe, 3)} / ${dezimal(link.eingabe!.breite, 3)})`
        : link.eingabe!.art === 'prozent'
          ? `Neigung = arctan(Steigung / 100)`
          : `Steigung = tan(Neigung) × 100`,
    )}${li('Flächenfaktor = 1 / cos(Neigung); Sparrenlänge = Breite × Flächenfaktor')}</ul>`,
  );
  return teile.join('');
}
