export const PROFILE_PAGES = [
  "language",
  "units",
  "home",
  "reminder",
  "allergies",
  "privacy",
  "data",
] as const;
export type ProfilePage = (typeof PROFILE_PAGES)[number];

export const isProfilePage = (page: unknown): page is ProfilePage =>
  PROFILE_PAGES.some((p) => p === page);
