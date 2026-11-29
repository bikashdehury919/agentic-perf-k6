import { fail, group } from 'k6';
import exec from 'k6/execution';
import { EP } from '../config/endpoints.ts';
import type { EnvironmentConfig } from '../config/environments.ts';
import { ApiClient, anonymousToken } from '../lib/client.ts';
import { journeyRateDuration, pizzasRecommended, ratingsCreated } from '../lib/metrics.ts';
import { pick, randInt, think } from '../lib/random.ts';

const PASSWORD = 'k6-Passw0rd!';

// Module scope is per-VU in k6: one registered user + session per virtual user.
let session: ApiClient | undefined;

function login(env: EnvironmentConfig): ApiClient {
  if (session) return session;
  const client = new ApiClient(env.baseUrl, anonymousToken());
  // Unique, <= 32 chars (QuickPizza limit). Registered once per VU, reused for all its iterations.
  const username = `k6_${exec.vu.idInTest}_${Date.now().toString(36)}`.slice(0, 32);

  group('rate: register + login', () => {
    client.post(EP.register, '/api/users', { username, password: PASSWORD }, { expectedStatus: 201 });
    const res = client.post(
      EP.login,
      '/api/users/token/login',
      { username, password: PASSWORD },
      {
        validate: (r) => typeof r.json('token') === 'string',
      },
    );
    if (res.status !== 200) fail(`login failed for ${username}: HTTP ${res.status}`);
    client.setToken(res.json('token') as string);
  });

  session = client;
  return client;
}

/** Registered user: get a recommendation, view it by id, rate it 1-5 stars, read own ratings back. */
export function rateFlow(env: EnvironmentConfig, restrictions: readonly object[]): void {
  const client = login(env);
  const started = Date.now();
  let thinkMs = 0;

  let pizzaId: number | undefined;
  group('rate: get recommendation', () => {
    const res = client.post(EP.recommend, '/api/pizza', pick(restrictions), {
      validate: (r) => typeof r.json('pizza.id') === 'number',
    });
    if (res.status === 200) {
      pizzasRecommended.add(1);
      pizzaId = res.json('pizza.id') as number;
    }
  });
  thinkMs += think(env.thinkTime);

  if (pizzaId !== undefined) {
    // Spec: GET /api/pizza/{id} returns the Pizza object unwrapped (not { pizza: ... }).
    group('rate: view pizza', () => {
      client.get(EP.pizzaById, `/api/pizza/${pizzaId}`, { validate: (r) => r.json('id') === pizzaId });
    });
    group('rate: rate pizza', () => {
      const res = client.post(
        EP.rate,
        '/api/ratings',
        { stars: randInt(1, 5), pizza_id: pizzaId },
        {
          expectedStatus: 201,
          validate: (r) => r.json('pizza_id') === pizzaId,
        },
      );
      if (res.status === 201) ratingsCreated.add(1);
    });
    group('rate: my ratings', () => {
      client.get(EP.listRatings, '/api/ratings', { validate: (r) => Array.isArray(r.json('ratings')) });
    });
  }

  journeyRateDuration.add(Date.now() - started - thinkMs);
  think(env.thinkTime);
}
