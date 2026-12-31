/** What main.ts serves: CORS, the "no model" case and errors around the handler. */
import type { LlmClient } from "llm";
import type { Authenticate, Caller } from "../_shared/auth";
import { json, withCors } from "../_shared/http";
import { createHandler } from "./handler";
import type { ReportRepo } from "./service";

export interface EndpointDeps {
  readonly authenticate: Authenticate;
  readonly repoFor: (caller: Caller) => ReportRepo;
  readonly llm: LlmClient | null;
  /** Receives ids, codes and counts only. */
  readonly log: (event: Record<string, string | number>) => void;
}

export function createReportEndpoint({
  authenticate,
  repoFor,
  llm,
  log,
}: EndpointDeps): (request: Request) => Promise<Response> {
  const handler =
    llm &&
    createHandler(async (token) => {
      const caller = await authenticate(token);
      return caller ? { repo: repoFor(caller), llm, log } : null;
    });
  const fail = (status: number, error: string) => {
    log({ function: "generate-report", error });
    return json(status, { error });
  };
  return withCors(async (request) => {
    if (!handler) return fail(503, "model_unavailable");
    try {
      return await handler(request);
    } catch {
      // The message could quote what was being processed, so only a code is logged.
      return fail(500, "internal");
    }
  });
}
