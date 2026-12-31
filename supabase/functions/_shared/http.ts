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

/**
 * What a function for signed-in users serves: CORS, errors as codes and replies that are
 * never cached. Logs hold the function's name and a code only.
 */
export const guarded = (
  name: string,
  handler: (request: Request) => Promise<Response>,
  log: (event: Record<string, string>) => void,
) =>
  withCors(async (request) => {
    let response: Response;
    try {
      response = await handler(request);
    } catch {
      // The message could quote what was being processed, so only a code is logged.
      response = json(500, { error: "internal" });
    }
    if (response.status >= 500)
      log({ function: name, error: `http_${String(response.status)}` });
    response.headers.set("cache-control", "no-store");
    return response;
  });
