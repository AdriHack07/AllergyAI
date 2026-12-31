import { adminClient, authenticate, serve } from "../_shared/runtime";
import { createDeleteEndpoint } from "./endpoint";

serve(
  createDeleteEndpoint({
    admin: adminClient(),
    authenticate: authenticate(),
    log: (event) => {
      console.log(JSON.stringify(event));
    },
  }),
);
