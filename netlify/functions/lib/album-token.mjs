import {createHmac, timingSafeEqual} from 'node:crypto';

export function albumToken(itemId, registrationUrl) {
  return createHmac('sha256', registrationUrl)
    .update('rise-up:album-owner:v1:' + itemId)
    .digest('base64url');
}

export function validAlbumToken(itemId, supplied, registrationUrl) {
  if (!Number.isSafeInteger(itemId) || itemId <= 0 ||
      typeof supplied !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(supplied)) {
    return false;
  }
  return timingSafeEqual(Buffer.from(supplied), Buffer.from(albumToken(itemId, registrationUrl)));
}
