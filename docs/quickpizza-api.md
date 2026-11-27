# QuickPizza API — quick reference for this repo

System under test: [Grafana QuickPizza](https://github.com/grafana/quickpizza), the official k6 demo application.
Full contract: https://raw.githubusercontent.com/grafana/quickpizza/main/quickpizza-openapi.yaml

| Where | URL | Use in this repo |
|---|---|---|
| Local Docker | http://localhost:3333 (`npm run target:up`) | all profiles (`TEST_ENV=local` / `ci`) |
| Public demo | https://quickpizza.grafana.com | **smoke only** (`TEST_ENV=public`) — small-scale tests only |

**Auth:** header `Authorization: token <16 chars>`. Anonymous visitors use any random 16-char token (like the web UI).
Registered users: `POST /api/users` → `POST /api/users/token/login` → `{ "token": "..." }`.

## Endpoints used by the tests

| Name tag (endpoints.ts) | Request | Expected | Journey |
|---|---|---|---|
| `GET /api/quotes` | `GET /api/quotes` | 200 `{quotes: string[]}` | browse |
| `GET /api/doughs` | `GET /api/doughs` | 200 `{doughs: [...]}` | browse |
| `GET /api/tools` | `GET /api/tools` | 200 `{tools: string[]}` | browse |
| `GET /api/ingredients/:type` | `GET /api/ingredients/{olive_oil\|tomato\|mozzarella\|topping}` | 200 `{ingredients: [...]}` | browse |
| `POST /api/pizza` | body = Restrictions (see below) | 200 `{pizza: {id, name, ingredients, ...}}` | browse, rate |
| `POST /api/users` | `{username (max 32), password}` | 201 `{id, username}` | rate (once per VU) |
| `POST /api/users/token/login` | `{username, password}` | 200 `{token}` | rate (once per VU) |
| `POST /api/ratings` | `{stars: 1-5, pizza_id}` | 201 Rating | rate |
| `GET /api/ratings` | — | 200 `{ratings: [...]}` | rate |

**Restrictions** (all optional): `maxCaloriesPerSlice`, `mustBeVegetarian`, `excludedIngredients[]`,
`excludedTools[]`, `maxNumberOfToppings`, `minNumberOfToppings`, `customName`.

## Other endpoints you can add later (`/perf-new-test`)
`GET /api/pizza/{id}`, `GET|PUT|PATCH|DELETE /api/ratings/{id}`, `DELETE /api/ratings`, `GET /api/names`,
`GET /api/adjectives`, `POST /api/users/token/logout`, probes `GET /ready`, `GET /healthz`, `GET /metrics`,
and HTTP-testing helpers such as `GET /api/delay/{delay}` and `GET /api/status/{status}`.
