/** The few Deno and Supabase pieces the deployed entry files (`main.ts`) need. */
import { createClient } from "@supabase/supabase-js";
import { createAuthenticate } from "./auth";

declare const Deno: {
  env: { get(name: string): string | undefined };
  serve(handler: (request: Request) => Promise<Response>): unknown;
};

/** An optional setting; empty counts as missing. */
export const setting = (name: string): string | null =>
  Deno.env.get(name) || null;

function required(name: string): string {
  const value = setting(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

export const projectUrl = (): string => required("SUPABASE_URL");
export const authenticate = () =>
  createAuthenticate(projectUrl(), required("SUPABASE_ANON_KEY"));

/** Full database access. Supabase gives every function these two values. */
export const serviceKey = (): string => required("SUPABASE_SERVICE_ROLE_KEY");
export const adminClient = () =>
  createClient(projectUrl(), serviceKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export const serve = (handler: (request: Request) => Promise<Response>) =>
  Deno.serve(handler);
