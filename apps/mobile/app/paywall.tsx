import { useRouter } from "expo-router";
import Head from "expo-router/head";
import { useCallback, useEffect, useState } from "react";
import { Linking, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { Button } from "../src/components/Button";
import { Icon } from "../src/components/Icon";
import { LargeTitle } from "../src/components/LargeTitle";
import { PrimaryButton } from "../src/components/PrimaryButton";
import { Text } from "../src/components/Text";
import {
  usePremium,
  type Plan,
  type PlanId,
  type PremiumError,
} from "../src/premium";
import {
  DEFAULT_PLAN,
  MIN_EPISODES,
  MIN_FINE_DAYS,
  TERMS_URL,
} from "../src/premium/config";
import { legalUrl } from "../src/legal";
import { ExampleCard } from "../src/premium/ExampleCard";
import { PlanOption } from "../src/premium/PlanOption";
import { useEnoughEntries } from "../src/premium/useEnoughEntries";
import { focusRing } from "../src/theme/focusRing";
import {
  MIN_TOUCH_TARGET,
  type PressState,
  type Theme,
} from "../src/theme/tokens";
import { useStyles } from "../src/theme/useStyles";
import { useTheme } from "../src/theme/useTheme";
import { track, useVariant } from "../src/usage";

type Message = PremiumError | "pending" | "nothingToRestore";
const BENEFITS = {
  subscription: ["unlimited", "live", "pollen"],
  report: ["one", "counts", "kept"],
} as const;

/** Test `paywall_layout`. Its own component, so only people who see the offer are counted. */
function Example() {
  return useVariant("paywall_layout") === "benefits" ? null : <ExampleCard />;
}

/**
 * The paywall (DECISIONS D40). Price, period, renewal, what you get, restore and the
 * terms are all on this one screen, as App Review requires.
 */
export default function Paywall() {
  const styles = useStyles(makeStyles);
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const privacyUrl = legalUrl("privacy", i18n.language);
  const router = useRouter();
  const { status, reportCredits, store, refresh } = usePremium();
  const enough = useEnoughEntries();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [chosen, setChosen] = useState<PlanId>(DEFAULT_PLAN);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  const load = useCallback(async () => {
    const r = await store.plans();
    setPlans(r.ok ? r.value : []);
    setMessage(r.ok ? null : r.error);
  }, [store]);
  useEffect(() => {
    void load();
  }, [load]);

  const close = () => {
    if (status === "locked") track("paywall_action", { action: "dismissed" });
    if (router.canGoBack()) router.back();
    else router.replace("/trends");
  };

  /** One store action at a time; `run` returns what to tell the person, if anything. */
  const act = async (run: () => Promise<Message | null>) => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const result = await run();
    await refresh();
    setMessage(result);
    setBusy(false);
  };

  const plan = plans?.find((p) => p.id === chosen) ?? plans?.[0];
  const benefits = plan?.id === "report" ? "report" : "subscription";
  const buy = (p: Plan) =>
    act(async () => {
      track("paywall_action", { action: "start_purchase" });
      const r = await store.buy(p.id);
      if (!r.ok) {
        track("paywall_action", { action: "failed" });
        return r.error;
      }
      if (r.value !== "pending") track("paywall_action", { action: r.value });
      if (r.value === "purchased" && p.id === "report")
        router.dismissTo("/report");
      return r.value === "pending" ? "pending" : null;
    });
  const restore = () =>
    act(async () => {
      const r = await store.restore();
      if (!r.ok) return r.error;
      if (!r.value) return "nothingToRestore";
      track("paywall_action", { action: "restored" });
      return null;
    });
  const manage = () =>
    act(async () => {
      const r = await store.manage();
      return r.ok ? null : r.error;
    });

  const link = (label: string, onPress: () => void, testID: string) => (
    <Pressable
      role={testID === "paywall-restore" ? "button" : "link"}
      aria-label={label}
      aria-disabled={busy}
      disabled={busy}
      onPress={onPress}
      testID={testID}
      style={({ focused }: PressState) => [
        styles.link,
        focused && focusRing(colors.focus),
      ]}
    >
      <Text variant="footnote" style={styles.linkText}>
        {label}
      </Text>
    </Pressable>
  );

  const active = status === "unlocked";
  const title = t(active ? "premium.activeTitle" : "premium.title");
  return (
    <SafeAreaView style={styles.safe}>
      <Head>
        <title>{title}</title>
      </Head>
      <Pressable
        role="button"
        aria-label={t("premium.close")}
        onPress={close}
        testID="paywall-close"
        style={({ focused }: PressState) => [
          styles.close,
          focused && focusRing(colors.focus),
        ]}
      >
        <View style={styles.closeDisc}>
          <Icon name="close" size={16} color={colors.onNeutralBadge} />
        </View>
      </Pressable>
      <ScrollView contentContainerStyle={styles.content}>
        <LargeTitle title={title} />
        {active ? (
          <>
            <Text>{t("premium.activeBody")}</Text>
            <Button
              label={t(
                store.mode === "demo" ? "premium.endDemo" : "premium.manage",
              )}
              variant="secondary"
              onPress={() => void manage()}
              disabled={busy}
              testID="paywall-manage"
            />
          </>
        ) : (
          <>
            {status === "locked" && <Example />}
            <View style={styles.benefits}>
              {BENEFITS[benefits].map((key) => (
                <View key={key} style={styles.benefit}>
                  <Icon name="check" size={20} color={colors.primary} />
                  <Text variant="callout" style={styles.benefitText}>
                    {t(`premium.benefit.${key}`)}
                  </Text>
                </View>
              ))}
            </View>
            {reportCredits > 0 && (
              <Button
                label={t("premium.openPaid")}
                variant="secondary"
                onPress={() => {
                  router.dismissTo("/report");
                }}
                testID="paywall-open-report"
              />
            )}
            {plans && plans.length > 0 && (
              <View
                role="radiogroup"
                aria-label={t("premium.plan.label")}
                style={styles.plans}
              >
                {plans.map((p) => (
                  <PlanOption
                    key={p.id}
                    plan={p}
                    selected={p.id === plan?.id}
                    disabled={busy || (p.id === "report" && !enough)}
                    note={
                      p.id === "report" && !enough
                        ? t("premium.plan.reportFrom", {
                            needEpisodes: MIN_EPISODES,
                            needFine: MIN_FINE_DAYS,
                          })
                        : undefined
                    }
                    onPress={() => {
                      setChosen(p.id);
                    }}
                  />
                ))}
              </View>
            )}
          </>
        )}
        {message !== null && (
          <Text role="alert" testID="paywall-message">
            {t(`premium.message.${message}`)}
          </Text>
        )}
        {!active && plans === null && (
          <Text style={styles.muted}>{t("common.loading")}</Text>
        )}
        {!active && plans?.length === 0 && store.mode !== "none" && (
          <Button
            label={t("common.retry")}
            variant="secondary"
            onPress={() => void load()}
            testID="paywall-retry"
          />
        )}
        {!active && plan && (
          <>
            <PrimaryButton
              label={t(`premium.buy.${plan.id}`, { price: plan.price })}
              onPress={() => void buy(plan)}
              disabled={busy}
              testID="paywall-buy"
            />
            <Text
              variant="footnote"
              style={styles.muted}
              testID="paywall-terms"
            >
              {plan.trialDays === null || plan.id === "report"
                ? t(`premium.terms.${plan.id}`, { price: plan.price })
                : t(`premium.terms.${plan.id}Trial`, {
                    price: plan.price,
                    count: plan.trialDays,
                  })}
            </Text>
          </>
        )}
        {!active && (
          <Text variant="footnote" style={styles.muted}>
            {t("premium.limits")}
          </Text>
        )}
        {store.mode === "demo" && (
          <Text variant="footnote" style={styles.muted}>
            {t("premium.demoNote")}
          </Text>
        )}
        <View style={styles.links}>
          {!active &&
            store.mode !== "none" &&
            link(t("premium.restore"), () => void restore(), "paywall-restore")}
          {link(
            t("premium.termsLink"),
            () => void Linking.openURL(TERMS_URL),
            "paywall-terms-link",
          )}
          {privacyUrl !== null &&
            link(
              t("premium.privacyLink"),
              () => void Linking.openURL(privacyUrl),
              "paywall-privacy-link",
            )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = ({ colors }: Theme) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.bg },
    close: {
      alignSelf: "flex-end",
      width: MIN_TOUCH_TARGET,
      height: MIN_TOUCH_TARGET,
      marginRight: 8,
      marginTop: 4,
      alignItems: "center",
      justifyContent: "center",
    },
    closeDisc: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.neutralBadge,
    },
    content: { paddingHorizontal: 16, paddingBottom: 16, gap: 12 },
    benefits: { gap: 8 },
    benefit: { flexDirection: "row", gap: 10 },
    benefitText: { flex: 1 },
    plans: { gap: 8 },
    muted: { color: colors.textSecondary },
    links: { flexDirection: "row", flexWrap: "wrap", columnGap: 16 },
    link: { minHeight: MIN_TOUCH_TARGET, justifyContent: "center" },
    linkText: { color: colors.primary },
  });
