/** Request plumbing shared by the edge functions. */
export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

export const bearerToken = (request: Request): string | null =>
  /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ??
  null;

/** What supabase-js sends from a browser; the web build needs these to call a function. */
const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, OPTIONS",
  "access-control-allow-headers":
    "authorization, apikey, content-type, x-client-info, x-region",
};

/**
 * Answers the preflight and marks every reply as readable by any origin. Safe only for
 * functions that authenticate by bearer token, never by cookie.
 */
export const withCors =
  (handler: (request: Request) => Promise<Response>) =>
  async (request: Request): Promise<Response> => {
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    const response = await handler(request);
    for (const [name, value] of Object.entries(CORS_HEADERS))
      response.headers.set(name, value);
    return response;
  };
