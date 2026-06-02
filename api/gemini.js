import { proxyPost } from './_lib.js';

export const config = { runtime: 'edge' };

export default async function handler(request) {
  const apiKey = request.headers.get('x-goog-api-key') || '';
  const raw = new URL(request.url).searchParams.get('model') || 'gemini-2.5-flash';
  const model = /^[a-zA-Z0-9.\-]+$/.test(raw) ? raw : 'gemini-2.5-flash';
  return proxyPost(
    request,
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    { 'x-goog-api-key': apiKey },
  );
}
