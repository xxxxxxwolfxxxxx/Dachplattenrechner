// Browserseite der Plattenrechner: Werte aus dem Link in die Felder der
// klassischen Skripte (/tools-js/*.js) übernehmen und dann deren berechnen() aufrufen.

import type { LinkWerte } from './werte.ts';

interface PlattenFenster {
  berechnen?: () => void;
  setVerlegerichtung?: (richtung: string) => void;
}

/** Name des Radio-Felds der Verlegerichtung in allen Plattenrechnern */
const RICHTUNG = 'verlegerichtung';

function setzeFeld(key: string, wert: number | string, feldIds: Readonly<Record<string, string>>): void {
  if (key === RICHTUNG) {
    const radio = document.querySelector<HTMLInputElement>(`input[name="${RICHTUNG}"][value="${String(wert)}"]`);
    if (radio) radio.checked = true;
    (window as unknown as PlattenFenster).setVerlegerichtung?.(String(wert));
    return;
  }
  const feld = document.getElementById(feldIds[key] ?? key) as HTMLInputElement | HTMLSelectElement | null;
  if (feld) feld.value = String(wert);
}

function zeigeHinweis(text: string): void {
  const ziel = document.querySelector('.section');
  if (!ziel?.parentElement) return;
  const p = document.createElement('p');
  p.className = 'link-hinweis';
  p.textContent = text;
  ziel.parentElement.insertBefore(p, ziel);
}

/**
 * Übernimmt gültige Werte aus dem Link. Ist alles vollständig, wird nach dem
 * Laden gerechnet. Der Server-Abschnitt #link-ergebnis wird ausgeblendet,
 * weil die Seite selbst rechnet.
 */
export function uebernehmePlattenLink(
  link: LinkWerte,
  feldIds: Readonly<Record<string, string>> = {},
  zusatzProbleme: (werte: LinkWerte['werte']) => string[] = () => [],
): void {
  document.getElementById('link-ergebnis')?.setAttribute('hidden', '');
  if (!link.hatRechenwerte) return;

  const ungueltig = new Set(link.ungueltig.map((u) => u.feld.key));
  const nachLaden = () => {
    for (const [key, wert] of Object.entries(link.werte)) {
      if (!ungueltig.has(key)) setzeFeld(key, wert, feldIds);
    }
    const probleme = [
      ...link.ungueltig.map((u) => `${u.feld.key}: ${u.grund}`),
      ...link.fehlend.map((f) => `${f.key} fehlt`),
      ...zusatzProbleme(link.werte),
    ];
    if (probleme.length) {
      zeigeHinweis(`Werte aus dem Link übernommen, aber nicht berechnet: ${probleme.join('; ')}.`);
      return;
    }
    zeigeHinweis('Werte aus dem Link übernommen und berechnet. Du kannst alle Werte ändern.');
    (window as unknown as PlattenFenster).berechnen?.();
  };
  // Erst wenn das klassische Skript (defer) seine Funktionen definiert hat
  if (document.readyState === 'complete') nachLaden();
  else window.addEventListener('load', nachLaden, { once: true });
}
