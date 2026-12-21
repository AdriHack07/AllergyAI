/** Request plumbing shared by the edge functions. */
export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

export const bearerToken = (request: Request): string | null =>
  /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1] ??
  null;
