import { describe, expect, test } from 'vitest';
import { MATERIALIEN, STANDARD_AUFBAU } from '../../data/u-wert-materialien';
import {
  berechneUWert,
  dampfdruckVerlauf,
  saettigungsdruck,
  temperaturVerlauf,
  werteUWertAus,
  type Bauteil,
  type Schicht,
} from '../u-wert';
// Werte, die der bisherige U-Wert-Rechner (Vite-Bundle index-Ery3p5n3.js) am 2026-12-18 geliefert hat
import referenz from './fixtures/u-wert-alt-bundle.json';

const schicht = (id: string, mm: number): Schicht => {
  const m = MATERIALIEN.find((x) => x.id === id)!;
  return { name: m.name, dicke: mm / 1000, lambda: m.lambda, mu: m.mu };
};

const FAELLE: Record<string, Schicht[]> = {
  standard: STANDARD_AUFBAU.map((s) => schicht(s.id, s.dicke)),
  kondensat: [schicht('gipskarton', 12.5), schicht('mineral-wool-035', 200), schicht('pe-folie', 0.2), schicht('wood-soft', 24)],
  sandwich: [schicht('sw-pur-022', 100)],
};

describe('U-Wert wie der bisherige Rechner', () => {
  test.each(referenz)('$fall $typ Ti=$rb.Ti', (r) => {
    const schichten = FAELLE[r.fall];
    const typ = r.typ as Bauteil;
    const a = werteUWertAus(schichten, typ, { ti: r.rb.Ti, ta: r.rb.Ta, phiI: r.rb.phiI, phiA: r.rb.phiA });
    expect(a.U).toBeCloseTo(r.U, 12);
    expect(a.RT).toBeCloseTo(r.RT, 12);
    expect(a.kondensat).toBe(r.kond);
    expect(a.temperatur[0].T).toBeCloseTo(r.tInnen, 12);
    expect(a.temperatur.at(-1)!.T).toBeCloseTo(r.tAussen, 12);
    expect(a.dampf[Math.floor(a.dampf.length / 2)].P).toBeCloseTo(r.pMitte, 9);
  });
});

describe('U-Wert Grundlagen', () => {
  test('Handrechnung Standard-Dachaufbau', () => {
    const { RT, U } = berechneUWert(FAELLE.standard, 'ROOF');
    const r = 0.0125 / 0.21 + 0.001 / 0.17 + 0.16 / 0.035 + 0.001 / 0.5 + 0.02 / 0.13;
    expect(RT).toBeCloseTo(0.1 + r + 0.04, 12);
    expect(U).toBeCloseTo(1 / RT, 12);
  });

  test('Außenoberfläche liegt nahe der Außentemperatur', () => {
    const t = temperaturVerlauf(FAELLE.standard, 20, -5, 'ROOF');
    expect(t.at(-1)!.T).toBeCloseTo(-5 + (0.04 / berechneUWert(FAELLE.standard, 'ROOF').RT) * 25, 9);
  });

  test('Sättigungsdruck bei 0 °C und 20 °C', () => {
    expect(saettigungsdruck(0)).toBeCloseTo(610.78, 2);
    // Tabelle DIN 4108-3: 2337 Pa, Magnus-Formel weicht um gut 1 Pa ab
    expect(Math.abs(saettigungsdruck(20) - 2337)).toBeLessThan(2);
  });

  test('Dampfdruck endet beim Außenwert', () => {
    const d = dampfdruckVerlauf(FAELLE.standard, 20, 0.5, -5, 0.8);
    expect(d.at(-1)!.P).toBeCloseTo(saettigungsdruck(-5) * 0.8, 6);
  });

  test('Material-Ids sind eindeutig und link-tauglich', () => {
    const ids = MATERIALIEN.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.filter((id) => !/^[a-z0-9-]+$/.test(id))).toEqual([]);
  });
});
