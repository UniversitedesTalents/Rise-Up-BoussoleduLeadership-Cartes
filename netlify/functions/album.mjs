import {createHash, randomBytes, randomUUID, timingSafeEqual} from 'node:crypto';
import {earned} from '../../site/assets/awards.mjs';
import {getDatabase} from '@netlify/database';

const codes = '4501 8802 4588 8847 6245 3188 4576 8893 7452 2088 4549 8816 5745 9688 4526 8871 8845'.split(' ');
const hash = value => createHash('sha256').update(value).digest('hex');
const normalize = value => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
const reply = (data, status = 200) => Response.json(data, {status, headers: {'Cache-Control': 'no-store'}});
const freshToken = () => randomBytes(32).toString('base64url');

function isAdmin(request) {
  const secret = process.env.RISE_UP_ADMIN_SECRET;
  const supplied = request.headers.get('authorization') || '';
  return Boolean(secret && secret.length >= 24) &&
    timingSafeEqual(Buffer.from(hash(supplied)), Buffer.from(hash('Bearer ' + secret)));
}

async function loadAlbum(sql, token) {
  if (typeof token !== 'string' || !/^[\w-]{43}$/.test(token)) return null;
  const [album] = await sql`
    SELECT a.id, a.first_name AS first, a.last_name AS last, a.family, a.resort,
      ARRAY(SELECT card - 1 FROM rise_cards WHERE album_id = a.id ORDER BY card) AS cards
    FROM rise_devices d JOIN rise_albums a ON a.id = d.album_id WHERE token_hash = ${hash(token)}
  `;
  return album;
}

export default async function handle(request) {
  if (request.method !== 'POST') return reply({error:'method'}, 405);
  if (request.headers.get('origin') !== new URL(request.url).origin) return reply({error:'origin'}, 403);
  let data;
  try {
    const body = await request.text();
    if (body.length > 2048) return reply({error:'invalid'}, 400);
    data = JSON.parse(body);
  } catch {
    return reply({error:'invalid'}, 400);
  }
  if (!data || typeof data.action !== 'string') return reply({error:'invalid'}, 400);
  if (data.action.startsWith('admin-') && !isAdmin(request)) return reply({error:'unauthorized'}, 401);

  try {
    const {sql} = getDatabase();
    switch (data.action) {
      case 'register': {
        const fields = [data.first, data.last, data.family, data.resort];
        if (!fields.every(value => typeof value === 'string' && value.trim() && value.length <= 120)) {
          return reply({error:'invalid'}, 400);
        }
        const [first, last, family, resort] = fields.map(value => value.trim());
        const identity = JSON.stringify(fields.slice(0, 3).map(normalize));
        const id = randomUUID();
        const token = freshToken();
        const created = await sql`
          WITH inserted AS (
            INSERT INTO rise_albums (id, identity_key, first_name, last_name, family, resort)
            VALUES (${id}, ${identity}, ${first}, ${last}, ${family}, ${resort})
            ON CONFLICT (identity_key) DO NOTHING RETURNING id
          )
          INSERT INTO rise_devices (token_hash, album_id)
          SELECT ${hash(token)}, id FROM inserted RETURNING album_id
        `;
        if (!created.length) return reply({error:'recover_required'}, 409);
        return reply({token, album:{id, first, last, family, resort, cards:[]}}, 201);
      }
      case 'resume': {
        const album = await loadAlbum(sql, data.token);
        return album ? reply({album}) : reply({error:'unauthorized'}, 401);
      }
      case 'profile': {
        const album = await loadAlbum(sql, data.token);
        if (!album) return reply({error:'unauthorized'}, 401);
        if (typeof data.resort !== 'string' || !data.resort.trim() || data.resort.length > 120) {
          return reply({error:'invalid'}, 400);
        }
        await sql`UPDATE rise_albums SET resort = ${data.resort.trim()} WHERE id = ${album.id}`;
        return reply({album:await loadAlbum(sql, data.token)});
      }
      case 'certificate': {
        const album = await loadAlbum(sql, data.token);
        if (!album) return reply({error:'unauthorized'}, 401);
        const index = data.award;
        if (!Number.isInteger(index) || !earned(album.cards, index)) return reply({error:'not_earned'}, 403);
        const {makeCertificate} = await import('./lib/documents.mjs');
        const pdf = await makeCertificate(album, index, data.lang === 'en' ? 'en' : 'fr');
        return new Response(pdf, {headers:{
          'Content-Type':'application/pdf', 'Cache-Control':'no-store',
          'Content-Disposition':'attachment; filename="Rise-Up-Certificat.pdf"'
        }});
      }
      case 'unlock': {
        const album = await loadAlbum(sql, data.token);
        if (!album) return reply({error:'unauthorized'}, 401);
        const card = codes.indexOf(data.code) + 1;
        if (!card || (data.cardNumber != null && data.cardNumber !== card)) {
          return reply({error:'wrong_code'}, 400);
        }
        await sql`INSERT INTO rise_cards (album_id, card) VALUES (${album.id}, ${card}) ON CONFLICT DO NOTHING`;
        return reply({card, album:await loadAlbum(sql, data.token)});
      }
      case 'recover': {
        const code = typeof data.code === 'string' ? data.code.replace(/[\s-]/g, '').toUpperCase() : '';
        if (!/^[0-9A-F]{12}$/.test(code)) return reply({error:'invalid_code'}, 400);
        const token = freshToken();
        const inserted = await sql`
          WITH consumed AS (
            DELETE FROM rise_recovery WHERE code_hash = ${hash(code)} AND expires_at > now()
            RETURNING album_id
          )
          INSERT INTO rise_devices (token_hash, album_id)
          SELECT ${hash(token)}, album_id FROM consumed RETURNING album_id
        `;
        return inserted.length
          ? reply({token, album:await loadAlbum(sql, token)})
          : reply({error:'invalid_code'}, 400);
      }
      case 'admin-search': {
        const query = typeof data.query === 'string' ? normalize(data.query).slice(0, 100) : '';
        const offset = Number.isSafeInteger(data.offset) && data.offset >= 0 ? data.offset : 0;
        const albums = await sql`
          SELECT a.id, a.first_name AS first, a.last_name AS last, a.family, a.resort,
            COALESCE((SELECT json_agg(json_build_object('card', c.card, 'date', c.unlocked_at) ORDER BY c.card)
              FROM rise_cards c WHERE c.album_id = a.id), '[]'::json) AS progress
          FROM rise_albums a WHERE ${query} = '' OR strpos(lower(a.first_name || ' ' || a.last_name), ${query}) > 0
          OR strpos(lower(a.last_name || ' ' || a.first_name), ${query}) > 0
          ORDER BY lower(a.last_name), lower(a.first_name), a.id LIMIT 31 OFFSET ${offset}
        `;
        return reply({albums:albums.slice(0, 30), nextOffset:albums.length > 30 ? offset + 30 : null});
      }
      case 'admin-export': {
        const rows = await sql`
          SELECT a.first_name AS first, a.last_name AS last, a.family, a.resort,
            (SELECT count(*) FROM rise_cards c WHERE c.album_id = a.id) AS cards
          FROM rise_albums a ORDER BY lower(a.last_name), lower(a.first_name), a.id
        `;
        const {makeWorkbook} = await import('./lib/documents.mjs');
        const workbook = await makeWorkbook(rows, data.lang === 'en' ? 'en' : 'fr');
        return new Response(workbook, {headers:{
          'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'Cache-Control':'no-store', 'Content-Disposition':'attachment; filename="Rise-Up-Participants.xlsx"'
        }});
      }
      case 'admin-code': {
        if (typeof data.id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(data.id)) {
          return reply({error:'invalid'}, 400);
        }
        const code = randomBytes(6).toString('hex').toUpperCase();
        const rows = await sql`
          INSERT INTO rise_recovery (album_id, code_hash, expires_at)
          SELECT id, ${hash(code)}, now() + interval '15 minutes' FROM rise_albums WHERE id = ${data.id}
          ON CONFLICT (album_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires_at = EXCLUDED.expires_at
          RETURNING expires_at
        `;
        return rows.length ? reply({code:code.match(/.{4}/g).join('-'), expiresAt:rows[0].expires_at})
          : reply({error:'not_found'}, 404);
      }
      default:
        return reply({error:'unknown_action'}, 400);
    }
  } catch (error) {
    console.error('Rise Up database request failed', typeof error.code === 'string' ? error.code : error.name);
    return reply({error:'unavailable'}, 503);
  }
}
