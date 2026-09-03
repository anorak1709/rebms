import type { z, ZodTypeAny } from 'zod';

const TOKEN_KEY = 'rebms.accessToken';

/**
 * localStorage rather than an httpOnly cookie, deliberately and temporarily.
 *
 * It is readable by any script on the origin, so it is the wrong place for a
 * token in production. It is right for now because the token is minted by the
 * local dev issuer; when Supabase auth is wired in, its client owns session
 * storage and refresh, and this module goes away. Recorded so the shortcut is
 * not mistaken for a decision.
 */
export const tokenStore = {
  get: (): string | null => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token: string): void => {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* private mode: the session simply does not persist */
    }
  },
  clear: (): void => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* nothing to do */
    }
  },
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = {
  method?: string;
  body?: unknown;
  /** Set false for the login call, which has no token yet. */
  authenticated?: boolean;
};

async function request(path: string, options: RequestOptions = {}): Promise<unknown> {
  const { method = 'GET', body, authenticated = true } = options;

  const headers: Record<string, string> = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (authenticated) {
    const token = tokenStore.get();
    if (token) headers.authorization = `Bearer ${token}`;
  }

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Could not reach the API. Is it running?');
  }

  if (response.status === 204) return undefined;

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const message =
      (payload as { message?: string | string[] } | null)?.message ?? response.statusText;
    throw new ApiError(response.status, Array.isArray(message) ? message.join(', ') : message);
  }

  return payload;
}

/**
 * Parses every response against the same schema the API validates it with.
 *
 * The generic is the schema, not its output: `ZodSchema<T>` fixes the schema's
 * *input* type to `unknown`, which a ZodObject does not satisfy, so inference
 * silently degrades to `unknown`. Inferring from the schema keeps it precise.
 */
export async function apiGet<S extends ZodTypeAny>(path: string, schema: S): Promise<z.infer<S>> {
  return schema.parse(await request(path)) as z.infer<S>;
}

export async function apiSend<S extends ZodTypeAny>(
  path: string,
  schema: S,
  options: RequestOptions,
): Promise<z.infer<S>> {
  return schema.parse(await request(path, options)) as z.infer<S>;
}

export async function apiVoid(path: string, options: RequestOptions): Promise<void> {
  await request(path, options);
}

/**
 * Authenticated fetch for the endpoints that do not return JSON — the CSV
 * exports and the rendered agreement. They carry a bearer token, so they
 * cannot simply be an `<a href>`.
 */
export async function apiBlob(path: string): Promise<Blob> {
  const token = tokenStore.get();
  const response = await fetch(`/api${path}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    throw new ApiError(response.status, response.statusText);
  }
  return response.blob();
}
