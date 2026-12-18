// U-Wert-Rechner per Link: Felder, Prüfung und Ergebnistext.
// Rechnet ausschließlich über src/utils/u-wert.ts.

import { MATERIALIEN, STANDARD_AUFBAU, type Material } from '../data/u-wert-materialien.ts';
import {
  BAUTEIL_NAMEN,
  U_GRENZE_DACH,
  UEBERGANG,
  werteUWertAus,
  type Bauteil,
  type Schicht,
} from '../utils/u-wert.ts';
import {
  dezimal,
  escapeHtml,
  feldWertText,
  liesLinkWerte,
  paramWerte,
  parseZahl,
  type LinkFeld,
  type LinkWerte,
} from './werte.ts';

export const U_WERT_PFAD = '/tools/u-wert/';

/** Link-Wert des Bauteils → interner Typ */
export const BAUTEIL_AUS_LINK: Readonly<Record<string, Bauteil>> = { dach: 'ROOF', wand: 'WALL', boden: 'FLOOR' };
export const LINK_AUS_BAUTEIL: Readonly<Record<Bauteil, string>> = { ROOF: 'dach', WALL: 'wand', FLOOR: 'boden' };

export const MAX_SCHICHTEN = 15;
export const DICKE_MM = { min: 0.1, max: 1000 } as const;
export const LAMBDA = { min: 0.001, max: 500 } as const;
export const MU = { min: 0, max: 1_000_000 } as const;

export const U_WERT_FELDER: readonly LinkFeld[] = [
  {
    art: 'auswahl',
    key: 'bauteil',
    label: 'Bauteil',
    optionen: [
      { wert: 'dach', label: 'Dach / Decke (Wärmestrom nach oben)' },
      { wert: 'wand', label: 'Außenwand' },
      { wert: 'boden', label: 'Fußboden über kaltem Raum' },
    ],
    pflicht: false,
    standard: 'dach',
  },
  { art: 'zahl', key: 'ti', label: 'Innentemperatur', einheit: '°C', min: -30, max: 40, stellen: 1, pflicht: false, standard: 20 },
  { art: 'zahl', key: 'ta', label: 'Außentemperatur', einheit: '°C', min: -40, max: 40, stellen: 1, pflicht: false, standard: -5 },
  { art: 'zahl', key: 'phii', label: 'Relative Luftfeuchte innen', einheit: '%', min: 0, max: 100, stellen: 0, pflicht: false, standard: 50 },
  { art: 'zahl', key: 'phia', label: 'Relative Luftfeuchte außen', einheit: '%', min: 0, max: 100, stellen: 0, pflicht: false, standard: 80 },
];

/** Beschreibung des wiederholten Parameters `schicht` (für Anleitung, llms.txt und Fehlermeldungen). */
export const SCHICHT_FELD: LinkFeld = {
  art: 'text',
  key: 'schicht',
  label: `Schicht von innen nach außen als Material:Dicke in mm, optional :λ in W/(m·K) und :μ. Mehrfach angeben, höchstens ${MAX_SCHICHTEN}`,
  maxLaenge: 80,
};

export const U_WERT_BEISPIEL: readonly [string, string | number][] = [
  ['bauteil', 'dach'],
  ...STANDARD_AUFBAU.map((s): [string, string] => ['schicht', `${s.id}:${s.dicke}`]),
];

export interface LinkSchicht {
  material: Material;
  /** Dicke in mm */
  dicke: number;
  lambda: number;
  mu: number;
  /** λ bzw. μ wurde im Link abweichend vom Material angegeben */
  lambdaEigen: boolean;
  muEigen: boolean;
}

export interface UWertLink extends LinkWerte {
  schichten: LinkSchicht[];
}

function liesSchicht(text: string, nr: number): LinkSchicht | string {
  const teile = text.trim().split(':');
  if (teile.length < 2 || teile.length > 4) return `Schicht ${nr}: Format Material:Dicke, Material:Dicke:λ oder Material:Dicke:λ:μ`;
  const material = MATERIALIEN.find((m) => m.id === teile[0].trim().toLowerCase());
  if (!material) return `Schicht ${nr}: unbekanntes Material (Liste in /llms.txt)`;
  const dicke = parseZahl(teile[1]);
  if (dicke === null || dicke < DICKE_MM.min || dicke > DICKE_MM.max) {
    return `Schicht ${nr}: Dicke ${DICKE_MM.min.toString().replace('.', ',')} bis ${DICKE_MM.max} mm`;
  }
  const schicht: LinkSchicht = { material, dicke, lambda: material.lambda, mu: material.mu, lambdaEigen: false, muEigen: false };
  if (teile.length >= 3) {
    const lambda = parseZahl(teile[2]);
    if (lambda === null || lambda < LAMBDA.min || lambda > LAMBDA.max) {
      return `Schicht ${nr}: λ ${LAMBDA.min.toString().replace('.', ',')} bis ${LAMBDA.max} W/(m·K)`;
    }
    Object.assign(schicht, { lambda, lambdaEigen: lambda !== material.lambda });
  }
  if (teile.length === 4) {
    const mu = parseZahl(teile[3]);
    if (mu === null || mu < MU.min || mu > MU.max) return `Schicht ${nr}: μ ${MU.min} bis ${MU.max.toLocaleString('de-DE')}`;
    Object.assign(schicht, { mu, muEigen: mu !== material.mu });
  }
  return schicht;
}

/** Link-Werte lesen. Ohne Schicht wird nichts berechnet. */
export function liesUWertLink(params: URLSearchParams): UWertLink {
  const link: UWertLink = { ...liesLinkWerte(U_WERT_FELDER, params), schichten: [] };
  const roh = paramWerte(params, 'schicht').filter((s) => s.trim() !== '');
  if (roh.length > 0) link.hatRechenwerte = true;
  if (roh.length === 0) {
    link.fehlend.push(SCHICHT_FELD);
  } else if (roh.length > MAX_SCHICHTEN) {
    link.ungueltig.push({ feld: SCHICHT_FELD, grund: `höchstens ${MAX_SCHICHTEN} Schichten, angegeben ${roh.length}` });
  } else {
    roh.forEach((text, i) => {
      const s = liesSchicht(text, i + 1);
      if (typeof s === 'string') link.ungueltig.push({ feld: SCHICHT_FELD, grund: s });
      else link.schichten.push(s);
    });
  }
  return link;
}

export function schichtenFuerRechnung(schichten: readonly LinkSchicht[]): Schicht[] {
  return schichten.map((s) => ({ name: s.material.name, dicke: s.dicke / 1000, lambda: s.lambda, mu: s.mu }));
}

const li = (text: string) => `<li>${escapeHtml(text)}</li>`;
const zahl = (x: number, stellen: number) => dezimal(x, stellen);

function angabenHtml(link: UWertLink): string {
  const zeilen = U_WERT_FELDER.filter((f) => f.key in link.werte).map((f) => {
    const annahme = link.annahmen.includes(f) ? ' (Annahme, nicht im Link angegeben)' : '';
    return li(`${f.label}: ${feldWertText(f, link.werte[f.key])}${annahme}`);
  });
  return `<h3>Angaben aus dem Link</h3><ul>${zeilen.join('')}</ul>`;
}

function problemeHtml(link: UWertLink): string {
  if (!link.fehlend.length && !link.ungueltig.length) return '';
  const zeilen = [
    ...link.ungueltig.map(({ feld, grund }) => li(`${feld.key}: ${grund}`)),
    ...link.fehlend.map((feld) => li(`${feld.key} fehlt – ${feld.label}`)),
  ];
  return `<div class="link-ergebnis-fehler" role="alert"><p><strong>Für ein Ergebnis fehlt oder stimmt nicht:</strong></p><ul>${zeilen.join('')}</ul><p>Es wurde nichts berechnet.</p></div>`;
}

function ergebnisHtml(link: UWertLink): string {
  const bauteil = BAUTEIL_AUS_LINK[String(link.werte.bauteil)];
  const rb = {
    ti: Number(link.werte.ti),
    ta: Number(link.werte.ta),
    phiI: Number(link.werte.phii) / 100,
    phiA: Number(link.werte.phia) / 100,
  };
  const a = werteUWertAus(schichtenFuerRechnung(link.schichten), bauteil, rb);
  const { rSi, rSe } = UEBERGANG[bauteil];
  const zeilen = link.schichten
    .map(
      (s, i) =>
        `<tr><td>${i + 1}</td><th scope="row">${escapeHtml(s.material.name)}</th><td>${escapeHtml(zahl(s.dicke, 1))}</td><td>${escapeHtml(dezimal(s.lambda, 3))}${s.lambdaEigen ? ' (aus Link)' : ''}</td><td>${escapeHtml(zahl(a.r[i], 3))}</td><td>${escapeHtml(zahl(a.sd[i], 2))}${s.muEigen ? ' (μ aus Link)' : ''}</td></tr>`,
    )
    .join('');
  const grenze =
    bauteil === 'ROOF'
      ? `<p>${a.U <= U_GRENZE_DACH ? 'Erfüllt' : 'Erfüllt nicht'} den Sanierungs-Höchstwert nach GEG Anlage 7 für Steildächer von ${dezimal(U_GRENZE_DACH)} W/(m²K) (Flachdach: 0,20 W/(m²K)).</p>`
      : '';
  const tOi = a.temperatur[0].T;
  return [
    `<h3>Ergebnis</h3>`,
    `<p><strong>U-Wert: ${escapeHtml(zahl(a.U, 3))} W/(m²K)</strong> – Wärmedurchgangswiderstand R_T = ${escapeHtml(zahl(a.RT, 3))} m²K/W.</p>`,
    grenze,
    `<p><strong>${a.kondensat ? 'Tauwasser möglich' : 'Kein Tauwasser'}</strong> nach dem Glaser-Verfahren bei ${escapeHtml(zahl(rb.ti, 1))} °C / ${Math.round(rb.phiI * 100)} % innen und ${escapeHtml(zahl(rb.ta, 1))} °C / ${Math.round(rb.phiA * 100)} % außen. ${
      a.kondensat
        ? 'Der Dampfdruck erreicht im Aufbau den Sättigungsdruck. Dampfbremse innen prüfen oder außen diffusionsoffener bauen.'
        : 'Der Dampfdruck bleibt überall unter dem Sättigungsdruck.'
    } Oberflächentemperatur innen ${escapeHtml(zahl(tOi, 1))} °C.</p>`,
    `<h3>Schichtaufbau von innen nach außen</h3>`,
    `<div class="link-ergebnis-tabelle"><table><thead><tr><th scope="col">Nr.</th><th scope="col">Material</th><th scope="col">Dicke (mm)</th><th scope="col">λ (W/(m·K))</th><th scope="col">R (m²K/W)</th><th scope="col">s_d (m)</th></tr></thead><tbody>${zeilen}</tbody></table></div>`,
    `<h3>Rechenweg</h3>`,
    `<ul>${li(`R_T = R_si + Σ(d/λ) + R_se = ${zahl(rSi, 2)} + ${zahl(a.RT - rSi - rSe, 3)} + ${zahl(rSe, 2)} = ${zahl(a.RT, 3)} m²K/W (DIN EN ISO 6946, ${BAUTEIL_NAMEN[bauteil]})`)}${li(`U = 1 / R_T = ${zahl(a.U, 3)} W/(m²K)`)}${li('Tauwasser: Dampfdruck linear über s_d, Sättigungsdruck nach Magnus-Formel (Glaser-Verfahren, DIN 4108-3)')}</ul>`,
  ].join('');
}

export const U_WERT_HINWEIS =
  'Orientierungswert für homogene Schichten. Sparren, Befestigungen und andere Wärmebrücken sind nicht berücksichtigt und verschlechtern den Wert. Ersetzt keinen Nachweis durch einen Energieberater.';

/** HTML-Abschnitt mit dem Ergebnis eines Links. Alle URL-Inhalte sind escaped. */
export function uWertLinkHtml(params: URLSearchParams): string {
  const link = liesUWertLink(params);
  const fertig = link.fehlend.length === 0 && link.ungueltig.length === 0;
  return [
    `<h2>Ergebnis für diesen Link</h2>`,
    angabenHtml(link),
    problemeHtml(link),
    fertig ? ergebnisHtml(link) : '',
    `<p class="link-ergebnis-hinweis"><strong>Hinweis:</strong> ${escapeHtml(U_WERT_HINWEIS)}</p>`,
  ].join('');
}

export interface UWertZustand {
  bauteil: Bauteil;
  ti: number;
  ta: number;
  /** relative Feuchte in % */
  phii: number;
  phia: number;
  schichten: readonly { id: string; dicke: number; lambda: number; mu: number }[];
}

const kurz = (x: number) => String(Number(x.toFixed(4)));

/** Relativer Link zu einem Aufbau. λ und μ nur, wenn sie vom Material abweichen. */
export function uWertLinkAus(z: UWertZustand): string {
  const p = new URLSearchParams({ bauteil: LINK_AUS_BAUTEIL[z.bauteil] });
  if (z.ti !== 20) p.set('ti', kurz(z.ti));
  if (z.ta !== -5) p.set('ta', kurz(z.ta));
  if (z.phii !== 50) p.set('phii', kurz(z.phii));
  if (z.phia !== 80) p.set('phia', kurz(z.phia));
  for (const s of z.schichten) {
    const m = MATERIALIEN.find((x) => x.id === s.id);
    const teile = [s.id, kurz(s.dicke)];
    if (!m || s.lambda !== m.lambda || s.mu !== m.mu) teile.push(kurz(s.lambda));
    if (!m || s.mu !== m.mu) teile.push(kurz(s.mu));
    p.append('schicht', teile.join(':'));
  }
  return `${U_WERT_PFAD}?${p.toString().replace(/%3A/g, ':')}`;
}
