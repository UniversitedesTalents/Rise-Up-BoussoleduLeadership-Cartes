import {validAlbumToken} from './lib/album-token.mjs';

const json = (body, status) => Response.json(body, {status, headers: {'Cache-Control': 'no-store'}});

export default async function unlock(request) {
  if (request.method !== 'POST') return json({error: 'method_not_allowed'}, 405);
  if (request.headers.get('Origin') !== new URL(request.url).origin) {
    return json({error: 'origin_not_allowed'}, 403);
  }
  let payload;
  try {
    const body = await request.text();
    if (body.length > 1024) return json({error: 'invalid_unlock'}, 400);
    payload = JSON.parse(body);
  } catch {
    return json({error: 'invalid_unlock'}, 400);
  }
  if (payload?.code !== '4501') return json({error: 'invalid_unlock'}, 400);

  const registerUrl = process.env.RISE_UP_REGISTER_FLOW_URL;
  const unlockUrl = process.env.RISE_UP_UNLOCK_FLOW_URL;
  if (!registerUrl || !unlockUrl) return json({error: 'unlock_unavailable'}, 503);
  if (!validAlbumToken(payload.itemId, payload.albumToken, registerUrl)) {
    return json({error: 'invalid_album'}, 403);
  }

  try {
    const response = await fetch(unlockUrl, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({itemId: payload.itemId, cardNumber: 1}),
      redirect: 'error',
      signal: AbortSignal.timeout(15000)
    });
    if (response.status !== 200 || (await response.json())?.ok !== true) {
      return json({error: 'unlock_failed'}, 502);
    }
    return json({ok: true}, 200);
  } catch {
    return json({error: 'unlock_failed'}, 502);
  }
}
