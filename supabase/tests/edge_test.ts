// Run from supabase/functions with deno test --no-config --lock=deno.lock --frozen
// --allow-env --allow-read=. --deny-net ../tests/edge_test.ts. No provider or Supabase endpoint is contacted.
import { checkedRows } from '../functions/_shared/catalog.ts';
import { checkRateLimit } from '../functions/_shared/rate-limit.ts';
import { retrySeconds } from '../functions/_shared/provider.ts';

type Body = Record<string, unknown>;
type Handler = (req: Request) => Promise<Response>;
const owner = '00000000-0000-4000-8000-000000000001';
const event = '00000000-0000-4000-8000-000000000002';
const friend = '00000000-0000-4000-8000-000000000003';
const origin = 'https://fixture.supabase.co';
const env = {
  SUPABASE_URL: origin, SUPABASE_ANON_KEY: 'synthetic', SUPABASE_SERVICE_ROLE_KEY: 'fixture-service',
  IGDB_CLIENT_ID: 'fixture-client', IGDB_CLIENT_SECRET: 'fixture-igdb', STEAM_WEB_API_KEY: 'fixture-steam',
  WEBHOOK_SECRET: 'synthetic-hook',
};
function equal(actual: unknown, expected: unknown) {
  if (actual !== expected) throw new Error('Expected ' + expected + ', got ' + actual);
}
function ok(value: unknown) {
  if (!value) throw new Error('Assertion failed');
}
function request(body: Body, hook = env.WEBHOOK_SECRET) {
  return new Request(origin, {
    method: 'POST', headers: { authorization: 'Bearer fixture', 'x-webhook-secret': hook },
    body: JSON.stringify(body),
  });
}

Deno.test('Catálogo · faltantes y respuestas ambiguas no producen identidad', () => {
  const games = [{ id: 2, name: 'Otro' }, { id: 1, name: 'Uno', cover: { image_id: 'a1' } }];
  const [game] = checkedRows([1], games);
  equal(game.title, 'Uno');
  equal(game.cover_url, 'https://images.igdb.com/igdb/image/upload/t_cover_big/a1.jpg');
  for (const data of [[], [games[0]], [...games, games[1]]]) {
    let rejected = false;
    try { checkedRows([1], data); } catch { rejected = true; }
    ok(rejected);
  }
  equal(retrySeconds('125'), 125);
  equal(retrySeconds('bad'), 60);
});

Deno.test('Edge · contratos aislados con Auth, PostgREST y proveedores simulados', async t => {
  const initialFetch = globalThis.fetch;
  const initialServe = Deno.serve;
  const original = Object.keys(env).map(key => [key, Deno.env.get(key)] as const);
  let current: Handler;
  const receipt = new Set<string>();
  const writes: Body[] = [];
  let providerCalls = 0, deliveries = 0, pauses = 0;
  let mode = 'ok';
  try {
    for (const [key, value] of Object.entries(env)) Deno.env.set(key, value);
    Object.assign(Deno, { serve: (handler: Handler) => { current = handler; } });
    globalThis.fetch = async (input, init) => {
      const req = new Request(input, init);
      const url = new URL(req.url);
      const name = url.pathname.split('/').pop();
      const json = (body: unknown) => Response.json(body);
      if (url.origin === origin) {
        if (url.pathname === '/auth/v1/user') return json({ id: owner });
        if (name === 'check_igdb_rate_limit' || name === 'reserve_provider') {
          if ((await req.json()).p_pause === 120) pauses++;
          return mode === 'noQuota' ? new Response('unavailable', { status: 400 }) : json(true);
        }
        if (name === 'games' && req.method === 'GET' && url.searchParams.get('select') === 'igdb_id') return json([]);
        if (name === 'games' && req.method === 'GET') return json([{
          title: 'Uno', metacritic_score: 70,
          duracionde_time: { found: true, checked_at: '2021-01-01', main: 5 },
        }]);
        if (name === 'games') {
          writes.push(await req.json());
          return json([]);
        }
        if (name === 'users' && req.method === 'PATCH') {
          equal(url.searchParams.get('id'), 'eq.' + owner);
          writes.push(await req.json());
          return json({ id: owner });
        }
        if (name === 'users') return json([{ steam_id: null, display_name: 'QA' }]);
        if (name === 'edge_webhook_receipts') {
          const key = (await req.json()).source + ':' + event;
          if (receipt.has(key)) return json([]);
          receipt.add(key);
          return json([{ event_id: event }]);
        }
        if (name === 'review_comments') return json([{
          id: event, user_id: owner, review_id: event, content: 'QA', created_at: new Date().toISOString(),
        }]);
        if (name === 'activity_feed') return json([{
          id: event, user_id: owner, action_type: 'status_change', metadata: { status: 'playing' },
          created_at: new Date().toISOString(),
        }]);
        if (name === 'reviews') return json([{ user_id: friend }]);
        if (name === 'v_friend_pairs') return json([{ friend_id: friend }]);
        if (name === 'notification_preferences') return json([]);
        if (name === 'push_tokens') return json([{ token: 'fixture-only' }]);
        if (name === 'send-push-notification') { deliveries++; return json({ sent: 1 }); }
        throw new Error('Unexpected mocked route ' + name);
      }
      if (url.hostname === 'id.twitch.tv') return json({ access_token: 'fixture-only', expires_in: 3600 });
      if (url.hostname === 'api.igdb.com') return json([{ id: 1, name: 'Uno', cover: { image_id: 'a1' } }]);
      providerCalls++;
      if (mode === 'busy') return new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
      if (mode === 'empty') return new Response('<html>changed</html>');
      if (url.hostname === 'api.steampowered.com') {
        return json({ response: { players: [{ steamid: '76561190000000321', personaname: 'QA' }] } });
      }
      ok(url.pathname.includes('uno'));
      return new Response('<script type="application/ld+json">' + JSON.stringify({
        '@type': 'VideoGame', name: mode === 'wrong' ? 'Otro' : 'Uno',
        aggregateRating: { reviewCount: 20, ratingValue: 90 },
        additionalProperty: [{ name: 'Main Story', value: 'PT10H' }],
      }) + '</script>');
    };

    await t.step('Sin contador no se permiten consultas externas', async () => {
      mode = 'noQuota';
      const opts = { bucketKey: 'fixture', maxRequests: 1, windowSeconds: 30 };
      equal((await checkRateLimit(opts)).allowed, false);
      Deno.env.delete('SUPABASE_SERVICE_ROLE_KEY');
      equal((await checkRateLimit(opts)).allowed, false);
      Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', env.SUPABASE_SERVICE_ROLE_KEY);
      mode = 'ok';
    });

    await t.step('Alta de catálogo · solo se acepta la identidad devuelta por IGDB', async () => {
      await import('../functions/ensure-catalog/index.ts');
      const payload = { title: 'Otro', cover_url: 'https://example.test/cover.png' };
      equal((await current(request({ ids: [-42], ...payload }))).status, 400);
      equal((await current(request({ ids: [2], ...payload }))).status, 503);
      equal(writes.length, 0);
      equal((await current(request({ ids: [1], ...payload }))).status, 200);
      const [row] = writes[0] as unknown as Body[];
      equal(row.title, 'Uno');
      equal(row.cover_url, 'https://images.igdb.com/igdb/image/upload/t_cover_big/a1.jpg');
    });

    for (const [name, field, fallback, expected] of [
      ['get-metacritic-score', 'metascore', 70, 90], ['fetch-duracionde-time', 'main', 5, 10],
    ] as const) {
      await t.step(name + ' · conserva la última copia y solo persiste coincidencias', async () => {
        await import('../functions/' + name + '/index.ts');
        const lookup = () => current(request({ gameId: '1', igdb_id: 1, title: 'Otro', metacriticSlug: 'otro' }));
        const previous = writes.length, before = providerCalls, paused = pauses;
        for (mode of ['noQuota', 'wrong', 'empty', 'busy']) {
          const result = await (await lookup()).json();
          equal(result[field], fallback);
          equal(writes.length, previous);
        }
        equal(pauses, paused + 1);
        equal(providerCalls, before + 3);
        mode = 'ok';
        equal((await (await lookup()).json())[field], expected);
        equal(writes.length, previous + 1);
      });
    }
    await t.step('Steam · actualización requerida antes de consultar el proveedor y desvinculación propia', async () => {
      await import('../functions/steam-library-import/index.ts');
      const before = providerCalls;
      equal((await current(request({ minPlaytimeMinutes: 10 }))).status, 426);
      equal(providerCalls, before);
      await import('../functions/resolve-steam-id/index.ts');
      equal((await current(request({ owner: friend, unlink: true }))).status, 403);
      equal((await current(request({ owner, urlOrId: '76561190000000321' }))).status, 200);
      equal(writes.at(-1)?.steam_name, 'QA');
      equal((await current(request({ owner, unlink: true }))).status, 200);
      equal(writes.at(-1)?.steam_id, null);
    });
    for (const name of ['notify-comment', 'notify-friend-activity']) {
      await t.step(name + ' · descarta configuración ausente, credencial incorrecta y repetición', async () => {
        await import('../functions/' + name + '/index.ts');
        const before = deliveries;
        const body = { record: { id: event } };
        Deno.env.delete('WEBHOOK_SECRET');
        equal((await current(request(body))).status, 401);
        Deno.env.set('WEBHOOK_SECRET', env.WEBHOOK_SECRET);
        equal((await current(request(body, 'wrong'))).status, 401);
        equal(deliveries, before);
        await Promise.all([current(request(body)), current(request(body))]);
        equal(deliveries, before + 1);
      });
    }
  } finally {
    globalThis.fetch = initialFetch;
    Object.assign(Deno, { serve: initialServe });
    for (const [key, value] of original) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
});
