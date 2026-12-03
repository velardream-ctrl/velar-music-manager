const ORIGIN = 'https://velardream.com';
const MEDIA_ORIGIN = 'https://audio.velardream.com';
const DATABASE = 'https://firestore.googleapis.com/v1/projects/velardream-records-studio/databases/(default)/documents';
export const LIMIT = 9_000_000_000;
export const WARNING = 8_000_000_000;
const MAX_FILE = 25_000_000;
const DAILY_PUBLIC_LIMIT = 50_000;
const SNAPSHOT_TTL = 15;
const KEY = /^studio-[0-9a-f]{32}\.mp3$/;
const cors = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-File-Name',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
  'Cache-Control': 'no-store'
};

function json(data, status = 200) {
  return Response.json(data, { status, headers: cors });
}

function mediaUrl(key) {
  return MEDIA_ORIGIN + '/release-audio/' + key;
}

async function isAdmin(request) {
  const token = request.headers.get('Authorization') || '';
  const parts = /^Bearer [\w-]+\.([\w-]+)\.[\w-]+$/.exec(token);
  if (!parts || token.length > 8192) return false;
  let uid;
  try {
    uid = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))).sub;
  } catch {
    return false;
  }
  if (typeof uid !== 'string' || !/^[\w-]{1,128}$/.test(uid)) return false;
  // Firestore validates the Firebase token, Google sign-in and matching UID.
  const response = await fetch(DATABASE + '/vmm_admins/' + uid, {
    headers: { Authorization: token },
    cache: 'no-store'
  });
  return response.ok && (await response.json()).fields?.enabled?.booleanValue === true;
}

async function publishedKeys() {
  const response = await fetch(DATABASE + '/vmm_public_pages/landing?mask.fieldPaths=content.releases.cards', { cache: 'no-store' });
  if (!response.ok) throw new Error('Public snapshot unavailable');
  const snapshot = await response.json();
  const cards = snapshot.fields?.content?.mapValue?.fields?.releases?.mapValue?.fields?.cards?.arrayValue?.values || [];
  const paths = cards.map(card => card.mapValue?.fields).filter(fields =>
    fields?.visible?.booleanValue === true && fields.mediaProvider?.stringValue === 'mp3'
  ).map(fields => fields.mediaUrl?.stringValue);
  return new Set(paths);
}

async function publicKeys(ctx) {
  if (!ctx || !globalThis.caches?.default) return publishedKeys();
  const key = new Request(MEDIA_ORIGIN + '/internal/published-mp3');
  const cache = caches.default;
  const cached = await cache.match(key);
  if (cached) return new Set(await cached.json());
  const paths = await publishedKeys();
  const response = Response.json([...paths], { headers: { 'Cache-Control': 'max-age=' + SNAPSHOT_TTL } });
  ctx.waitUntil(cache.put(key, response).catch(() => {}));
  return paths;
}

async function inventory(bucket) {
  const files = [];
  let cursor;
  do {
    const page = await bucket.list({ prefix: 'studio-', cursor, include: ['customMetadata'] });
    for (const entry of page.objects) {
      if (KEY.test(entry.key)) {
        files.push({ key: entry.key, name: entry.customMetadata?.name || entry.key, size: entry.size, url: mediaUrl(entry.key) });
      }
    }
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
  const used = files.reduce((total, file) => total + file.size, 0);
  return { files, used, limit: LIMIT, warning: WARNING };
}

async function readFile(request) {
  const declared = Number(request.headers.get('Content-Length'));
  if (declared > MAX_FILE || !request.body) return null;
  const reader = request.body.getReader();
  const pieces = [];
  let length = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_FILE) {
        await reader.cancel();
        return null;
      }
      pieces.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (length < 4) return null;
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const piece of pieces) {
    bytes.set(piece, offset);
    offset += piece.length;
  }
  const id3 = bytes[0] === 73 && bytes[1] === 68 && bytes[2] === 51;
  const frame = bytes[0] === 255 && (bytes[1] & 224) === 224 && (bytes[1] & 6) !== 0;
  return id3 || frame ? bytes : null;
}

export class ReleaseAudioWrites {
  constructor(state, env) {
    this.state = state;
    this.bucket = env.RELEASE_AUDIO;
  }
  async fetch(request) {
    const path = new URL(request.url).pathname;
    const key = path.split('/').pop();
    if (request.method === 'POST' && path === '/internal/playback-budget') {
      const day = new Date().toISOString().slice(0, 10);
      return this.state.blockConcurrencyWhile(async () => {
        const previous = await this.state.storage.get('playback');
        const count = previous?.day === day ? previous.count : 0;
        if (count >= DAILY_PUBLIC_LIMIT) return new Response(null, { status: 429 });
        await this.state.storage.put('playback', { day, count: count + 1 });
        return new Response(null, { status: 204 });
      });
    }
    if (request.method === 'POST') {
      let name;
      try {
        name = decodeURIComponent(request.headers.get('X-File-Name') || '');
      } catch {
        return json({ error: 'Имя файла не распознано.' }, 400);
      }
      if (!/\.mp3$/i.test(name) || name.length > 220) return json({ error: 'Выбери файл MP3.' }, 400);
      const bytes = await readFile(request);
      if (!bytes) return json({ error: 'Нужен корректный MP3 объёмом до 25 МБ.' }, 400);
      return this.state.blockConcurrencyWhile(async () => {
        const { used } = await inventory(this.bucket);
        if (used + bytes.length > LIMIT) {
          return json({ error: 'Файл не помещается. Удали ненужный MP3 и повтори загрузку.', used, limit: LIMIT, warning: WARNING }, 409);
        }
        const fileKey = 'studio-' + crypto.randomUUID().replace(/-/g, '') + '.mp3';
        await this.bucket.put(fileKey, bytes, {
          httpMetadata: { contentType: 'audio/mpeg' },
          customMetadata: { name }
        });
        return json({ url: mediaUrl(fileKey), used: used + bytes.length, limit: LIMIT, warning: WARNING }, 201);
      });
    }
    if (request.method === 'DELETE' && KEY.test(key)) {
      return this.state.blockConcurrencyWhile(async () => {
        if ((await publishedKeys()).has(mediaUrl(key))) {
          return json({ error: 'Этот MP3 используется на сайте. Сначала опубликуй карточку с другим источником или скрой её.' }, 409);
        }
        await this.bucket.delete(key);
        return json({ deleted: true });
      });
    }
    return json({ error: 'Неизвестная операция.' }, 404);
  }
}

async function serveAudio(request, bucket, key) {
  const head = await bucket.head(key);
  if (!head) return new Response(null, { status: 404 });
  let offset = 0;
  let length = head.size;
  const header = request.headers.get('Range');
  const range = header && /^bytes=(\d*)-(\d*)$/.exec(header);
  if (header) {
    if (!range || !(range[1] || range[2])) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + head.size } });
    offset = range[1] ? Number(range[1]) : Math.max(0, head.size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), head.size - 1) : head.size - 1;
    length = end - offset + 1;
    if (offset >= head.size || length <= 0) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + head.size } });
  }
  const headers = {
    'Content-Type': 'audio/mpeg', 'Accept-Ranges': 'bytes', 'Content-Length': String(length),
    'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'no-store'
  };
  if (header) headers['Content-Range'] = 'bytes ' + offset + '-' + (offset + length - 1) + '/' + head.size;
  const object = request.method === 'HEAD' ? null : await bucket.get(key, header ? { range: { offset, length } } : {});
  if (request.method !== 'HEAD' && !object) return new Response(null, { status: 404 });
  return new Response(object?.body ?? null, { status: header ? 206 : 200, headers });
}

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    try {
      if (path === '/api/files' || path.startsWith('/api/files/')) {
        if (request.headers.get('Origin') !== ORIGIN) return new Response(null, { status: 403 });
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
        if (!await isAdmin(request)) return json({ error: 'Требуется вход администратора.' }, 403);
        if (request.method === 'GET' && path === '/api/files') {
          const [listing, published] = await Promise.all([inventory(env.RELEASE_AUDIO), publishedKeys()]);
          listing.files.forEach(file => { file.published = published.has(file.url); });
          return json(listing);
        }
        if (request.method === 'GET' && path.startsWith('/api/files/')) {
          const key = path.slice('/api/files/'.length);
          if (!KEY.test(key)) return json({ error: 'Файл не найден.' }, 404);
          const response = await serveAudio(request, env.RELEASE_AUDIO, key);
          return new Response(response.body, { status: response.status, headers: { ...Object.fromEntries(response.headers), ...cors } });
        }
        const writes = env.RELEASE_AUDIO_WRITES.get(env.RELEASE_AUDIO_WRITES.idFromName('release-audio'));
        return await writes.fetch(request);
      }
      const key = path.slice('/release-audio/'.length);
      if (!path.startsWith('/release-audio/') || !KEY.test(key) || !['HEAD', 'GET'].includes(request.method)) return new Response(null, { status: 404 });
      const client = request.headers.get('CF-Connecting-IP');
      if (client && env.RELEASE_AUDIO_RATE_LIMIT) {
        const allowed = await env.RELEASE_AUDIO_RATE_LIMIT.limit({ key: client });
        if (!allowed.success) return new Response(null, { status: 429, headers: { 'Retry-After': '60' } });
      }
      if (!(await publicKeys(ctx)).has(mediaUrl(key))) return new Response(null, { status: 404 });
      const budget = env.RELEASE_AUDIO_WRITES.get(env.RELEASE_AUDIO_WRITES.idFromName('release-audio-playback'));
      const reservation = await budget.fetch(new Request(MEDIA_ORIGIN + '/internal/playback-budget', { method: 'POST' }));
      if (reservation.status === 429) return new Response(null, { status: 429 });
      if (reservation.status !== 204) throw new Error('Public request budget unavailable');
      return await serveAudio(request, env.RELEASE_AUDIO, key);
    } catch {
      return json({ error: 'Хранилище временно недоступно. Попробуй позже.' }, 503);
    }
  }
};
