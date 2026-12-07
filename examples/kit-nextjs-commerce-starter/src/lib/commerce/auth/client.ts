import 'server-only';
// Seller/middleware boundary only. Shopper cart and order reads must use the SDK shopper service.
import { commerceAuthConfig } from './config';

type RequestOptions = {
  method?: string;
  headers?: HeadersInit;
  body?: BodyInit | null;
};

const parseBody = async (response: Response): Promise<unknown> => {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
};

const asMessage = (body: unknown, fallback: string): string => {
  if (typeof body === 'string' && body.trim()) return body;
  if (body && typeof body === 'object') {
    const payload = body as {
      error?: unknown;
      error_description?: unknown;
      Message?: unknown;
      Errors?: Array<{ Message?: unknown }>;
    };
    const message = [
      payload.error_description,
      payload.error,
      payload.Message,
      payload.Errors?.[0]?.Message,
    ].find((v): v is string => typeof v === 'string' && !!v.trim());
    if (message) return message;
  }

  return fallback;
};

export const requestMiddlewareOrderCloudToken = async (): Promise<{
  accessToken: string;
  expiresIn: number;
}> => {
  if (!commerceAuthConfig.middlewareClientId || !commerceAuthConfig.middlewareClientSecret) {
    throw new Error(
      'Missing ORDERCLOUD_MIDDLEWARE_CLIENT_ID / ORDERCLOUD_MIDDLEWARE_CLIENT_SECRET for gateway order fulfillment'
    );
  }

  const scope = commerceAuthConfig.middlewareScope.split(/\s+/).filter(Boolean);
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: commerceAuthConfig.middlewareClientId,
    client_secret: commerceAuthConfig.middlewareClientSecret,
  });
  if (scope.length) body.set('scope', scope.join(' '));

  let response: Response;
  try {
    response = await fetch(`${commerceAuthConfig.baseApiUrl}/oauth/token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body,
      cache: 'no-store',
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`OrderCloud middleware client_credentials failed (${scope.join(" ")}): ${message}`);
  }

  const payload = (await parseBody(response)) as {
    access_token?: string;
    expires_in?: number;
  } | null;
  if (!response.ok) {
    throw new Error(
      `OrderCloud middleware client_credentials failed (${scope.join(" ")}): ${asMessage(payload, `HTTP ${response.status}`)}`
    );
  }
  if (!payload?.access_token || !payload.expires_in) {
    throw new Error('OrderCloud token response did not include an access token');
  }

  return {
    accessToken: payload.access_token,
    expiresIn: payload.expires_in,
  };
};

export const orderCloudRequest = async <T>(
  path: string,
  options: RequestOptions,
  accessToken: string
): Promise<T> => {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const headers = new Headers(options.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const response = await fetch(`${commerceAuthConfig.baseApiUrl}${normalizedPath}`, {
    method: options.method || 'GET',
    headers,
    body: options.body,
    cache: 'no-store',
  });

  const body = await parseBody(response);
  if (!response.ok) {
    throw new Error(asMessage(body, `OrderCloud request failed with status ${response.status}`));
  }

  return body as T;
};
