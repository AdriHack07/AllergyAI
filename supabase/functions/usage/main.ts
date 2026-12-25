import { adminClient, serve, setting } from "../_shared/runtime";
import { createUsageHandler, createUsageStore } from "./service";

serve(
  createUsageHandler(
    createUsageStore(adminClient()),
    setting("USAGE_READOUT_TOKEN") ?? undefined,
  ),
);
