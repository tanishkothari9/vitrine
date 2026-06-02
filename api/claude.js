import { proxyPost } from './_lib.js';

export const config = { runtime: 'edge' };

export default async function handler(request) {
  const apiKey = request.headers.get('x-api-key') || '';
  return proxyPost(request, 'https://api.anthropic.com/v1/messages', {
    'x-api-key': apiKey,
    'anthropic-version': request.headers.get('anthropic-version') || '2023-06-01',
  });
}
