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
import { escapeHtml, type LinkFeld } from './werte.ts';

export const SITE_URL = 'https://dachplattenrechner.de';

export interface RechnerLink {
  id: string;
  /** Hauptadresse mit Schrägstrich am Ende, z. B. /tools/sparren-rechner/ */
  pfad: string;
  titel: string;
  felder: readonly LinkFeld[];
  beispiel: Readonly<Record<string, string | number>>;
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
    beispiel: SPARREN_BEISPIEL,
    angaben:
      'Stützweite, Abstand, Neigung, Eindeckung, Schneelastzone und Höhe über NN. Mit querschnittBreite und querschnittHoehe wird zusätzlich dein Querschnitt geprüft, ohne sie nur alle Standardquerschnitte.',
    hinweis: STANDSICHERHEIT_HINWEIS,
    hatRechenwerte: (params) => liesSparrenLink(params).hatRechenwerte,
    ergebnisHtml: sparrenLinkHtml,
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
  return `${r.pfad}?${new URLSearchParams(Object.entries(r.beispiel).map(([k, v]) => [k, String(v)])).toString()}`;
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
