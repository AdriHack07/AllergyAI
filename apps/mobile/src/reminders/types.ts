export interface ReminderText {
  title: string;
  body: string;
}

/** The phone's own notifications. Nothing here goes through a server. */
export interface Notifier {
  /** Shows the system's question if it was never answered; resolves to the answer. */
  ask(): Promise<boolean>;
  allowed(): Promise<boolean>;
  /** Ids of the reminders the phone still holds. */
  scheduled(): Promise<string[]>;
  /** An id that is already planned is replaced. */
  schedule(id: string, at: Date, text: ReminderText): Promise<void>;
  cancel(id: string): Promise<void>;
  /** Runs `listener` when a reminder is tapped. Returns the way to stop. */
  onOpened(listener: () => void): () => void;
  /** Removes reminders already shown, once the app is open. */
  clearShown(): Promise<void>;
}
