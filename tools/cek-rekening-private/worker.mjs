const finCloudBase = 'https://api.fincloud.my.id/v1';
const bankCodes = new Set(['bca', 'bri', 'bni', 'mandiri']);
const sampleNumbers = new Set(['0001230001', '0001230002', '0001230003', '0001230004']);
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

function reply(status, code, message) {
  return Response.json({ status: code, message }, { status, headers });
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
        const body = page.replace('data-live-check="demo"', `data-live-check="${liveMode}"`);
        return new Response(body, { headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' } });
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
