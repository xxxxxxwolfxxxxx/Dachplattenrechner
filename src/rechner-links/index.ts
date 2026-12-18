// Verzeichnis aller Rechner, die per Link ein Ergebnis im Server-HTML liefern.
// Gemeinsame Quelle für Edge Function, Link-Anleitung auf den Seiten und /llms.txt.

import {
  SPARREN_BEISPIEL,
  SPARREN_FELDER,
  SPARREN_PFAD,
  STANDSICHERHEIT_HINWEIS,
  liesSparrenLink,
  sparrenLinkHtml,
} from './sparren.ts';
import {
  SCHICHT_FELD,
  U_WERT_BEISPIEL,
  U_WERT_FELDER,
  U_WERT_HINWEIS,
  U_WERT_PFAD,
  liesUWertLink,
  uWertLinkHtml,
} from './u-wert.ts';
import {
  DACHNEIGUNG_BEISPIEL,
  DACHNEIGUNG_FELDER,
  DACHNEIGUNG_PFAD,
  dachneigungLinkHtml,
  liesDachneigungLink,
} from './dachneigung.ts';
import { PLATTEN_HINWEIS, RECHTECK_BEISPIEL, RECHTECK_FELDER, RECHTECK_PFAD, liesRechteckLink, rechteckLinkHtml } from './rechteck.ts';
import { GEWICHT_BEISPIEL, GEWICHT_FELDER, GEWICHT_HINWEIS, GEWICHT_PFAD, gewichtLinkHtml, liesGewichtLink } from './gewicht.ts';
import { MATERIALIEN, MATERIAL_KATEGORIEN } from '../data/u-wert-materialien.ts';
import { escapeHtml, type LinkFeld } from './werte.ts';

export const SITE_URL = 'https://dachplattenrechner.de';

export interface RechnerLink {
  id: string;
  /** Hauptadresse mit Schrägstrich am Ende, z. B. /tools/sparren-rechner/ */
  pfad: string;
  titel: string;
  felder: readonly LinkFeld[];
  /** Beispiel-Parameter in Reihenfolge (Schlüssel dürfen sich wiederholen). */
  beispiel: readonly (readonly [string, string | number])[];
  /** Erlaubte Werte, die zu lang für die Parameterliste sind (z. B. Material-Ids). */
  werteListen?: readonly { titel: string; eintraege: readonly { wert: string; label: string }[] }[];
  /** Was für ein Ergebnis angegeben sein muss. */
  angaben: string;
  /** Pflichthinweis (z. B. Statik), erscheint in Anleitung und llms.txt. */
  hinweis?: string;
  /** Ob die URL einen Rechenwert enthält (sonst bleibt die Seite statisch). */
  hatRechenwerte: (params: URLSearchParams) => boolean;
  /** Ergebnis-Abschnitt als HTML (alle URL-Inhalte escaped). */
  ergebnisHtml: (params: URLSearchParams) => string;
}

export const RECHNER_LINKS: readonly RechnerLink[] = [
  {
    id: 'sparren',
    pfad: SPARREN_PFAD,
    titel: 'Sparren-Rechner (Querschnitt und Tragfähigkeit)',
    felder: SPARREN_FELDER,
    beispiel: Object.entries(SPARREN_BEISPIEL),
    angaben:
      'Stützweite, Abstand, Neigung, Eindeckung, Schneelastzone und Höhe über NN. Mit querschnittBreite und querschnittHoehe wird zusätzlich dein Querschnitt geprüft, ohne sie nur alle Standardquerschnitte.',
    hinweis: STANDSICHERHEIT_HINWEIS,
    hatRechenwerte: (params) => liesSparrenLink(params).hatRechenwerte,
    ergebnisHtml: sparrenLinkHtml,
  },
  {
    id: 'u-wert',
    pfad: U_WERT_PFAD,
    titel: 'U-Wert-Rechner mit Tauwasserprüfung',
    felder: [...U_WERT_FELDER, SCHICHT_FELD],
    beispiel: U_WERT_BEISPIEL,
    angaben:
      'mindestens eine Schicht (schicht=Material:Dicke in mm, je Schicht ein Parameter, von innen nach außen). Bauteil und Klima sind optional.',
    hinweis: U_WERT_HINWEIS,
    werteListen: [
      {
        titel: 'Material-Ids für schicht',
        eintraege: MATERIALIEN.map((m) => ({
          wert: m.id,
          label: `${m.name} (λ ${String(m.lambda).replace('.', ',')}, ${MATERIAL_KATEGORIEN[m.kategorie]})`,
        })),
      },
    ],
    hatRechenwerte: (params) => liesUWertLink(params).hatRechenwerte,
    ergebnisHtml: uWertLinkHtml,
  },
  {
    id: 'gewicht',
    pfad: GEWICHT_PFAD,
    titel: 'Gewicht der Dacheindeckung',
    felder: GEWICHT_FELDER,
    beispiel: GEWICHT_BEISPIEL,
    angaben: 'die Eindeckung. Mit flaeche in m² kommt das Gesamtgewicht dazu, ohne nur der Wert je m².',
    hinweis: GEWICHT_HINWEIS,
    hatRechenwerte: (params) => liesGewichtLink(params).hatRechenwerte,
    ergebnisHtml: gewichtLinkHtml,
  },
  {
    id: 'dachneigung',
    pfad: DACHNEIGUNG_PFAD,
    titel: 'Dachneigung: Grad, Prozent, Verhältnis und Sparrenlänge',
    felder: DACHNEIGUNG_FELDER,
    beispiel: DACHNEIGUNG_BEISPIEL,
    angaben:
      'genau eine Ausgangsangabe: grad, prozent oder hoehe zusammen mit breite. breite zu grad oder prozent liefert zusätzlich die Sparrenlänge.',
    hatRechenwerte: (params) => liesDachneigungLink(params).hatRechenwerte,
    ergebnisHtml: dachneigungLinkHtml,
  },
  {
    id: 'rechteck',
    pfad: RECHTECK_PFAD,
    titel: 'Trapezplatten für Rechteck- und Quadratflächen (Schnittliste)',
    felder: RECHTECK_FELDER,
    beispiel: RECHTECK_BEISPIEL,
    angaben: 'breite und hoehe in m. Deckbreite, Lieferbreite und Verlegerichtung sind optional.',
    hinweis: PLATTEN_HINWEIS,
    hatRechenwerte: (params) => liesRechteckLink(params).hatRechenwerte,
    ergebnisHtml: rechteckLinkHtml,
  },
];

/** Pfad vereinheitlichen: /tools/sparren-rechner → /tools/sparren-rechner/ */
const normalisiere = (pfad: string) => (pfad.endsWith('/') ? pfad : `${pfad}/`);

export function rechnerFuerPfad(pfad: string): RechnerLink | undefined {
  const p = normalisiere(pfad);
  return RECHNER_LINKS.find((r) => r.pfad === p);
}

/** Relativer Beispiel-Link, z. B. /tools/sparren-rechner/?stuetzweite=4.5&… */
export function beispielPfad(r: RechnerLink): string {
  // Doppelpunkt bleibt lesbar (schicht=gipskarton:12.5), ist in der Query erlaubt
  const query = new URLSearchParams(r.beispiel.map(([k, v]) => [k, String(v)])).toString().replace(/%3A/g, ':');
  return `${r.pfad}?${query}`;
}

/** Platzhalter in den Seiten, den die Edge Function füllt. */
export const LINK_ERGEBNIS_PLATZHALTER = /<div id="link-ergebnis"[^>]*><\/div>/;

/** Setzt den Ergebnis-Abschnitt an die Stelle des Platzhalters. null, wenn die Seite keinen hat. */
export function setzeLinkErgebnis(html: string, inhalt: string): string | null {
  if (!LINK_ERGEBNIS_PLATZHALTER.test(html)) return null;
  const abschnitt = `<section id="link-ergebnis" class="link-ergebnis" aria-label="Ergebnis für diesen Link">${inhalt}</section>`;
  // Funktion als Ersatz, damit $-Zeichen im Inhalt nicht als Rückverweis gelten
  return html.replace(LINK_ERGEBNIS_PLATZHALTER, () => abschnitt);
}

export { escapeHtml };
