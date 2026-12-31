/** Which weather source the deployed function uses. */

/** Hosts under which only a stack on a developer's or CI machine knows its own API. */
const LOCAL_HOSTS = ["kong", "127.0.0.1", "localhost"];

/**
 * The fixture provider needs both the switch and a local project address. The hosted
 * project's address is https://<ref>.supabase.co, so a stray secret changes nothing there.
 */
export function mockProviderAllowed(
  flag: string | null,
  supabaseUrl: string,
): boolean {
  if (flag !== "mock" || !URL.canParse(supabaseUrl)) return false;
  return LOCAL_HOSTS.includes(new URL(supabaseUrl).hostname);
}
