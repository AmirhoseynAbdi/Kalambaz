import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  encryptWebPushPayload,
  generateVapidKeyPair,
  createVapidAuthHeader,
  toBase64Url,
  validatePushEndpoint,
  validateSubscriptionKeys,
} from './webPush';

function hkdfExtract(salt: Buffer, ikm: Buffer): Buffer {
  return crypto.createHmac('sha256', salt).update(ikm).digest();
}

function hkdfExpand(prk: Buffer, info: Buffer, len: number): Buffer {
  return crypto
    .createHmac('sha256', prk)
    .update(Buffer.concat([info, Buffer.from([0x01])]))
    .digest()
    .subarray(0, len);
}

test('encryptWebPushPayload produces valid RFC 8291 / RFC 8188 aes128gcm ciphertext decryptable by client P-256 key', () => {
  // Generate simulated browser PushSubscription keys
  const clientEcdh = crypto.createECDH('prime256v1');
  clientEcdh.generateKeys();
  const uaPublic = clientEcdh.getPublicKey();
  const authSecret = crypto.randomBytes(16);

  const p256dh = toBase64Url(uaPublic);
  const auth = toBase64Url(authSecret);

  const keyCheck = validateSubscriptionKeys(p256dh, auth);
  assert.equal(keyCheck.valid, true);

  const payload = {
    title: '🥦 معمای امروز کلمباز آماده است',
    body: 'آرش، معمای ۴، ۵ و ۶ حرفی امروز منتشر شد.',
    icon: '/notif-icon-toxic.png',
    badge: '/notification-badge-96.png',
    tag: 'kalambaz-daily',
    url: '/',
  };

  const encryptedBody = encryptWebPushPayload(payload, p256dh, auth);

  // Parse RFC 8188 aes128gcm header: salt(16) || rs(4) || idlen(1) || asPublic(65)
  const salt = encryptedBody.subarray(0, 16);
  const rs = encryptedBody.readUInt32BE(16);
  const idlen = encryptedBody.readUInt8(20);
  const asPublic = encryptedBody.subarray(21, 21 + idlen);
  const ciphertextWithTag = encryptedBody.subarray(21 + idlen);
  const ciphertext = ciphertextWithTag.subarray(0, ciphertextWithTag.length - 16);
  const authTag = ciphertextWithTag.subarray(ciphertextWithTag.length - 16);

  assert.equal(rs, 4096);
  assert.equal(idlen, 65);
  assert.equal(asPublic[0], 0x04);

  // Browser-side ECDH + HKDF + AES-128-GCM decryption
  const sharedSecret = clientEcdh.computeSecret(asPublic);
  const prkKey = hkdfExtract(authSecret, sharedSecret);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0', 'ascii'), uaPublic, asPublic]);
  const ikm = hkdfExpand(prkKey, keyInfo, 32);

  const prk = hkdfExtract(salt, ikm);
  const cek = hkdfExpand(prk, Buffer.from('Content-Encoding: aes128gcm\0', 'ascii'), 16);
  const nonce = hkdfExpand(prk, Buffer.from('Content-Encoding: nonce\0', 'ascii'), 12);

  const decipher = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(authTag);
  const padded = Buffer.concat([decipher.update(ciphertext), decipher.final()]);

  // Last non-zero byte must be 0x02 final-record delimiter
  assert.equal(padded[padded.length - 1], 0x02);
  const decryptedJson = JSON.parse(padded.subarray(0, padded.length - 1).toString('utf8'));
  assert.deepEqual(decryptedJson, payload);
});

test('generateVapidKeyPair, createVapidAuthHeader, and validatePushEndpoint work cleanly', () => {
  const vapid = generateVapidKeyPair('mailto:justhawkstuff@gmail.com');
  const auth = createVapidAuthHeader('https://fcm.googleapis.com', vapid);
  assert.ok(auth.startsWith('vapid t='));
  assert.ok(auth.includes(`, k=${vapid.publicKey}`));

  assert.equal(validatePushEndpoint('https://fcm.googleapis.com/fcm/send/abc').valid, true);
  assert.equal(validatePushEndpoint('https://web.push.apple.com/Q123').valid, true);
  assert.equal(validatePushEndpoint('http://localhost:3000/push').valid, false);
});
