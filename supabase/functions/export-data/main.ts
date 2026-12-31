import { authenticate, serve } from "../_shared/runtime";
import { createExportEndpoint } from "./endpoint";

serve(
  createExportEndpoint({
    authenticate: authenticate(),
    log: (event) => {
      console.log(JSON.stringify(event));
    },
  }),
);
