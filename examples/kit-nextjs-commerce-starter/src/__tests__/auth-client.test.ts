import { afterEach, describe, expect, it, vi } from 'vitest';
import { requestMiddlewareOrderCloudToken } from '../lib/commerce/auth/client';

const originalBaseApiUrl = process.env.NEXT_PUBLIC_ORDERCLOUD_BASE_API_URL;
const originalMiddlewareId = process.env.ORDERCLOUD_MIDDLEWARE_CLIENT_ID;
const originalMiddlewareSecret = process.env.ORDERCLOUD_MIDDLEWARE_CLIENT_SECRET;
const originalMiddlewareScope = process.env.ORDERCLOUD_MIDDLEWARE_SCOPE;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalBaseApiUrl === undefined) delete process.env.NEXT_PUBLIC_ORDERCLOUD_BASE_API_URL;
  else process.env.NEXT_PUBLIC_ORDERCLOUD_BASE_API_URL = originalBaseApiUrl;
  if (originalMiddlewareId === undefined) delete process.env.ORDERCLOUD_MIDDLEWARE_CLIENT_ID;
  else process.env.ORDERCLOUD_MIDDLEWARE_CLIENT_ID = originalMiddlewareId;
  if (originalMiddlewareSecret === undefined) delete process.env.ORDERCLOUD_MIDDLEWARE_CLIENT_SECRET;
  else process.env.ORDERCLOUD_MIDDLEWARE_CLIENT_SECRET = originalMiddlewareSecret;
  if (originalMiddlewareScope === undefined) delete process.env.ORDERCLOUD_MIDDLEWARE_SCOPE;
  else process.env.ORDERCLOUD_MIDDLEWARE_SCOPE = originalMiddlewareScope;
});

describe('requestMiddlewareOrderCloudToken', () => {
  it('requests a client-credentials token through OAuth', async () => {
    process.env.NEXT_PUBLIC_ORDERCLOUD_BASE_API_URL = 'https://sandboxapi.ordercloud.io/';
    process.env.ORDERCLOUD_MIDDLEWARE_CLIENT_ID = 'middleware-id';
    process.env.ORDERCLOUD_MIDDLEWARE_CLIENT_SECRET = 'middleware-secret';
    process.env.ORDERCLOUD_MIDDLEWARE_SCOPE = 'OrderAdmin';
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          access_token: 'mw-token',
          expires_in: 3600,
          token_type: 'bearer',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(requestMiddlewareOrderCloudToken()).resolves.toEqual({
      accessToken: 'mw-token',
      expiresIn: 3600,
    });
    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://sandboxapi.ordercloud.io/oauth/token');
    expect(init.method).toBe('POST');
    expect(init.body).toBeInstanceOf(URLSearchParams);
    expect((init.body as URLSearchParams).get('grant_type')).toBe('client_credentials');
    expect((init.body as URLSearchParams).get('client_id')).toBe('middleware-id');
    expect((init.body as URLSearchParams).get('client_secret')).toBe('middleware-secret');
    expect((init.body as URLSearchParams).get('scope')).toBe('OrderAdmin');
  });
});
