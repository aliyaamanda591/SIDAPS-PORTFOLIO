const finCloudBase = 'https://api.fincloud.my.id/v1';
const bankCodes = new Set(['bca', 'bri', 'bni', 'mandiri']);
const sampleNumbers = new Set(['0001230001', '0001230002', '0001230003', '0001230004']);
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const encoder = new TextEncoder();

function reply(status, code, message) {
  return Response.json({ status: code, message }, { status, headers });
}

async function jsonBody(request) {
  if (request.headers.get('content-type')?.split(';', 1)[0] !== 'application/json') return null;
  try {
    const data = await request.json();
    return data && typeof data === 'object' && !Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function directoryNumber(provider, input) {
  if (typeof input !== 'string' || input.length > 40) return null;
  const digits = input.trim().replace(/[\s-]/g, '');
  if (provider === 'dana') {
    const number = digits.replace(/^\+?62/, '0').replace(/^8/, '08');
    return /^08[1-9]\d{7,10}$/.test(number) ? number : null;
  }
  return bankCodes.has(provider) && /^\d{5,20}$/.test(digits) ? digits : null;
}

function toHex(buffer) {
  return Array.from(new Uint8Array(buffer), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function keyHash(key) {
  return toHex(await crypto.subtle.digest('SHA-256', encoder.encode(key)));
}

async function directoryFingerprint(secret, owner, provider, number) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return toHex(await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify([owner, provider, number]))));
}

async function directoryRequest(request, url, viewer, env) {
  const db = env.RECIPIENTS_DB;
  const secret = env.RECIPIENT_LOOKUP_KEY;
  const path = url.pathname;
  const lookup = path === '/api/recipients/lookup';
  const isSameOrigin = request.headers.get('origin') === url.origin;
  const apiKey = request.headers.get('x-sidaps-recipient-key') ?? '';

  if (!viewer && (!lookup || !/^sidaps_[a-f0-9]{64}$/.test(apiKey))) {
    return reply(401, 'access_required', 'Masuk ke situs privat atau gunakan kunci API daftar penerima.');
  }
  if (viewer && request.method !== 'GET' && !isSameOrigin) {
    return reply(403, 'forbidden', 'Gunakan formulir pada situs privat ini.');
  }
  if (!db || !secret) return reply(503, 'setup_required', 'Daftar penerima belum siap.');

  try {
    if (lookup && request.method === 'POST') {
      const serviceOwner = viewer ? null : await db.prepare('SELECT owner_id FROM private_recipient_api_keys WHERE key_hash = ?').bind(await keyHash(apiKey)).first();
      const owner = viewer || serviceOwner?.owner_id;
      if (!owner) return reply(401, 'invalid_key', 'Kunci API daftar penerima tidak valid.');
      const data = await jsonBody(request);
      const provider = data?.provider;
      const number = directoryNumber(provider, data?.number);
      if (!number) return reply(400, 'invalid_input', 'Periksa bank atau e-wallet dan format nomor.');
      const digest = await directoryFingerprint(secret, owner, provider, number);
      const entry = await db.prepare('SELECT display_name AS name, provider, last_four AS lastFour FROM private_recipients WHERE owner_id = ? AND provider = ? AND fingerprint = ?').bind(owner, provider, digest).first();
      if (!entry) return reply(404, 'not_listed', 'Nomor belum ada di daftar penerima.');
      return Response.json({ status: 'listed', ...entry }, { headers });
    }

    if (!viewer) return reply(401, 'access_required', 'Masuk ke situs privat untuk mengelola daftar.');

    if (path === '/api/recipients' && request.method === 'GET') {
      const [list, savedKey] = await Promise.all([
        db.prepare('SELECT id, display_name AS name, provider, last_four AS lastFour FROM private_recipients WHERE owner_id = ? ORDER BY updated_at DESC, display_name, id').bind(viewer).all(),
        db.prepare('SELECT 1 AS active FROM private_recipient_api_keys WHERE owner_id = ?').bind(viewer).first(),
      ]);
      return Response.json({ recipients: list.results, apiKeyActive: Boolean(savedKey) }, { headers });
    }

    if (path === '/api/recipients' && request.method === 'POST') {
      const data = await jsonBody(request);
      const provider = data?.provider;
      const number = directoryNumber(provider, data?.number);
      const name = typeof data?.name === 'string' ? data.name.trim() : '';
      if (!name || name.length > 100 || /[\x00-\x1f\x7f]/.test(name) || !number) {
        return reply(400, 'invalid_input', 'Masukkan nama penerima (maksimal 100 karakter) dan nomor yang sesuai.');
      }
      const digest = await directoryFingerprint(secret, viewer, provider, number);
      await db.prepare(`INSERT INTO private_recipients (id, owner_id, provider, fingerprint, last_four, display_name)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (owner_id, provider, fingerprint)
        DO UPDATE SET display_name = excluded.display_name, updated_at = unixepoch()`)
        .bind(crypto.randomUUID(), viewer, provider, digest, number.slice(-4), name).run();
      return reply(200, 'saved', 'Penerima tersimpan.');
    }

    if (path === '/api/recipients/import' && request.method === 'POST') {
      const data = await jsonBody(request);
      if (typeof data?.text !== 'string' || data.text.length > 64000) {
        return reply(400, 'invalid_input', 'Pilih daftar DANA dalam file teks maksimal 64 KB.');
      }
      const lines = data.text.trim().split(/\r?\n/);
      if (lines.length > 500) return reply(400, 'invalid_input', 'Maksimal 500 penerima per impor.');
      const recipients = new Map();
      for (const [index, line] of lines.entries()) {
        if (!line.trim()) continue;
        const match = /^\s*(\+?\d+)[ \t]+(.+?)\s*$/.exec(line);
        const number = directoryNumber('dana', match?.[1]);
        const name = match?.[2];
        if (!number || !name || name.length > 100 || /[\x00-\x1f\x7f]/.test(name)) {
          return reply(400, 'invalid_input', 'Format nomor atau nama tidak sesuai di baris ' + (index + 1) + '.');
        }
        if (recipients.has(number) && recipients.get(number) !== name) {
          return reply(400, 'invalid_input', 'Ada nama berbeda untuk nomor yang sama di baris ' + (index + 1) + '.');
        }
        recipients.set(number, name);
      }
      if (!recipients.size) return reply(400, 'invalid_input', 'Daftar DANA masih kosong.');

      const rows = await Promise.all(Array.from(recipients, async ([number, name]) => [
        crypto.randomUUID(),
        await directoryFingerprint(secret, viewer, 'dana', number),
        number.slice(-4),
        name
      ]));
      const result = await db.prepare(
        'INSERT INTO private_recipients (id, owner_id, provider, fingerprint, last_four, display_name) ' +
        "SELECT json_extract(value, '$[0]'), ?, 'dana', json_extract(value, '$[1]'), " +
        "json_extract(value, '$[2]'), json_extract(value, '$[3]') FROM json_each(?) WHERE 1 " +
        'ON CONFLICT (owner_id, provider, fingerprint) DO NOTHING'
      ).bind(viewer, JSON.stringify(rows)).run();
      const added = result.meta.changes;
      return Response.json({ added, skipped: rows.length - added }, { headers });
    }

    if (path === '/api/recipients/key' && request.method === 'POST') {
      const key = 'sidaps_' + toHex(crypto.getRandomValues(new Uint8Array(32)));
      await db.prepare('INSERT INTO private_recipient_api_keys (owner_id, key_hash) VALUES (?, ?) ON CONFLICT (owner_id) DO UPDATE SET key_hash = excluded.key_hash').bind(viewer, await keyHash(key)).run();
      return Response.json({ key }, { headers });
    }

    if (path === '/api/recipients/key' && request.method === 'DELETE') {
      await db.prepare('DELETE FROM private_recipient_api_keys WHERE owner_id = ?').bind(viewer).run();
      return reply(200, 'revoked', 'Akses API daftar penerima dicabut.');
    }

    const id = /^\/api\/recipients\/([a-f0-9-]{36})$/.exec(path)?.[1];
    if (id && request.method === 'DELETE') {
      const result = await db.prepare('DELETE FROM private_recipients WHERE id = ? AND owner_id = ?').bind(id, viewer).run();
      return result.meta.changes ? reply(200, 'deleted', 'Penerima dihapus.') : reply(404, 'not_listed', 'Penerima tidak ditemukan.');
    }
    return reply(405, 'method_not_allowed', 'Permintaan tidak didukung.');
  } catch {
    return reply(503, 'directory_unavailable', 'Daftar penerima sedang tidak bisa diakses. Coba lagi nanti.');
  }
}

async function readLookup(request) {
  if (request.headers.get('content-type')?.split(';', 1)[0] !== 'application/json') return null;
  try {
    const { provider, number } = await request.json();
    if (typeof number !== 'string') return null;
    if (provider === 'dana' && /^08[1-9]\d{7,10}$/.test(number)) {
      return { path: '/check/ewallet/DANA', body: { phone_number: number } };
    }
    if (bankCodes.has(provider) && /^\d{5,20}$/.test(number) && !sampleNumbers.has(number)) {
      return { path: '/check/bank', body: { bank_code: provider, account_number: number } };
    }
    return null;
  } catch {
    return null;
  }
}

export function createDemoWorker(page, lookup = fetch) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      const viewer = request.headers.get('oai-authenticated-user-id');
      const apiKey = env.FINCLOUD_API_KEY?.trim();

      if (url.pathname === '/' && request.method === 'GET') {
        const liveMode = viewer && apiKey ? 'ready' : 'setup';
        const directoryMode = viewer && env.RECIPIENTS_DB && env.RECIPIENT_LOOKUP_KEY ? 'ready' : 'off';
        const body = page.replace('data-live-check="demo"', `data-live-check="${liveMode}"`)
          .replace('data-directory="off"', `data-directory="${directoryMode}"`);
        return new Response(body, { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' } });
      }
      if (url.pathname === '/api/recipients' || url.pathname.startsWith('/api/recipients/')) {
        return directoryRequest(request, url, viewer, env);
      }
      if (url.pathname !== '/api/account-inquiry') return reply(404, 'route_not_found', 'Halaman tidak tersedia.');
      if (request.method !== 'POST') return reply(405, 'method_not_allowed', 'Gunakan formulir pengecekan.');
      if (!viewer) return reply(401, 'sign_in_required', 'Masuk ke situs privat untuk memeriksa rekening.');
      if (request.headers.get('origin') !== url.origin) return reply(403, 'forbidden', 'Buka formulir dari situs privat ini.');
      if (!apiKey) return reply(503, 'setup_required', 'Kunci API FinCloud belum terpasang.');

      const payload = await readLookup(request);
      if (!payload) return reply(400, 'invalid_input', 'Periksa format nomor. Gunakan nomor milikmu pada bagian cek asli.');

      try {
        const response = await lookup(finCloudBase + payload.path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify(payload.body),
          redirect: 'error',
          signal: AbortSignal.timeout(12000),
        });
        if (response.status === 402) return reply(402, 'payment_required', 'Saldo pengecekan tidak cukup. Periksa dashboard penyedia.');
        if (response.status === 401 || response.status === 403) {
          return reply(503, 'access_unavailable', 'Penyedia menolak akses. Periksa API key dan pengaturan akun.');
        }
        if (response.status === 400 || response.status === 422) {
          return reply(422, 'rejected', 'Penyedia menolak pengecekan nomor ini. Periksa nomor dan pilihan bank atau e-wallet.');
        }
        if (response.status === 429) return reply(429, 'rate_limited', 'Penyedia sedang membatasi permintaan. Coba lagi nanti.');
        if (response.ok) {
          const data = await response.json();
          const name = typeof data?.name === 'string' ? data.name.trim() : '';
          if (data?.status === true && name && name.length <= 255) {
            return Response.json({ status: 'found', name }, { headers });
          }
          if (data?.status === false) {
            return reply(422, 'lookup_failed', 'FinCloud belum berhasil mendapatkan nama. Periksa nomor tujuan dan saldo sebelum mengulang.');
          }
        }
      } catch {
        // Never log the key, submitted number, or provider response.
      }
      return reply(502, 'upstream_unavailable', 'Hasil belum diterima. Periksa saldo di dashboard penyedia sebelum mengulang.');
    },
  };
}
