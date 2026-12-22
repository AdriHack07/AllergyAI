/**
 * Gives iOS and Android the same synchronous `localStorage` the web build has, kept in a
 * SQLite file on the phone. Import this before anything that reads storage; it does
 * nothing on web. Without it the app would keep entries in memory only (see browserStore).
 */
import "expo-sqlite/localStorage/install";
