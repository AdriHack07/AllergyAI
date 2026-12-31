/** What main.ts serves. Reads run as the token's user, so RLS decides what is in it. */
import type { Authenticate } from "../_shared/auth";
import { guarded } from "../_shared/http";
import { createExportHandler } from "./service";

export interface ExportEndpointDeps {
  readonly authenticate: Authenticate;
  /** Receives codes only. */
  readonly log: (event: Record<string, string>) => void;
}

// No consent check: a copy of one's data is a legal right that outlives consent.
export const createExportEndpoint = ({
  authenticate,
  log,
}: ExportEndpointDeps) =>
  guarded(
    "export-data",
    createExportHandler(
      async (token) => (await authenticate(token))?.client ?? null,
    ),
    log,
  );
