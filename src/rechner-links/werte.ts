// Gemeinsame Bausteine für Rechner-Links (?feld=wert).
// Wird im Browser (Vorbelegung) und in der Netlify Edge Function (Ergebnis im HTML) genutzt.
// Nur relative Importe mit Endung .ts, damit Deno (Edge) und Vite dieselben Dateien laden.

/** Ein Zahlenfeld, das per URL-Parameter gesetzt werden kann. */
export interface ZahlFeld {
  art: 'zahl';
  key: string;
  label: string;
  /** Einheit, wie sie in Anleitung und Ergebnis steht, z. B. 'm', 'mm', '°' */
  einheit: string;
  min: number;
  max: number;
  /** Nachkommastellen, auf die der Wert gerundet wird (Browserfeld und Rechnung gleich). */
  stellen?: number;
  pflicht: boolean;
  /** Standardwert, falls nicht Pflicht. Wird im Ergebnis als Annahme genannt. */
  standard?: number;
}

/** Ein Auswahlfeld mit festen Werten. */
export interface AuswahlFeld {
  art: 'auswahl';
  key: string;
  label: string;
  optionen: readonly { wert: string; label: string }[];
  pflicht: boolean;
  standard?: string;
}

/** Freier Text, der nur angezeigt wird (z. B. Ortsname). Löst nie eine Berechnung aus. */
export interface TextFeld {
  art: 'text';
  key: string;
  label: string;
  maxLaenge: number;
}

export type LinkFeld = ZahlFeld | AuswahlFeld | TextFeld;

export interface LinkWerte {
  /** Gültige, gerundete Werte nach Feldname. */
  werte: Record<string, number | string>;
  /** Pflichtfelder ohne Angabe. */
  fehlend: LinkFeld[];
  /** Angegebene, aber ungültige Werte mit Begründung. */
  ungueltig: { feld: LinkFeld; grund: string }[];
  /** Felder, für die ein Standardwert eingesetzt wurde. */
  annahmen: LinkFeld[];
  /** Ob überhaupt ein Rechenwert in der URL stand (Text-Felder zählen nicht). */
  hatRechenwerte: boolean;
}

/** Zahl aus URL-Text: Punkt oder Komma als Dezimaltrenner, sonst nichts. */
export function parseZahl(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

/** Ersten Wert eines Parameters lesen, Groß-/Kleinschreibung egal. */
export function paramWert(params: URLSearchParams, key: string): string | null {
  const direkt = params.get(key);
  if (direkt !== null) return direkt;
  const klein = key.toLowerCase();
  for (const [k, v] of params) if (k.toLowerCase() === klein) return v;
  return null;
}

/** Alle Werte eines wiederholten Parameters, Groß-/Kleinschreibung egal, in URL-Reihenfolge. */
export function paramWerte(params: URLSearchParams, key: string): string[] {
  const klein = key.toLowerCase();
  return [...params].filter(([k]) => k.toLowerCase() === klein).map(([, v]) => v);
}

const runde = (wert: number, stellen: number) => Number(wert.toFixed(stellen));

/** Liest und prüft alle Felder eines Rechners. Ersetzt nie stillschweigend fehlende oder ungültige Werte. */
export function liesLinkWerte(felder: readonly LinkFeld[], params: URLSearchParams): LinkWerte {
  const ergebnis: LinkWerte = { werte: {}, fehlend: [], ungueltig: [], annahmen: [], hatRechenwerte: false };
  for (const feld of felder) {
    const roh = paramWert(params, feld.key);
    const leer = roh === null || roh.trim() === '';
    if (feld.art === 'text') {
      if (!leer) ergebnis.werte[feld.key] = roh.trim().slice(0, feld.maxLaenge);
      continue;
    }
    if (!leer) ergebnis.hatRechenwerte = true;
    if (leer) {
      if (feld.standard !== undefined) {
        ergebnis.werte[feld.key] = feld.standard;
        ergebnis.annahmen.push(feld);
      } else if (feld.pflicht) {
        ergebnis.fehlend.push(feld);
      }
      continue;
    }
    if (feld.art === 'auswahl') {
      const treffer = feld.optionen.find((o) => o.wert.toLowerCase() === roh.trim().toLowerCase());
      if (treffer) ergebnis.werte[feld.key] = treffer.wert;
      else ergebnis.ungueltig.push({ feld, grund: `erlaubt: ${feld.optionen.map((o) => o.wert).join(', ')}` });
      continue;
    }
    const zahl = parseZahl(roh);
    if (zahl === null) {
      ergebnis.ungueltig.push({ feld, grund: 'keine Zahl' });
    } else if (zahl < feld.min || zahl > feld.max) {
      ergebnis.ungueltig.push({
        feld,
        grund: `erlaubt ${formatZahl(feld.min)} bis ${formatZahl(feld.max)} ${feld.einheit}`.trimEnd(),
      });
    } else {
      ergebnis.werte[feld.key] = feld.stellen === undefined ? zahl : runde(zahl, feld.stellen);
    }
  }
  return ergebnis;
}

/** Deutsche Zahl mit Komma, ohne überflüssige Nullen (max. `stellen` Nachkommastellen). */
export function formatZahl(wert: number, stellen = 3): string {
  return String(runde(wert, stellen)).replace('.', ',');
}

/** Deutsche Zahl mit fester Stellenzahl. */
export function dezimal(wert: number, stellen = 2): string {
  return wert.toFixed(stellen).replace('.', ',');
}

/** Feldbeschreibung mit Einheit, z. B. „Stützweite (m)“. */
export function feldTitel(feld: LinkFeld): string {
  return feld.art === 'zahl' && feld.einheit ? `${feld.label} (${feld.einheit})` : feld.label;
}

/** Wert eines Feldes lesbar, z. B. „4,5 m“ oder „Trapezblech“. */
export function feldWertText(feld: LinkFeld, wert: number | string): string {
  if (feld.art === 'zahl') return `${formatZahl(Number(wert))}${feld.einheit === '°' ? '°' : ` ${feld.einheit}`}`.trim();
  if (feld.art === 'auswahl') return feld.optionen.find((o) => o.wert === wert)?.label ?? String(wert);
  return String(wert);
}

const HTML_ZEICHEN: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/** Text für HTML escapen. Alles, was aus der URL stammt, läuft hier durch. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (z) => HTML_ZEICHEN[z]);
}

const liText = (text: string) => `<li>${escapeHtml(text)}</li>`;

/** „Angaben aus dem Link“ ohne Textfelder; Standardwerte als Annahme gekennzeichnet. */
export function angabenHtml(felder: readonly LinkFeld[], link: LinkWerte): string {
  const zeilen = felder
    .filter((f) => f.art !== 'text' && f.key in link.werte)
    .map((f) => liText(`${f.label}: ${feldWertText(f, link.werte[f.key])}${link.annahmen.includes(f) ? ' (Annahme, nicht im Link angegeben)' : ''}`));
  return zeilen.length ? `<h3>Angaben aus dem Link</h3><ul>${zeilen.join('')}</ul>` : '';
}

/** Kasten mit allem, was fehlt oder ungültig ist; leer, wenn nichts. */
export function problemeHtml(link: LinkWerte, weitere: readonly string[] = []): string {
  const zeilen = [
    ...link.ungueltig.map(({ feld, grund }) => liText(`${feld.key}: ${grund}`)),
    ...link.fehlend.map((feld) => liText(`${feld.key} fehlt – ${feldTitel(feld)}`)),
    ...weitere.map(liText),
  ];
  if (!zeilen.length) return '';
  return `<div class="link-ergebnis-fehler" role="alert"><p><strong>Für ein Ergebnis fehlt oder stimmt nicht:</strong></p><ul>${zeilen.join('')}</ul><p>Es wurde nichts berechnet.</p></div>`;
}
