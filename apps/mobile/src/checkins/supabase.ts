/**
 * Check-ins with an account (AAI-044). Like episodes they are written to this device first
 * and sent later; the id is made here, so sending again never makes a second row. Nothing
 * is sent or looked up without health-data consent; deletions are always sent. Takes the
 * client as a parameter so it stays free of React Native imports (functions, tests).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { CheckIn, err, ok, type ContextSnapshot, type Result } from "core";
import type { WeatherProvider } from "providers";
import { z } from "zod";
import { ContextLookup, isWaiting } from "../backend/contextLookup";
import type { KeyValueStore } from "../backend/mock";
import { allRows } from "../backend/pages";
import { mapPostgrestError } from "../backend/supabase";
import { createSupabaseConsentStore } from "../consent/supabase";
import type { CheckInError, CheckInStore } from "./store";

export const CHECKIN_QUEUE_KEY = "allergyai.checkins.outbox.v1";

const COLUMNS =
  "id, checked_at, timezone, exposures, exposures_noted, location_lat, location_lon, location_source, context";

const rowToCheckIn = (r: Record<string, unknown>) => ({
  id: r.id,
  checked_at: new Date(String(r.checked_at)).toISOString(),
  timezone: r.timezone,
  exposures: r.exposures,
  ...(r.exposures_noted === null ? {} : { exposures_noted: r.exposures_noted }),
  location:
    r.location_lat === null
      ? null
      : {
          lat: Number(r.location_lat),
          lon: Number(r.location_lon),
          source: r.location_source,
        },
  context: r.context,
});

const toRow = (c: CheckIn) => ({
  id: c.id,
  checked_at: c.checked_at,
  timezone: c.timezone,
  exposures: c.exposures,
  exposures_noted: c.exposures_noted ?? null,
  location_lat: c.location?.lat ?? null,
  location_lon: c.location?.lon ?? null,
  location_source: c.location?.source ?? null,
  context: c.context,
});

/** Every check-in the server holds for the signed-in user (RLS limits the rows). */
export async function loadServerCheckIns(
  client: SupabaseClient,
): Promise<Result<CheckIn[], "storage_unavailable">> {
  const rows = await allRows((from, to) =>
    client
      .from("check_ins")
      .select(COLUMNS, { count: "exact" })
      .order("created_at")
      .order("id")
      .range(from, to)
      .overrideTypes<Record<string, unknown>[], { merge: false }>(),
  );
  if (rows.error) return err("storage_unavailable");
  const parsed = z.array(CheckIn).safeParse(rows.data.map(rowToCheckIn));
  return parsed.success ? ok(parsed.data) : err("storage_unavailable");
}

const Item = z.object({
  /** Signed-in user who made it; only that user's session sends or shows it. */
  owner: z.string().min(1),
  checkin: CheckIn,
  /** Removed before the server confirmed it: still to be deleted there. */
  deleted: z.boolean().optional(),
  /** The server rejected it; it stays on this device only. */
  failed: z.boolean().optional(),
});
type Item = z.infer<typeof Item>;
const Queue = z.array(Item);

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
/** The table's ids are UUIDs; phones have no `crypto.randomUUID`. */
function newId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return (
    c?.randomUUID?.() ??
    "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () =>
      Math.floor(Math.random() * 16).toString(16),
    )
  );
}

export function createSyncedCheckInStore({
  client,
  device,
  local,
  localKey,
  provider = null,
}: {
  client: SupabaseClient;
  device: KeyValueStore;
  /** Check-ins an on-device build left behind, under `localKey`; sent once. */
  local: CheckInStore;
  localKey: string;
  provider?: WeatherProvider | null;
}): CheckInStore {
  const owner = async () =>
    (await client.auth.getSession()).data.session?.user.id ?? null;
  const consented = async () => {
    const list = await createSupabaseConsentStore(client).list();
    return (
      list.ok &&
      list.value.some(
        (c) => c.consent_type === "health_data" && c.withdrawn_at === null,
      )
    );
  };

  const readAll = (): Result<Item[], CheckInError> => {
    try {
      const raw = device.getItem(CHECKIN_QUEUE_KEY);
      if (raw === null) return ok([]);
      const parsed = Queue.safeParse(JSON.parse(raw));
      return parsed.success ? ok(parsed.data) : err("storage_corrupt");
    } catch {
      return err("storage_corrupt");
    }
  };
  const mine = (me: string): Item[] => {
    const all = readAll();
    return all.ok ? all.value.filter((i) => i.owner === me) : [];
  };
  const find = (me: string, id: string) =>
    mine(me).find((i) => i.checkin.id === id);
  /** Adds or replaces items, or drops the one with `dropId`. */
  const write = (put: Item[], dropId?: string): boolean => {
    const all = readAll();
    if (!all.ok) return false;
    const gone = new Set([dropId, ...put.map((i) => i.checkin.id)]);
    try {
      device.setItem(
        CHECKIN_QUEUE_KEY,
        JSON.stringify([
          ...all.value.filter((i) => !gone.has(i.checkin.id)),
          ...put,
        ]),
      );
      return true;
    } catch {
      return false;
    }
  };

  const listeners = new Set<() => void>();
  const notify = () => {
    for (const listener of listeners) listener();
  };

  const lookUp = async (c: CheckIn): Promise<ContextSnapshot | null> => {
    let found: ContextSnapshot | null = null;
    if (!provider) return found;
    const lookup = new ContextLookup(provider, (_id, _spot, context) => {
      found = context;
      return false;
    });
    await lookup.start(c.id, { at: c.checked_at, location: c.location });
    return found;
  };

  /** Moves what an on-device build stored into the queue of the first consenting user. */
  const adopt = async (me: string) => {
    const old = await local.list();
    if (!old.ok || old.value.length === 0) return;
    const checkIns = old.value.map((c) =>
      UUID.test(c.id) ? c : { ...c, id: newId() },
    );
    try {
      // The new ids are kept first, so a crash halfway never sends one twice.
      device.setItem(localKey, JSON.stringify(checkIns));
      // One already queued may have been edited since; it is left as it is.
      const queued = checkIns
        .filter((c) => !find(me, c.id))
        .map((checkin) => ({ owner: me, checkin }));
      if (!write(queued)) return;
      device.setItem(localKey, "[]");
    } catch {
      return;
    }
    notify();
  };

  let catchUp = false;
  const send = async () => {
    const me = await owner();
    if (me === null) return;
    // Deletions first: they need no consent, and nothing should outlive them.
    for (const item of mine(me).filter((i) => i.deleted)) {
      const { error } = await client
        .from("check_ins")
        .delete()
        .eq("id", item.checkin.id);
      if (error) return;
      write([], item.checkin.id);
    }
    const next = () => mine(me).find((i) => !i.deleted && !i.failed);
    const old = await local.list();
    const waiting = next() !== undefined || (old.ok && old.value.length > 0);
    if (!(waiting || catchUp) || !(await consented())) return;
    await adopt(me);
    for (let item = next(); item; item = next()) {
      const id = item.checkin.id;
      if (item.checkin.context === null && item.checkin.location) {
        const context = await lookUp(item.checkin);
        // Changed or removed while the weather was on its way.
        item = find(me, id);
        if (!item || item.deleted) continue;
        if (context) {
          item = { ...item, checkin: { ...item.checkin, context } };
          if (!write([item])) return;
          notify();
        }
      }
      const { error } = await client
        .from("check_ins")
        .upsert(toRow(item.checkin), { onConflict: "id" });
      const now = find(me, id);
      if (error) {
        const why = mapPostgrestError(error);
        if (why === "offline" || why === "storage_unavailable") return;
        if (now && !write([{ ...now, failed: true }])) return;
      } else if (JSON.stringify(now) === JSON.stringify(item)) {
        // Changed or removed meanwhile: it stays queued for the next round.
        if (!write([], id)) return;
      }
    }
    if (!catchUp) return;
    catchUp = false;
    const stored = await loadServerCheckIns(client);
    if (!stored.ok) return;
    const missing = stored.value
      .filter(isWaiting)
      .sort((a, b) => b.checked_at.localeCompare(a.checked_at))
      .slice(0, 20);
    for (const c of missing) {
      const context = await lookUp(c);
      // The same failure again is nothing to write.
      if (!context || JSON.stringify(context) === JSON.stringify(c.context))
        continue;
      const { error } = await client
        .from("check_ins")
        .update({ context })
        .eq("id", c.id);
      if (!error) notify();
    }
  };
  let running: Promise<void> | null = null;
  let again = false;
  /** One run at a time; a call during a run makes it go round once more. */
  const sync = (): Promise<void> => {
    again = true;
    running ??= (async () => {
      while (again) {
        again = false;
        await send();
      }
    })()
      // Whatever went wrong, the queue is still there for the next try.
      .catch(() => undefined)
      .finally(() => {
        running = null;
      });
    return running;
  };

  return {
    async list() {
      const me = await owner();
      if (me === null) return err("storage_unavailable");
      // The device first: what is sent meanwhile then shows once, from either side.
      const queued = readAll();
      if (!queued.ok) return queued;
      const old = await local.list();
      if (!old.ok) return old;
      const server = await loadServerCheckIns(client);
      const byId = new Map(
        [...(server.ok ? server.value : []), ...old.value].map((c) => [
          c.id,
          c,
        ]),
      );
      for (const i of queued.value.filter((q) => q.owner === me)) {
        if (i.deleted) byId.delete(i.checkin.id);
        else byId.set(i.checkin.id, i.checkin);
      }
      if (!server.ok && byId.size === 0) return server;
      return ok(
        [...byId.values()].sort((a, b) =>
          b.checked_at.localeCompare(a.checked_at),
        ),
      );
    },
    async create(input, given) {
      const me = await owner();
      if (me === null) return err("storage_unavailable");
      const parsed = CheckIn.safeParse({
        ...input,
        id: newId(),
        context: given ?? null,
      });
      if (!parsed.success) return err("invalid_input");
      if (!write([{ owner: me, checkin: parsed.data }]))
        return err("storage_unavailable");
      void sync();
      return ok(parsed.data);
    },
    async setAround(id, { exposures, exposures_noted }) {
      const me = await owner();
      if (me === null) return err("storage_unavailable");
      const around = CheckIn.pick({
        exposures: true,
        exposures_noted: true,
      }).safeParse({ exposures, exposures_noted });
      if (!around.success) return err("invalid_input");
      const item = find(me, id);
      if (item) {
        if (item.deleted) return err("invalid_input");
        const checkin = { ...item.checkin, ...around.data };
        if (!write([{ owner: me, checkin }])) return err("storage_unavailable");
        void sync();
        return ok(checkin);
      }
      const old = await local.list();
      if (old.ok && old.value.some((c) => c.id === id))
        return local.setAround(id, around.data);
      const { data, error } = await client
        .from("check_ins")
        .update({
          exposures: around.data.exposures,
          exposures_noted: around.data.exposures_noted ?? null,
        })
        .eq("id", id)
        .select(COLUMNS)
        .overrideTypes<Record<string, unknown>[], { merge: false }>();
      if (error) return err("storage_unavailable");
      const parsed = CheckIn.safeParse(data[0] && rowToCheckIn(data[0]));
      return parsed.success ? ok(parsed.data) : err("invalid_input");
    },
    async remove(id) {
      const me = await owner();
      if (me === null) return err("storage_unavailable");
      const item = find(me, id);
      if (item) {
        // It may already be on the server (lost reply, or being sent right now).
        if (!write([{ ...item, deleted: true }]))
          return err("storage_unavailable");
        void sync();
        return ok(null);
      }
      const old = await local.list();
      if (old.ok && old.value.some((c) => c.id === id)) return local.remove(id);
      const { error } = await client.from("check_ins").delete().eq("id", id);
      return error ? err("storage_unavailable") : ok(null);
    },
    async flush() {
      await sync();
      const me = await owner();
      return {
        remaining: me === null ? 0 : mine(me).filter((i) => !i.failed).length,
      };
    },
    retryContext() {
      catchUp = provider !== null;
      return sync();
    },
    onContextChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    contextSettled: () => running ?? Promise.resolve(),
  };
}
