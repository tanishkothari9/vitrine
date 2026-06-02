// Shared Edge proxy helper. Streams the request body straight through to an
// upstream API, forwarding only the credential headers each provider needs.
// Same-origin on Vercel (client + /api share a host), so no CORS is required.

export function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

// Forward a POST to `upstreamUrl`, adding `extraHeaders` (credentials etc.).
export async function proxyPost(request, upstreamUrl, extraHeaders) {
  const body = await request.arrayBuffer();
  let upstream;
  try {
    upstream = await fetch(upstreamUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...extraHeaders },
      body,
    });
  } catch (e) {
    return json({ error: e.message || 'Upstream request failed' }, 502);
  }
  const buf = await upstream.arrayBuffer();
  return new Response(buf, {
    status: upstream.status,
    headers: {
      'Content-Type': upstream.headers.get('content-type') || 'application/json',
    },
  });
}
