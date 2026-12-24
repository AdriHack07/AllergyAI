interface StoreInfo {
  title: string;
  subtitle: string;
  promoText: string;
  description: string;
  keywords: string[];
  privacyPolicyUrl: string;
  supportUrl: string;
}

export function buildStoreConfig(options?: {
  name?: string;
  privacy?: string | null;
  urls?: { support: string | null; marketing: string | null };
}): {
  configVersion: number;
  apple: { info: Record<"en-US" | "de-DE", StoreInfo> };
};
