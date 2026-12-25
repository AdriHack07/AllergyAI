import { adminClient, serve, serviceKey, setting } from "../_shared/runtime";
import { createPostgresCache } from "../context-snapshot/service";
import { createQuota, createWeatherHandler } from "./service";

const admin = adminClient();
serve(
  createWeatherHandler({
    takeQuota: createQuota(admin),
    cache: createPostgresCache(admin),
    apiKey: setting("OPEN_METEO_API_KEY"),
    hashSecret: serviceKey(),
    addressOf: (request) =>
      request.headers.get("x-forwarded-for")?.split(",")[0] ?? null,
  }),
);
