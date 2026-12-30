import { createMockProvider, createOpenMeteoProvider } from "providers";
import { quotaFetch, createQuota } from "../_shared/quota";
import {
  adminClient,
  authenticate,
  projectUrl,
  serve,
  setting,
} from "../_shared/runtime";
import { MAX_AGE_MS, MAX_UPSTREAM_PER_DAY } from "../weather/service";
import { createContextSnapshotHandler } from "./handler";
import { mockProviderAllowed } from "./provider";
import { createPostgresCache, snapshotEpisode } from "./service";

const admin = adminClient();
const takeQuota = createQuota(admin);
const provider = mockProviderAllowed(setting("CONTEXT_PROVIDER"), projectUrl())
  ? createMockProvider()
  : createOpenMeteoProvider({
      apiKey: setting("OPEN_METEO_API_KEY"),
      cache: createPostgresCache(admin),
      fetch: quotaFetch(takeQuota, MAX_UPSTREAM_PER_DAY),
      // As the weather function: the paid plan has no archive.
      forecastMaxAgeMs: MAX_AGE_MS + 24 * 3_600_000,
      timeoutMs: 4000,
      maxTries: 2,
    });

serve(
  createContextSnapshotHandler({
    authenticate: authenticate(),
    takeQuota,
    snapshot: (id) => snapshotEpisode(admin, provider, id),
    log: (event) => {
      console.log(JSON.stringify(event));
    },
  }),
);
