import { describe, expect, test } from 'vitest';
import antwort, { config } from '../../../netlify/edge-functions/rechner-link';
import { RECHNER_LINKS, beispielPfad } from '../index';

const SEITE = '<html><head><link rel="canonical" href="https://dachplattenrechner.de/tools/sparren-rechner/"></head><body><div id="link-ergebnis"></div></body></html>';

function kontext(html = SEITE, typ = 'text/html; charset=utf-8') {
  let aufrufe = 0;
  return {
    get aufrufe() {
      return aufrufe;
    },
    next: async () => {
      aufrufe++;
      return new Response(html, { headers: { 'content-type': typ, etag: '"abc"' } });
    },
  };
}

const anfrage = (pfad: string) => new Request(`https://dachplattenrechner.de${pfad}`);

describe('Edge Function rechner-link', () => {
  test('Pfade in config decken jeden Rechner mit und ohne Schrägstrich ab', () => {
    const erwartet = RECHNER_LINKS.flatMap((r) => [r.pfad, r.pfad.replace(/\/$/, '')]);
    expect([...config.path].sort()).toEqual(erwartet.sort());
  });

  test('Aufrufe ohne Rechenwerte gehen unverändert an die statische Seite', async () => {
    for (const pfad of ['/tools/sparren-rechner/', '/tools/sparren-rechner/?utm_source=chatgpt.com', '/tools/sparren-rechner/?gclid=1&ort=Mayen']) {
      const k = kontext();
      expect([pfad, await antwort(anfrage(pfad), k)]).toEqual([pfad, undefined]);
      expect(k.aufrufe).toBe(0);
    }
  });

  test('Beispiel-Link liefert Ergebnis im HTML, ohne CDN-Cache, Canonical bleibt', async () => {
    for (const r of RECHNER_LINKS) {
      const res = (await antwort(anfrage(beispielPfad(r)), kontext()))!;
      const html = await res.text();
      expect(html).toContain('<section id="link-ergebnis"');
      expect(html).toContain('rel="canonical" href="https://dachplattenrechner.de/tools/sparren-rechner/"');
      expect(res.headers.get('netlify-cdn-cache-control')).toBe('no-store');
      expect(res.headers.get('etag')).toBeNull();
    }
  });

  test('verschiedene Werte ergeben verschiedene Antworten', async () => {
    const a = await (await antwort(anfrage('/tools/sparren-rechner/?stuetzweite=4&abstand=0.8&neigung=35&eindeckung=dachziegel&zone=2&hoehe=300'), kontext()))!.text();
    const b = await (await antwort(anfrage('/tools/sparren-rechner/?stuetzweite=6&abstand=0.8&neigung=35&eindeckung=dachziegel&zone=2&hoehe=300'), kontext()))!.text();
    expect(a).not.toBe(b);
  });

  test('fremde Inhalte und Seiten ohne Platzhalter bleiben unverändert', async () => {
    const k = kontext('<html></html>');
    const res = (await antwort(anfrage('/tools/sparren-rechner/?stuetzweite=4'), k))!;
    expect(await res.text()).toBe('<html></html>');
    const json = (await antwort(anfrage('/tools/sparren-rechner/?stuetzweite=4'), kontext('{}', 'application/json')))!;
    expect(await json.text()).toBe('{}');
  });
});

describe('llms.txt', () => {
  test('jeder Beispiel-Link darin liefert ein vollständiges Ergebnis', async () => {
    const { llmsText } = await import('../llms');
    const links = [...llmsText().matchAll(/Beispiel: (\S+)/g)].map((m) => m[1]);
    expect(links.length).toBe(RECHNER_LINKS.length);
    for (const link of links) {
      const res = (await antwort(new Request(link), kontext()))!;
      const html = await res.text();
      expect([link, html.includes('Standardquerschnitte im Vergleich'), html.includes('Für ein Ergebnis fehlen')]).toEqual([link, true, false]);
    }
  });

  test('nennt den Standsicherheitshinweis und das Muster der Ortsseiten', async () => {
    const { llmsText } = await import('../llms');
    const text = llmsText();
    expect(text).toContain('Ersetzt keinen Standsicherheitsnachweis');
    expect(text).toContain('/schneelastzone/<ort>/');
  });
});
