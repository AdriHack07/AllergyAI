interface StoreInfo {
  title: string;
  subtitle: string;
  promoText: string;
  description: string;
  keywords: string[];
  privacyPolicyUrl: string;
  supportUrl: string;
  marketingUrl: string;
}

export function buildStoreConfig(options?: {
  name?: string;
  site?: string | null;
}): {
  configVersion: number;
  apple: { info: Record<"en-US" | "de-DE", StoreInfo> };
};
