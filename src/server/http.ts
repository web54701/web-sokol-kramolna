/** Tělo požadavku není čitelný JSON objekt; routeRequest z toho udělá odpověď 400. */
export class BadBody extends Error {}

/** Přečte tělo požadavku jako JSON objekt. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new BadBody();
  }
  if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new BadBody();
  return body as Record<string, unknown>;
}
