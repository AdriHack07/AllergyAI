import type { Notifier } from "./types";

/** Web has no planned notifications. iOS and Android: notifier.native.ts. */
export const createNotifier = (): Notifier | null => null;
