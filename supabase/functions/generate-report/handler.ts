/** HTTP layer for generate-report: auth, body validation and status codes. */
import { z } from "zod";
import { generateReport, type GenerateDeps, type ReportError } from "./service";

const Body = z.object({ locale: z.enum(["en", "de"]) });

const STATUS: Record<ReportError, number> = {
  consent_required: 403,
  no_episodes: 409,
  rate_limited: 429,
  budget_exhausted: 503,
  model_unavailable: 502,
  storage_unavailable: 500,
};

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

/** `authenticate` returns the deps scoped to the token's user, or null if the token is bad. */
export function createHandler(
  authenticate: (token: string) => Promise<GenerateDeps | null>,
): (request: Request) => Promise<Response> {
  return async (request) => {
    if (request.method !== "POST")
      return json(405, { error: "method_not_allowed" });
    const token = /^Bearer (\S+)$/.exec(
      request.headers.get("authorization") ?? "",
    )?.[1];
    const deps = token ? await authenticate(token) : null;
    if (!deps) return json(401, { error: "unauthorized" });
    let raw: unknown;
    try {
      raw = await request.json();
    } catch {
      return json(400, { error: "bad_request" });
    }
    const body = Body.safeParse(raw);
    if (!body.success) return json(400, { error: "bad_request" });
    const result = await generateReport(deps, body.data.locale);
    return result.ok
      ? json(200, result.value)
      : json(STATUS[result.error], { error: result.error });
  };
}
