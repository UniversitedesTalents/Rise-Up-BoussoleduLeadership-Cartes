import {albumToken} from './lib/album-token.mjs';

const json = (body, status, headers = {}) =>
  Response.json(body, {status, headers: {'Cache-Control': 'no-store', ...headers}});

export default async function register(request) {
  if (request.method !== 'POST') {
    return json({error: 'method_not_allowed'}, 405, {Allow: 'POST'});
  }
  if (request.headers.get('Origin') !== new URL(request.url).origin) {
    return json({error: 'origin_not_allowed'}, 403);
  }

  let fields;
  try {
    const body = await request.text();
    if (body.length > 2048) return json({error: 'invalid_registration'}, 400);
    const payload = JSON.parse(body);
    fields = Object.fromEntries(['firstName', 'lastName', 'jobFamily'].map(key => [
      key, typeof payload?.[key] === 'string' ? payload[key].trim() : ''
    ]));
  } catch {
    return json({error: 'invalid_registration'}, 400);
  }
  if (Object.values(fields).some(value => !value || value.length > 80)) {
    return json({error: 'invalid_registration'}, 400);
  }

  const flowUrl = process.env.RISE_UP_REGISTER_FLOW_URL;
  if (!flowUrl) return json({error: 'registration_unavailable'}, 503);

  try {
    const response = await fetch(flowUrl, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(fields),
      redirect: 'error',
      signal: AbortSignal.timeout(15000)
    });
    if (response.status !== 201) return json({error: 'registration_failed'}, 502);

    const result = await response.json();
    const itemId = result?.itemId;
    if (!Number.isSafeInteger(itemId) || itemId <= 0) {
      return json({error: 'registration_failed'}, 502);
    }
    return json({itemId, albumToken: albumToken(itemId, flowUrl)}, 201);
  } catch {
    return json({error: 'registration_failed'}, 502);
  }
}
