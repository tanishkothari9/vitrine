import { proxyPost } from './_lib.js';

export const config = { runtime: 'edge' };

export default async function handler(request) {
  const auth = request.headers.get('authorization') || '';
  return proxyPost(request, 'https://api.groq.com/openai/v1/chat/completions', {
    Authorization: auth,
  });
}
