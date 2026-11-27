import http, { type RefinedResponse, type ResponseType } from 'k6/http';
import { check } from 'k6';
import type { EndpointName } from '../config/endpoints.ts';
import { businessErrors } from './metrics.ts';

type Res = RefinedResponse<ResponseType | undefined>;

export interface RequestOptions {
  expectedStatus?: number;
  /** extra payload validation, e.g. (r) => typeof r.json('token') === 'string' */
  validate?: (r: Res) => boolean;
}

/**
 * Thin, typed API client for QuickPizza. Every call:
 *  - sends `Authorization: token <16 chars>` (anonymous token or a user token from login)
 *  - is tagged with a logical endpoint name (groups dynamic URLs)
 *  - runs a status check (+ optional payload check)
 *  - feeds the business_errors Rate so functional failures are visible under load
 */
export class ApiClient {
  constructor(
    private readonly baseUrl: string,
    private token: string,
  ) {}

  setToken(token: string): void {
    this.token = token;
  }

  get(name: EndpointName, path: string, opts: RequestOptions = {}): Res {
    return this.send('GET', name, path, null, opts);
  }

  post(name: EndpointName, path: string, body: unknown, opts: RequestOptions = {}): Res {
    return this.send('POST', name, path, JSON.stringify(body ?? {}), opts);
  }

  private send(method: 'GET' | 'POST', name: EndpointName, path: string, body: string | null, opts: RequestOptions): Res {
    const res = http.request(method, this.baseUrl + path, body, {
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `token ${this.token}`,
      },
      tags: { name },
      timeout: '10s',
    });

    const expected = opts.expectedStatus ?? 200;
    const ok = check(
      res,
      {
        [`${name} -> ${expected}`]: (r) => r.status === expected,
        ...(opts.validate ? { [`${name} payload valid`]: (r: Res) => safe(() => opts.validate!(r)) } : {}),
      },
      { name },
    );
    businessErrors.add(!ok, { name });
    return res;
  }
}

/** QuickPizza accepts any 16-character token for anonymous visitors (like its own web UI does). */
export function anonymousToken(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let t = '';
  for (let i = 0; i < 16; i++) t += chars[Math.floor(Math.random() * chars.length)];
  return t;
}

function safe(fn: () => boolean): boolean {
  try {
    return fn();
  } catch {
    return false;
  }
}
