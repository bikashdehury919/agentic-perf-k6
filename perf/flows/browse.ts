import { group } from 'k6';
import { EP } from '../config/endpoints.ts';
import type { EnvironmentConfig } from '../config/environments.ts';
import { ApiClient, anonymousToken } from '../lib/client.ts';
import { journeyBrowseDuration, pizzasRecommended } from '../lib/metrics.ts';
import { pick, think } from '../lib/random.ts';

const INGREDIENT_TYPES = ['olive_oil', 'tomato', 'mozzarella', 'topping'] as const;

// Module scope is per-VU in k6: one anonymous visitor identity per virtual user.
let api: ApiClient | undefined;

/** Anonymous visitor: home page quote, pizza-builder data, then a recommendation. */
export function browseFlow(env: EnvironmentConfig, restrictions: readonly object[]): void {
  api ??= new ApiClient(env.baseUrl, anonymousToken());
  const client = api;
  const started = Date.now();
  let thinkMs = 0;

  group('browse: home page', () => {
    client.get(EP.quotes, '/api/quotes', { validate: (r) => Array.isArray(r.json('quotes')) });
  });
  thinkMs += think(env.thinkTime);

  group('browse: pizza builder data', () => {
    client.get(EP.doughs, '/api/doughs', { validate: (r) => Array.isArray(r.json('doughs')) });
    client.get(EP.tools, '/api/tools', { validate: (r) => Array.isArray(r.json('tools')) });
    client.get(EP.ingredients, `/api/ingredients/${pick(INGREDIENT_TYPES)}`, {
      validate: (r) => Array.isArray(r.json('ingredients')),
    });
  });
  thinkMs += think(env.thinkTime);

  group('browse: get recommendation', () => {
    const res = client.post(EP.recommend, '/api/pizza', pick(restrictions), {
      validate: (r) => typeof r.json('pizza.id') === 'number',
    });
    if (res.status === 200) pizzasRecommended.add(1);
  });

  journeyBrowseDuration.add(Date.now() - started - thinkMs);
  think(env.thinkTime);
}
