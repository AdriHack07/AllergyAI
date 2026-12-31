import { LLM_CONFIG } from "llm";
import {
  adminClient,
  authenticate,
  projectUrl,
  serve,
  setting,
} from "../_shared/runtime";
import { createReportEndpoint } from "./endpoint";
import { chooseLlm } from "./provider";
import { createSupabaseReportRepo } from "./repo";

const admin = adminClient();

serve(
  createReportEndpoint({
    authenticate: authenticate(),
    repoFor: ({ client, userId }) =>
      createSupabaseReportRepo(client, admin, userId),
    llm: chooseLlm({
      flag: setting("LLM_PROVIDER"),
      supabaseUrl: projectUrl(),
      // The clients read the key from the server's environment themselves.
      apiKey: setting(
        LLM_CONFIG.provider === "gemini"
          ? "GEMINI_API_KEY"
          : "ANTHROPIC_API_KEY",
      ),
    }),
    log: (event) => {
      console.log(JSON.stringify(event));
    },
  }),
);
