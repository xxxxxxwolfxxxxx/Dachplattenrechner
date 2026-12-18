// Gewicht der Dacheindeckung per Link: Last je m² und für eine Dachfläche.
// Rechnet nur mit den Richtwerten aus src/data/eindeckungen.ts.

import { EINDECKUNGEN, type Eindeckung } from '../data/eindeckungen.ts';
import { dezimal, escapeHtml, feldWertText, liesLinkWerte, type AuswahlFeld, type LinkFeld } from './werte.ts';

export const GEWICHT_PFAD = '/tools/dacheindeckung-gewicht/';

/** Faustwert der Seite: 1 kN/m² ≈ 100 kg/m² */
export const KG_JE_KN = 100;
export const FLAECHE_M2 = { min: 0.1, max: 10000 } as const;

/** Gleiches Feld wie im Sparren-Rechner (gleicher Name, gleiche Werte). */
export const EINDECKUNG_FELD: AuswahlFeld = {
  art: 'auswahl',
  key: 'eindeckung',
  label: 'Eindeckung',
  optionen: EINDECKUNGEN.map((e) => ({ wert: e.id, label: `${e.label} (${dezimal(e.gewicht)} kN/m²)` })),
  pflicht: true,
};

export const GEWICHT_FELDER: readonly LinkFeld[] = [
  EINDECKUNG_FELD,
  {
    art: 'zahl',
    key: 'flaeche',
    label: 'Dachfläche (geneigt, wie eingedeckt)',
    einheit: 'm²',
    min: FLAECHE_M2.min,
    max: FLAECHE_M2.max,
    stellen: 2,
    pflicht: false,
  },
];

export const GEWICHT_BEISPIEL: readonly (readonly [string, string | number])[] = [
  ['eindeckung', 'dachziegel'],
  ['flaeche', 120],
];

export const GEWICHT_HINWEIS =
  'Richtwerte für die Vorbemessung inklusive Lattung bzw. Schalung, ohne Dämmung, Innenverkleidung und Photovoltaik. Maßgebend ist das Datenblatt des Produkts.';

export interface GewichtErgebnis {
  eindeckung: Eindeckung;
  /** m², null wenn nicht angegeben */
  flaeche: number | null;
  /** kN gesamt mit Rechenwert, von, bis (null ohne Fläche) */
  gesamtKn: { rechenwert: number; von: number; bis: number } | null;
}

export function berechneEindeckungsgewicht(id: string, flaeche: number | null): GewichtErgebnis | null {
  const eindeckung = EINDECKUNGEN.find((e) => e.id === id);
  if (!eindeckung) return null;
  const gesamtKn =
    flaeche === null
      ? null
      : { rechenwert: eindeckung.gewicht * flaeche, von: eindeckung.von * flaeche, bis: eindeckung.bis * flaeche };
  return { eindeckung, flaeche, gesamtKn };
}

const tausender = (x: number, stellen = 0) =>
  x.toLocaleString('de-DE', { minimumFractionDigits: stellen, maximumFractionDigits: stellen });

export const kgText = (kn: number) => `${tausender(Math.round(kn * KG_JE_KN))} kg`;
export const knText = (kn: number) => `${tausender(kn, 2)} kN`;

/** Ergebniszeilen als Text, gemeinsam für Seite und Server. */
export function gewichtZeilen(e: GewichtErgebnis): string[] {
  const { eindeckung: d } = e;
  const jeM2 = `Je m² Dachfläche: Rechenwert ${dezimal(d.gewicht)} kN/m² (${Math.round(d.gewicht * KG_JE_KN)} kg/m²), typische Spanne ${Math.round(d.von * KG_JE_KN)}–${Math.round(d.bis * KG_JE_KN)} kg/m². Enthalten: ${d.aufbau}.`;
  if (!e.gesamtKn || e.flaeche === null) return [jeM2];
  const { rechenwert, von, bis } = e.gesamtKn;
  return [
    `Gesamt für ${tausender(e.flaeche, e.flaeche % 1 ? 2 : 0)} m²: ${kgText(rechenwert)} (${knText(rechenwert)}), Spanne ${kgText(von)} bis ${kgText(bis)}.`,
    jeM2,
    `Rechnung: ${dezimal(d.gewicht)} kN/m² × ${dezimal(e.flaeche)} m² = ${knText(rechenwert)}; 1 kN ≈ ${KG_JE_KN} kg.`,
  ];
}

export function liesGewichtLink(params: URLSearchParams) {
  return liesLinkWerte(GEWICHT_FELDER, params);
}

const li = (text: string) => `<li>${escapeHtml(text)}</li>`;

export function gewichtLinkHtml(params: URLSearchParams): string {
  const link = liesGewichtLink(params);
  const angaben = GEWICHT_FELDER.filter((f) => f.key in link.werte).map((f) => li(`${f.label}: ${feldWertText(f, link.werte[f.key])}`));
  const probleme = [
    ...link.ungueltig.map(({ feld, grund }) => li(`${feld.key}: ${grund}`)),
    ...link.fehlend.map((feld) => li(`${feld.key} fehlt – ${feld.label}`)),
  ];
  const teile = [`<h2>Ergebnis für diesen Link</h2>`];
  if (angaben.length) teile.push(`<h3>Angaben aus dem Link</h3><ul>${angaben.join('')}</ul>`);
  if (probleme.length) {
    teile.push(
      `<div class="link-ergebnis-fehler" role="alert"><p><strong>Für ein Ergebnis fehlt oder stimmt nicht:</strong></p><ul>${probleme.join('')}</ul><p>Es wurde nichts berechnet.</p></div>`,
    );
  } else {
    const flaeche = typeof link.werte.flaeche === 'number' ? link.werte.flaeche : null;
    const e = berechneEindeckungsgewicht(String(link.werte.eindeckung), flaeche)!;
    const [erste, ...rest] = gewichtZeilen(e);
    teile.push(`<h3>Ergebnis: ${escapeHtml(e.eindeckung.label)}</h3><p><strong>${escapeHtml(erste)}</strong></p>`);
    if (rest.length) teile.push(`<ul>${rest.map(li).join('')}</ul>`);
    if (flaeche === null) teile.push(`<p>Für das Gesamtgewicht flaeche in m² angeben.</p>`);
  }
  teile.push(`<p class="link-ergebnis-hinweis"><strong>Hinweis:</strong> ${escapeHtml(GEWICHT_HINWEIS)}</p>`);
  return teile.join('');
}
