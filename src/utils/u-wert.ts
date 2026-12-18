// U-Wert nach DIN EN ISO 6946 und Tauwasser-Abschätzung nach dem Glaser-Verfahren (DIN 4108-3).
// Reine Funktionen, genutzt von der Seite /tools/u-wert/ und vom Link-Ergebnis.
// Rechenweg unverändert aus dem bisherigen U-Wert-Rechner übernommen (Vergleichswerte in den Tests).

export type Bauteil = 'WALL' | 'ROOF' | 'FLOOR';

/** Eine Schicht von innen nach außen. Dicke in m, λ in W/(m·K), μ ohne Einheit. */
export interface Schicht {
  name: string;
  dicke: number;
  lambda: number;
  mu: number;
}

/** Wärmeübergangswiderstände in m²K/W (DIN EN ISO 6946, Wärmestrom horizontal/aufwärts/abwärts). */
export const UEBERGANG: Readonly<Record<Bauteil, { rSi: number; rSe: number }>> = {
  WALL: { rSi: 0.13, rSe: 0.04 },
  ROOF: { rSi: 0.1, rSe: 0.04 },
  FLOOR: { rSi: 0.17, rSe: 0.04 },
};

export const BAUTEIL_NAMEN: Readonly<Record<Bauteil, string>> = {
  WALL: 'Außenwand',
  ROOF: 'Dach / Decke',
  FLOOR: 'Fußboden (kalt)',
};

/** Anforderung für Dächer bei Sanierung nach GEG Anlage 7, als Orientierung. */
export const U_GRENZE_DACH = 0.24;

/** Unterteilung jeder Schicht für die Verläufe. */
const TEILE_JE_SCHICHT = 5;

export interface UWertErgebnis {
  /** Gesamtwärmewiderstand R_T in m²K/W */
  RT: number;
  /** U-Wert in W/(m²K) */
  U: number;
  rSi: number;
  rSe: number;
}

export function berechneUWert(schichten: readonly Schicht[], bauteil: Bauteil = 'WALL'): UWertErgebnis {
  const { rSi, rSe } = UEBERGANG[bauteil] ?? UEBERGANG.WALL;
  const RT = rSi + schichten.reduce((s, x) => (x.lambda <= 0 ? s : s + x.dicke / x.lambda), 0) + rSe;
  return { RT, U: 1 / (RT || 1), rSi, rSe };
}

/** Sättigungsdampfdruck in Pa (Magnus-Formel, über Wasser bzw. Eis). */
export function saettigungsdruck(t: number): number {
  return t >= 0 ? 610.78 * Math.exp((17.27 * t) / (t + 237.3)) : 610.78 * Math.exp((21.875 * t) / (t + 265.5));
}

export interface TemperaturPunkt {
  /** Abstand von der Innenoberfläche in m */
  x: number;
  T: number;
  label: string;
}

export function temperaturVerlauf(
  schichten: readonly Schicht[],
  ti: number,
  ta: number,
  bauteil: Bauteil = 'WALL',
): TemperaturPunkt[] {
  const { RT, rSi } = berechneUWert(schichten, bauteil);
  const dT = ti - ta;
  let T = ti - (rSi / RT) * dT;
  let x = 0;
  const punkte: TemperaturPunkt[] = [{ x: 0, T, label: 'Oberfläche Innen' }];
  for (const s of schichten) {
    if (!s.lambda || s.lambda <= 0) continue;
    const r = s.dicke / s.lambda / TEILE_JE_SCHICHT;
    for (let i = 0; i < TEILE_JE_SCHICHT; i++) {
      T -= (r / RT) * dT;
      x += s.dicke / TEILE_JE_SCHICHT;
      punkte.push({ x, T, label: s.name });
    }
  }
  return punkte;
}

export interface DampfPunkt {
  /** Diffusionsäquivalente Luftschichtdicke bis hier in m */
  sd: number;
  x: number;
  /** Wasserdampf-Partialdruck in Pa */
  P: number;
}

/** Partialdruck-Verlauf, linear über s_d zwischen innen und außen. φ als Anteil (0,5 = 50 %). */
export function dampfdruckVerlauf(
  schichten: readonly Schicht[],
  ti: number,
  phiI: number,
  ta: number,
  phiA: number,
): DampfPunkt[] {
  const pI = saettigungsdruck(ti) * phiI;
  const dP = pI - saettigungsdruck(ta) * phiA;
  const sdGesamt = schichten.reduce((s, x) => s + x.dicke * x.mu, 0);
  const punkte: DampfPunkt[] = [{ sd: 0, x: 0, P: pI }];
  let sd = 0;
  let x = 0;
  let P = pI;
  for (const s of schichten) {
    const sdTeil = (s.dicke * s.mu || 0) / TEILE_JE_SCHICHT;
    for (let i = 0; i < TEILE_JE_SCHICHT; i++) {
      sd += sdTeil;
      x += s.dicke / TEILE_JE_SCHICHT;
      if (sdGesamt > 0) P = pI - (sd / sdGesamt) * dP;
      punkte.push({ sd, x, P });
    }
  }
  return punkte;
}

export interface KondensatPunkt {
  x: number;
  T: number;
  Psat: number;
  P: number;
  hatKondensat: boolean;
}

export function kondensatPruefung(temperatur: readonly TemperaturPunkt[], dampf: readonly DampfPunkt[]): KondensatPunkt[] {
  const n = Math.min(temperatur.length, dampf.length);
  const punkte: KondensatPunkt[] = [];
  for (let i = 0; i < n; i++) {
    const { T, x } = temperatur[i];
    const Psat = saettigungsdruck(T);
    const P = dampf[i].P;
    punkte.push({ x, T, Psat, P, hatKondensat: P >= Psat - 0.01 });
  }
  return punkte;
}

export interface Randbedingungen {
  ti: number;
  ta: number;
  /** relative Feuchte als Anteil */
  phiI: number;
  phiA: number;
}

/** Standard nach DIN 4108-3 (Tauperiode): 20 °C/50 % innen, −5 °C/80 % außen. */
export const STANDARD_RANDBEDINGUNGEN: Randbedingungen = { ti: 20, ta: -5, phiI: 0.5, phiA: 0.8 };

export interface UWertAuswertung extends UWertErgebnis {
  temperatur: TemperaturPunkt[];
  dampf: DampfPunkt[];
  kondensat: boolean;
  /** s_d-Werte der Schichten in m */
  sd: number[];
  /** Wärmedurchlasswiderstände der Schichten in m²K/W */
  r: number[];
}

export function werteUWertAus(schichten: readonly Schicht[], bauteil: Bauteil, rb: Randbedingungen): UWertAuswertung {
  const ergebnis = berechneUWert(schichten, bauteil);
  const temperatur = temperaturVerlauf(schichten, rb.ti, rb.ta, bauteil);
  const dampf = dampfdruckVerlauf(schichten, rb.ti, rb.phiI, rb.ta, rb.phiA);
  return {
    ...ergebnis,
    temperatur,
    dampf,
    kondensat: kondensatPruefung(temperatur, dampf).some((p) => p.hatKondensat),
    sd: schichten.map((s) => s.dicke * s.mu),
    r: schichten.map((s) => (s.lambda > 0 ? s.dicke / s.lambda : 0)),
  };
}
