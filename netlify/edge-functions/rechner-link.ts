// Netlify Edge Function: Links mit Rechenwerten (z. B. /tools/sparren-rechner/?stuetzweite=4.5&…)
// bekommen das Ergebnis direkt ins ausgelieferte HTML. Läuft vor Netlifys Cache.
// Ohne bekannte Rechenwerte (auch nur utm_source, gclid …) geht die Anfrage unverändert an die statische Seite.
// Ergebnisantworten werden nie im CDN gespeichert, damit verschiedene Werte nie dieselbe Antwort teilen.

import { rechnerFuerPfad, setzeLinkErgebnis } from '../../src/rechner-links/index.ts';

interface Kontext {
  next: () => Promise<Response>;
}

/** Größte URL, die ausgewertet wird. Längere Links bekommen die statische Seite. */
const MAX_QUERY_LAENGE = 2000;

export async function antwort(request: Request, context: Kontext): Promise<Response | undefined> {
  const url = new URL(request.url);
  if (request.method !== 'GET' && request.method !== 'HEAD') return undefined;
  if (!url.search || url.search.length > MAX_QUERY_LAENGE) return undefined;
  const rechner = rechnerFuerPfad(url.pathname);
  if (!rechner || !rechner.hatRechenwerte(url.searchParams)) return undefined;

  const statisch = await context.next();
  const typ = statisch.headers.get('content-type') ?? '';
  if (!statisch.ok || !typ.includes('text/html')) return statisch;

  const original = await statisch.text();
  const html = setzeLinkErgebnis(original, rechner.ergebnisHtml(url.searchParams));
  if (html === null) return new Response(original, { status: statisch.status, headers: statisch.headers });

  const kopf = new Headers(statisch.headers);
  for (const name of ['content-length', 'etag', 'last-modified', 'content-encoding']) kopf.delete(name);
  kopf.set('cache-control', 'public, max-age=0, must-revalidate');
  kopf.set('netlify-cdn-cache-control', 'no-store');
  kopf.set('x-rechner-link', rechner.id);
  return new Response(request.method === 'HEAD' ? null : html, { status: 200, headers: kopf });
}

export default antwort;

/**
 * Bewusst Literale: Netlify liest die Pfade beim Deploy aus.
 * Der Test edge-rechner-link.test.ts prüft sie gegen RECHNER_LINKS.
 */
export const config = {
  path: [
    '/tools/sparren-rechner/',
    '/tools/sparren-rechner',
    '/tools/u-wert/',
    '/tools/u-wert',
    '/tools/dacheindeckung-gewicht/',
    '/tools/dacheindeckung-gewicht',
    '/tools/dachneigung/',
    '/tools/dachneigung',
    '/tools/rechteck/',
    '/tools/rechteck',
  ],
};
