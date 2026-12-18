// Inhalt von /llms.txt (llmstxt.org) – erzeugt aus RECHNER_LINKS, wie die Anleitung auf den Seiten.

import { RECHNER_LINKS, SITE_URL, beispielPfad, type RechnerLink } from './index.ts';
import { feldTitel, type LinkFeld } from './werte.ts';

function feldZeile(feld: LinkFeld): string {
  const titel = feldTitel(feld);
  if (feld.art === 'zahl') {
    const rest = feld.pflicht ? 'Pflicht' : 'optional';
    return `  - \`${feld.key}\`: ${titel}, ${feld.min} bis ${feld.max}, ${rest}`;
  }
  if (feld.art === 'auswahl') {
    const rest = feld.pflicht ? 'Pflicht' : `optional, ohne Angabe ${feld.standard}`;
    return `  - \`${feld.key}\`: ${titel}, eines von ${feld.optionen.map((o) => o.wert).join(', ')} (${rest})`;
  }
  return `  - \`${feld.key}\`: ${titel}, höchstens ${feld.maxLaenge} Zeichen`;
}

function rechnerAbschnitt(r: RechnerLink): string {
  return [
    `### [${r.titel}](${SITE_URL}${r.pfad})`,
    '',
    `- Nötig: ${r.angaben}`,
    '- Parameter:',
    ...r.felder.map(feldZeile),
    `- Beispiel: ${SITE_URL}${beispielPfad(r)}`,
    ...(r.hinweis ? [`- Wichtig: ${r.hinweis}`] : []),
  ].join('\n');
}

const WEITERE_SEITEN: readonly { titel: string; pfad: string; text: string }[] = [
  { titel: 'Dachneigung berechnen', pfad: '/tools/dachneigung/', text: 'Grad, Prozent, Höhe und Breite umrechnen' },
  { titel: 'Trapezblech berechnen', pfad: '/tools/trapez/', text: 'Platten für ein trapezförmiges Dach' },
  { titel: 'Rechteckdach', pfad: '/tools/rechteck/', text: 'Platten für ein Rechteckdach' },
  { titel: 'Lattenrechner', pfad: '/tools/lattenrechner/', text: 'Dachlatten und Konterlatten' },
  { titel: 'PV-Rechner', pfad: '/tools/pv-rechner/', text: 'Solarmodule auf der Dachfläche' },
  { titel: 'Verschnitt-Optimierung', pfad: '/tools/verschnitt-optimierung/', text: 'Zuschnitt aus Lagerlängen' },
  { titel: 'U-Wert-Rechner', pfad: '/tools/u-wert/', text: 'Wärmedurchgang des Dachaufbaus' },
  { titel: 'Gewicht der Dacheindeckung', pfad: '/tools/dacheindeckung-gewicht/', text: 'Tabelle in kg/m² und kN/m²' },
  { titel: 'Schneelastzonen-Karte', pfad: '/tools/karte/', text: 'Karte der Schneelast- und Windzonen' },
];

/** Inhalt von /llms.txt */
export function llmsText(): string {
  return `# Dachplattenrechner

> Kostenlose deutschsprachige Rechner für Dächer mit Profilblech und Trapezblech: Plattenaufteilung, Zuschnitt, Sparren, Schneelast- und Windzonen je Gemeinde. Ohne Anmeldung. Alle Ergebnisse sind Orientierungswerte.

## Ergebnis per Link abrufen

Werte als URL-Parameter an die Adresse des Rechners hängen. Das Ergebnis steht dann direkt im HTML (Abschnitt „Ergebnis für diesen Link“), JavaScript ist nicht nötig. Im Browser sind dieselben Felder ausgefüllt.

- Dezimaltrenner: Punkt oder Komma. Einheiten stehen bei jedem Parameter und werden nicht umgerechnet.
- Fehlende Pflichtangaben und ungültige Werte werden im Ergebnis genannt, nicht durch Beispielwerte ersetzt. Eingesetzte Standardwerte stehen dort als Annahme.
- Parameternamen sind unabhängig von Groß- und Kleinschreibung.

## Rechner mit Ergebnis per Link

${RECHNER_LINKS.map(rechnerAbschnitt).join('\n\n')}

## Schneelast- und Windzonen nach Ort

- Gemeinde: ${SITE_URL}/schneelastzone/<ort>/ (Kleinbuchstaben, Umlaute als ae/oe/ue, Leerzeichen als Bindestrich), z. B. ${SITE_URL}/schneelastzone/aachen/
- Landkreis: ${SITE_URL}/schneelastzone/landkreis/<kreis>/, z. B. ${SITE_URL}/schneelastzone/landkreis/ahrweiler/
- Suche nach Postleitzahl oder Ort: ${SITE_URL}/tools/schneelastzone/
- Zonen nach DIBt-Liste. Schneelast und Wind sind Orientierungswerte und ersetzen keinen Standsicherheitsnachweis.

## Weitere Rechner (Ergebnis bisher nur im Browser)

${WEITERE_SEITEN.map((s) => `- [${s.titel}](${SITE_URL}${s.pfad}): ${s.text}`).join('\n')}
`;
}
