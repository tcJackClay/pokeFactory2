/**
 * Safari < 17 (including iOS 16.x Safari) does not implement the static
 * `Response.json()` helper. Use `new Response(JSON.stringify(...))` instead
 * so local transport and action client responses work across all mobile browsers.
 */
export function jsonResponse(body: unknown, init?: ResponseInit): Response {
  const headers = new Headers(init?.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json; charset=utf-8');
  }
  return new Response(JSON.stringify(body), {
    ...init,
    headers,
  });
}
