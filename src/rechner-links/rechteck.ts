// Trapezplatten auf Rechteckfläche per Link. Rechnet nur über src/utils/platten/rechteck.ts.

import { berechneRechteck, type RechteckErgebnis, type Verlegerichtung } from '../utils/platten/rechteck.ts';
import { angabenHtml, dezimal, escapeHtml, liesLinkWerte, problemeHtml, type LinkFeld, type LinkWerte } from './werte.ts';

export const RECHTECK_PFAD = '/tools/rechteck/';
/** Schutz gegen riesige Schnittlisten aus einem Link */
export const MAX_PLATTEN = 300;

export const PLATTEN_HINWEIS =
  'Planungshilfe für den Zuschnitt. Maße am Bau prüfen und Herstellerangaben zu Deckbreite, Überlappung und Mindestneigung beachten.';

/** Deck- und Lieferbreite: gleiche Namen wie Anrissplan und Formular */
export const DECKBREITE_FELD: LinkFeld = { art: 'zahl', key: 'deckbreite', label: 'Deckbreite der Platte', einheit: 'm', min: 0.1, max: 2, stellen: 3, pflicht: false, standard: 1 };
export const LIEFERBREITE_FELD: LinkFeld = { art: 'zahl', key: 'lieferbreite', label: 'Lieferbreite der Platte', einheit: 'm', min: 0.1, max: 2.5, stellen: 3, pflicht: false, standard: 1.05 };
export const RICHTUNG_FELD: LinkFeld = {
  art: 'auswahl',
  key: 'verlegerichtung',
  label: 'Verlegerichtung',
  optionen: [
    { wert: 'links', label: 'von links nach rechts' },
    { wert: 'rechts', label: 'von rechts nach links' },
  ],
  pflicht: false,
  standard: 'links',
};

export const RECHTECK_FELDER: readonly LinkFeld[] = [
  { art: 'zahl', key: 'breite', label: 'Breite der Fläche (quer zu den Platten)', einheit: 'm', min: 0.1, max: 100, stellen: 2, pflicht: true },
  { art: 'zahl', key: 'hoehe', label: 'Höhe der Fläche (= Plattenlänge)', einheit: 'm', min: 0.1, max: 30, stellen: 2, pflicht: true },
  DECKBREITE_FELD,
  LIEFERBREITE_FELD,
  RICHTUNG_FELD,
];

export const RECHTECK_BEISPIEL: readonly (readonly [string, string | number])[] = [
  ['breite', 10],
  ['hoehe', 8],
  ['deckbreite', 1],
  ['lieferbreite', 1.05],
];

export function liesRechteckLink(params: URLSearchParams): LinkWerte {
  return liesLinkWerte(RECHTECK_FELDER, params);
}

/** Zusätzliche Prüfungen über mehrere Felder (für Seite und Server gleich). */
export function plattenKonflikte(w: LinkWerte['werte'], anzahlSchaetzung: number): string[] {
  const konflikte: string[] = [];
  if (typeof w.deckbreite === 'number' && typeof w.lieferbreite === 'number' && w.lieferbreite < w.deckbreite) {
    konflikte.push('lieferbreite muss mindestens so groß wie deckbreite sein');
  }
  if (anzahlSchaetzung > MAX_PLATTEN) konflikte.push(`mehr als ${MAX_PLATTEN} Platten – bitte die Fläche aufteilen`);
  return konflikte;
}

const m = (x: number) => `${dezimal(x, 2)} m`;
const li = (t: string) => `<li>${escapeHtml(t)}</li>`;

export function rechteckErgebnisHtml(r: RechteckErgebnis, richtung: Verlegerichtung): string {
  const zeilen = r.platten
    .map(
      (p) =>
        `<tr><td>${p.plattenNr}</td><td>${escapeHtml(`${dezimal(p.von, 2)} – ${dezimal(p.bis, 2)}`)}${p.vonRechts !== undefined ? escapeHtml(` (von rechts ${dezimal(p.vonRechts, 2)})`) : ''}</td><td>${escapeHtml(dezimal(p.plattenbreite, 2))}</td><td>${escapeHtml(dezimal(p.laenge, 2))}</td></tr>`,
    )
    .join('');
  const laenge = r.platten[0]?.laenge ?? 0;
  return [
    `<h3>Ergebnis</h3>`,
    `<p><strong>${r.anzahlPlatten} Platten à ${escapeHtml(m(laenge))}</strong>, zusammen ${escapeHtml(m(r.gesamtlaenge))} Plattenlänge.</p>`,
    `<ul>${[
      `Fläche: ${dezimal(r.flaeche, 2)} m²`,
      `Überlappung je Stoß: ${m(r.ueberlappung)}`,
      `Verschnitt: Die letzte Platte steht ${m(r.ueberstand)} über den Rand (abschneiden oder überstehen lassen)`,
      `Verlegung ${richtung === 'links' ? 'von links nach rechts' : 'von rechts nach links'}, Platten senkrecht von oben nach unten`,
    ]
      .map(li)
      .join('')}</ul>`,
    `<h3>Schnittliste</h3>`,
    `<div class="link-ergebnis-tabelle"><table><thead><tr><th scope="col">Nr.</th><th scope="col">Lage von links (m)</th><th scope="col">Breite (m)</th><th scope="col">Länge (m)</th></tr></thead><tbody>${zeilen}</tbody></table></div>`,
  ].join('');
}

export function rechteckLinkHtml(params: URLSearchParams): string {
  const link = liesRechteckLink(params);
  const w = link.werte;
  const fertig = !link.fehlend.length && !link.ungueltig.length;
  const schaetzung = fertig ? Math.ceil(Number(w.breite) / Number(w.deckbreite)) : 0;
  const konflikte = plattenKonflikte(w, schaetzung);
  const teile = [`<h2>Ergebnis für diesen Link</h2>`, angabenHtml(RECHTECK_FELDER, link), problemeHtml(link, konflikte)];
  if (fertig && !konflikte.length) {
    const richtung = w.verlegerichtung as Verlegerichtung;
    const r = berechneRechteck({
      breite: Number(w.breite),
      hoehe: Number(w.hoehe),
      deckbreite: Number(w.deckbreite),
      lieferbreite: Number(w.lieferbreite),
      richtung,
    });
    teile.push(rechteckErgebnisHtml(r, richtung));
  }
  teile.push(`<p class="link-ergebnis-hinweis"><strong>Hinweis:</strong> ${escapeHtml(PLATTEN_HINWEIS)}</p>`);
  return teile.join('');
}
