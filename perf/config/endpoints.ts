/**
 * Logical endpoint names (QuickPizza API). Every request is tagged with { name: <value> }
 * so dynamic URLs are grouped and per-endpoint thresholds/baselines work.
 */
export const EP = {
  quotes: 'GET /api/quotes',
  doughs: 'GET /api/doughs',
  tools: 'GET /api/tools',
  ingredients: 'GET /api/ingredients/:type',
  recommend: 'POST /api/pizza',
  pizzaById: 'GET /api/pizza/:id',
  register: 'POST /api/users',
  login: 'POST /api/users/token/login',
  rate: 'POST /api/ratings',
  listRatings: 'GET /api/ratings',
} as const;

export type EndpointName = (typeof EP)[keyof typeof EP];
