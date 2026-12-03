import assert from 'node:assert/strict';
import worker, { ReleaseAudioWrites, LIMIT, WARNING } from '../cloudflare/release-audio.mjs';

const origin = 'https://velardream.com';
const host = 'https://audio.velardream.com';
const key = 'studio-' + '1'.repeat(32) + '.mp3';
const url = host + '/release-audio/' + key;
const token = 'Bearer e30.' + Buffer.from('{"sub":"owner"}').toString('base64url') + '.fixture';
const audio = new Uint8Array([0xff, 0xfb, 0x10, 0x00, 0, 0]);
const objects = new Map([[key, { size: LIMIT - audio.length, bytes: audio }]]);
let published = false;
let authorized = true;
const previousFetch = globalThis.fetch;
globalThis.fetch = async (target, options) => {
  if (target.includes('/vmm_admins/')) {
    assert.equal(options.headers.Authorization, token);
    return Response.json({ fields: { enabled: { booleanValue: authorized } } });
  }
  assert.ok(target.includes('/vmm_public_pages/landing'));
  const values = published ? [{ mapValue: { fields: {
    visible: { booleanValue: true }, mediaProvider: { stringValue: 'mp3' }, mediaUrl: { stringValue: url }
  } } }] : [];
  return Response.json({ fields: { content: { mapValue: { fields: { releases: { mapValue: { fields: {
    cards: { arrayValue: { values } }
  } } } } } } } });
};
const bucket = {
  async list() { return { objects: [...objects.entries()].map(([key, value]) => ({ key, ...value })) }; },
  async put(key, bytes, metadata) { objects.set(key, { size: bytes.length, bytes, customMetadata: metadata.customMetadata }); },
  async delete(key) { objects.delete(key); },
  async head(key) { return objects.get(key); },
  async get(key, options) {
    const item = objects.get(key);
    const range = options.range;
    return item && { body: range ? item.bytes.slice(range.offset, range.offset + range.length) : item.bytes };
  }
};
let operation = Promise.resolve();
const ledger = new Map();
const state = { storage:{get:async key=>ledger.get(key),put:async (key,value)=>ledger.set(key,value)},blockConcurrencyWhile(fn) {
  const result = operation.then(fn);
  operation = result.catch(() => {});
  return result;
} };
const writes = new ReleaseAudioWrites(state, { RELEASE_AUDIO: bucket });
const env = { RELEASE_AUDIO: bucket, RELEASE_AUDIO_WRITES: { idFromName: name => name, get: () => writes } };
const call = (path, method, headers = {}, body) => worker.fetch(new Request(host + path, { method, headers, body }), env);
const admin = { Origin: origin, Authorization: token, 'X-File-Name': encodeURIComponent('Joulun valo.mp3') };
try {
  assert.equal((await call('/api/files', 'GET')).status, 403);
  authorized = false;
  assert.equal((await call('/api/files', 'GET', admin)).status, 403);
  authorized = true;
  const list = await (await call('/api/files', 'GET', admin)).json();
  assert.equal(list.used, LIMIT - audio.length);
  assert.equal(list.warning, WARNING);
  assert.equal((await call('/api/files', 'POST', admin, new Uint8Array(4))).status, 400);
  const responses = await Promise.all([call('/api/files', 'POST', admin, audio), call('/api/files', 'POST', admin, audio)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [201, 409]);
  assert.equal((await call('/release-audio/' + key, 'GET')).status, 404);
  assert.equal((await call('/api/files/' + key, 'GET', admin)).status, 200);
  published = true;
  objects.get(key).size = audio.length;
  assert.equal((await call('/api/files/' + key, 'DELETE', admin)).status, 409);
  const range = await call('/release-audio/' + key, 'GET', { Range: 'bytes=1-2' });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('Content-Range'), 'bytes 1-2/6');
  assert.deepEqual(new Uint8Array(await range.arrayBuffer()), audio.slice(1, 3));
  assert.equal(ledger.get('playback').count,1);
  ledger.get('playback').count=50_000;
  assert.equal((await call('/release-audio/' + key, 'GET')).status,429);
  ledger.clear();
  assert.equal((await call('/release-audio/' + key, 'GET', { Range: 'bytes=7-' })).status, 416);
  published = false;
  assert.equal((await call('/api/files/' + key, 'DELETE', admin)).status, 200);
  assert.equal(objects.has(key), false);
  assert.equal((await call('/api/files', 'POST', admin, audio)).status, 201);
} finally {
  globalThis.fetch = previousFetch;
}
console.log('PASS release MP3 authorization, quota and concurrent uploads, protected unpublished files, ranged playback and deletion.');
