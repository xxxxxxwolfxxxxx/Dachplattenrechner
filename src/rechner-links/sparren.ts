// Sparren-Rechner per Link: Felder, Prüfung und Ergebnistext.
// Rechnet ausschließlich über src/utils/sparren.ts (keine zweite Rechenlogik).

import { EINDECKUNGEN } from '../data/eindeckungen.ts';
import {
  FESTIGKEITSKLASSEN,
  berechneSparren,
  pruefeQuerschnitte,
  schneeFormbeiwert,
  schneelastSk,
  type Ampel,
  type Festigkeitsklasse,
  type Nutzungsklasse,
  type SchneelastZone,
  type SparrenEingabe,
  type SparrenErgebnis,
} from '../utils/sparren.ts';
import { dezimal, escapeHtml, feldTitel, feldWertText, liesLinkWerte, type LinkFeld, type LinkWerte } from './werte.ts';

export const SPARREN_PFAD = '/tools/sparren-rechner/';

export const SPARREN_ZONEN = ['1', '1a', '2', '2a', '3'] as const;

/** Alle Link-Felder. `zone`, `hoehe`, `neigung` und `ort` sind seit den Ortsseiten im Einsatz. */
export const SPARREN_FELDER: readonly LinkFeld[] = [
  { art: 'zahl', key: 'stuetzweite', label: 'Stützweite in Sparrenrichtung', einheit: 'm', min: 0.5, max: 12, stellen: 2, pflicht: true },
  { art: 'zahl', key: 'abstand', label: 'Sparrenabstand, Mitte zu Mitte', einheit: 'm', min: 0.3, max: 1.5, stellen: 3, pflicht: true },
  { art: 'zahl', key: 'neigung', label: 'Dachneigung', einheit: '°', min: 0, max: 90, stellen: 1, pflicht: true },
  {
    art: 'auswahl',
    key: 'eindeckung',
    label: 'Eindeckung',
    optionen: EINDECKUNGEN.map((e) => ({ wert: e.id, label: `${e.label} (${dezimal(e.gewicht)} kN/m²)` })),
    pflicht: true,
  },
  {
    art: 'auswahl',
    key: 'zone',
    label: 'Schneelastzone',
    optionen: SPARREN_ZONEN.map((z) => ({ wert: z, label: `Zone ${z}` })),
    pflicht: true,
  },
  { art: 'zahl', key: 'hoehe', label: 'Geländehöhe über NN', einheit: 'm', min: 0, max: 1500, stellen: 0, pflicht: true },
  {
    art: 'auswahl',
    key: 'klasse',
    label: 'Festigkeitsklasse',
    optionen: FESTIGKEITSKLASSEN.map((k) => ({ wert: k.id, label: k.label })),
    pflicht: false,
    standard: 'C24',
  },
  {
    art: 'auswahl',
    key: 'nkl',
    label: 'Nutzungsklasse',
    optionen: [
      { wert: '1', label: 'Nutzungsklasse 1 (trocken, beheizt)' },
      { wert: '2', label: 'Nutzungsklasse 2 (belüftet, Kaltdach)' },
    ],
    pflicht: false,
    standard: '1',
  },
  { art: 'zahl', key: 'querschnittBreite', label: 'Eigener Querschnitt: Breite', einheit: 'mm', min: 20, max: 300, stellen: 0, pflicht: false },
  { art: 'zahl', key: 'querschnittHoehe', label: 'Eigener Querschnitt: Höhe', einheit: 'mm', min: 40, max: 500, stellen: 0, pflicht: false },
  { art: 'text', key: 'ort', label: 'Ort (nur Anzeige)', maxLaenge: 80 },
];

/** Beispiel für Anleitung und llms.txt. */
export const SPARREN_BEISPIEL: Readonly<Record<string, string | number>> = {
  stuetzweite: 4.5,
  abstand: 0.8,
  neigung: 35,
  eindeckung: 'dachziegel',
  zone: 2,
  hoehe: 300,
  querschnittBreite: 80,
  querschnittHoehe: 200,
};

export const STANDSICHERHEIT_HINWEIS =
  'Orientierungswert aus einer Vorbemessung (Einfeldträger, Eigengewicht und Schnee nach DIN EN 1995-1-1 und DIN EN 1991-1-3). Wind, Schneeverwehungen, Einzellasten, Auflager und Verbindungsmittel sind nicht berücksichtigt. Ersetzt keinen Standsicherheitsnachweis durch einen Tragwerksplaner.';

const feldVon = (key: string): LinkFeld => SPARREN_FELDER.find((f) => f.key === key)!;

/** Link-Werte lesen. Halbe Querschnittsangaben gelten als fehlend. */
export function liesSparrenLink(params: URLSearchParams): LinkWerte {
  const link = liesLinkWerte(SPARREN_FELDER, params);
  const hatB = 'querschnittBreite' in link.werte;
  const hatH = 'querschnittHoehe' in link.werte;
  if (hatB !== hatH) link.fehlend.push(feldVon(hatB ? 'querschnittHoehe' : 'querschnittBreite'));
  return link;
}

export interface SparrenLinkRechnung {
  eingabe: SparrenEingabe;
  zone: SchneelastZone;
  eigenerQuerschnitt: boolean;
}

/** Aus vollständigen Link-Werten die Eingabe für berechneSparren bauen, sonst null. */
export function sparrenEingabeAusLink(link: LinkWerte): SparrenLinkRechnung | null {
  if (link.fehlend.length > 0 || link.ungueltig.length > 0) return null;
  const w = link.werte;
  const zone = w.zone as SchneelastZone;
  const hoeheNN = Number(w.hoehe);
  const eigenerQuerschnitt = 'querschnittBreite' in w;
  return {
    zone,
    eigenerQuerschnitt,
    eingabe: {
      stuetzweite: Number(w.stuetzweite),
      abstand: Number(w.abstand),
      neigung: Number(w.neigung),
      // Ohne eigenen Querschnitt rechnet nur der Vergleich aller Standardquerschnitte
      breite: eigenerQuerschnitt ? Number(w.querschnittBreite) : 80,
      hoehe: eigenerQuerschnitt ? Number(w.querschnittHoehe) : 200,
      eindeckung: EINDECKUNGEN.find((e) => e.id === w.eindeckung)!.gewicht,
      sk: schneelastSk(zone, hoeheNN),
      festigkeitsklasse: w.klasse as Festigkeitsklasse,
      nutzungsklasse: Number(w.nkl) as Nutzungsklasse,
      hoeheNN,
    },
  };
}

export const AMPEL_TEXT: Record<Ampel, string> = { gruen: 'geeignet', gelb: 'knapp', rot: 'zu schwach' };

export const prozent = (x: number): string => `${Math.round(x * 100)} %`;

/** Maßgebender Nachweis (größte Ausnutzung). */
export function massgebend(a: SparrenErgebnis['ausnutzung']): string {
  const namen: Record<string, string> = { biegung: 'Biegung', schub: 'Schub', durchbiegung: 'Durchbiegung' };
  const [name] = Object.entries(a).reduce((m, e) => (e[1] > m[1] ? e : m));
  return namen[name];
}

/** Rechenweg als Textzeilen – für Seite und Link-Ergebnis. */
export function sparrenRechenweg(e: SparrenEingabe, zone: string, ergebnis: SparrenErgebnis): string[] {
  const mu = schneeFormbeiwert(e.neigung);
  return [
    `Schneelast am Boden: s_k = ${dezimal(e.sk)} kN/m² (Zone ${zone}, ${e.hoeheNN} m ü. NN)`,
    `Formbeiwert: μ₁ = ${dezimal(mu)} bei ${String(e.neigung).replace('.', ',')}° Dachneigung`,
    `Schnee senkrecht zur Dachfläche: s = μ₁ · s_k · cos²α = ${dezimal(ergebnis.schneelastDach, 3)} kN/m²`,
    `Eindeckung: ${dezimal(e.eindeckung)} kN/m² Dachfläche, zusätzlich Eigengewicht des Sparrens`,
    `Bemessungsmoment: M_Ed = ${dezimal(ergebnis.bemessungsmoment)} kNm, Querkraft V_Ed = ${dezimal(ergebnis.bemessungsquerkraft)} kN`,
    `Durchbiegung: w_inst = ${dezimal(ergebnis.durchbiegungInst, 1)} mm, w_fin = ${dezimal(ergebnis.durchbiegungFin, 1)} mm (Grenzen L/300 und L/200)`,
    `Ausnutzung: Biegung ${prozent(ergebnis.ausnutzung.biegung)}, Schub ${prozent(ergebnis.ausnutzung.schub)}, Durchbiegung ${prozent(ergebnis.ausnutzung.durchbiegung)}`,
  ];
}

const querschnittText = (b: number, h: number) => `${b / 10} × ${h / 10} cm`.replace(/\./g, ',');
const li = (text: string) => `<li>${escapeHtml(text)}</li>`;

function angabenHtml(link: LinkWerte): string {
  // Text-Felder (Ort) stehen schon in der Überschrift, Einheiten hängen am Wert
  const zeilen = SPARREN_FELDER.filter((f) => f.art !== 'text' && f.key in link.werte).map((f) => {
    const annahme = link.annahmen.includes(f) ? ' (Annahme, nicht im Link angegeben)' : '';
    return li(`${f.label}: ${feldWertText(f, link.werte[f.key])}${annahme}`);
  });
  return zeilen.length ? `<h3>Angaben aus dem Link</h3><ul>${zeilen.join('')}</ul>` : '';
}

function problemeHtml(link: LinkWerte): string {
  const teile: string[] = [];
  if (link.ungueltig.length) {
    teile.push(
      `<p><strong>Ungültige Angaben:</strong></p><ul>${link.ungueltig
        .map(({ feld, grund }) => li(`${feld.key} – ${feldTitel(feld)}: ${grund}`))
        .join('')}</ul>`,
    );
  }
  if (link.fehlend.length) {
    teile.push(
      `<p><strong>Für ein Ergebnis fehlen:</strong></p><ul>${link.fehlend
        .map((feld) => li(`${feld.key} – ${feldTitel(feld)}`))
        .join('')}</ul>`,
    );
  }
  return teile.length ? `<div class="link-ergebnis-fehler" role="alert">${teile.join('')}<p>Es wurde nichts berechnet.</p></div>` : '';
}

function ergebnisHtml(r: SparrenLinkRechnung): string {
  const { eingabe, zone, eigenerQuerschnitt } = r;
  const teile: string[] = [];
  const eigen = berechneSparren(eingabe);
  if (eigenerQuerschnitt) {
    teile.push(
      `<h3>Ergebnis für ${escapeHtml(querschnittText(eingabe.breite, eingabe.hoehe))}</h3>`,
      `<p><strong>${escapeHtml(AMPEL_TEXT[eigen.ampel])}</strong> – höchste Ausnutzung ${prozent(eigen.maxAusnutzung)} (${escapeHtml(massgebend(eigen.ausnutzung))}).</p>`,
      `<ul>${li(`Biegung: ${prozent(eigen.ausnutzung.biegung)}`)}${li(`Schub: ${prozent(eigen.ausnutzung.schub)}`)}${li(`Durchbiegung: ${prozent(eigen.ausnutzung.durchbiegung)}`)}</ul>`,
      `<p>Grün bis 80 %, gelb bis 100 %, darüber zu schwach.</p>`,
    );
  }
  const vergleich = pruefeQuerschnitte(eingabe);
  const zeilen = vergleich
    .map(
      (z) =>
        `<tr><th scope="row">${escapeHtml(querschnittText(z.breite, z.hoehe))}</th><td>${escapeHtml(AMPEL_TEXT[z.ampel])}</td><td>${prozent(z.maxAusnutzung)}</td><td>${escapeHtml(massgebend(z.ausnutzung))}</td></tr>`,
    )
    .join('');
  const kleinster = vergleich.find((z) => z.ampel === 'gruen');
  teile.push(
    `<h3>Standardquerschnitte im Vergleich</h3>`,
    `<p>${
      kleinster
        ? `Kleinster geeigneter Standardquerschnitt (höchstens 80 % Ausnutzung): <strong>${escapeHtml(querschnittText(kleinster.breite, kleinster.hoehe))}</strong>.`
        : 'Kein Standardquerschnitt ist geeignet. Größerer Querschnitt, Brettschichtholz oder kleinerer Abstand nötig.'
    }</p>`,
    `<div class="link-ergebnis-tabelle"><table><thead><tr><th scope="col">Querschnitt</th><th scope="col">Bewertung</th><th scope="col">Ausnutzung</th><th scope="col">Maßgebend</th></tr></thead><tbody>${zeilen}</tbody></table></div>`,
    `<h3>Rechenweg${eigenerQuerschnitt ? '' : ' (für 8 × 20 cm)'}</h3>`,
    `<ul>${sparrenRechenweg(eingabe, zone, eigen).map(li).join('')}</ul>`,
  );
  return teile.join('');
}

/** HTML-Abschnitt mit dem Ergebnis eines Links. Alle URL-Inhalte sind escaped. */
export function sparrenLinkHtml(params: URLSearchParams): string {
  const link = liesSparrenLink(params);
  const rechnung = sparrenEingabeAusLink(link);
  let inhalt: string;
  try {
    inhalt = rechnung ? ergebnisHtml(rechnung) : '';
  } catch (fehler) {
    inhalt = `<p role="alert">${escapeHtml(fehler instanceof Error ? fehler.message : 'Berechnung nicht möglich.')}</p>`;
  }
  const ort = typeof link.werte.ort === 'string' ? `<p>Ort: ${escapeHtml(link.werte.ort)}</p>` : '';
  return [
    `<h2>Ergebnis für diesen Link</h2>`,
    ort,
    angabenHtml(link),
    problemeHtml(link),
    inhalt,
    `<p class="link-ergebnis-hinweis"><strong>Hinweis:</strong> ${escapeHtml(STANDSICHERHEIT_HINWEIS)}</p>`,
  ].join('');
}
