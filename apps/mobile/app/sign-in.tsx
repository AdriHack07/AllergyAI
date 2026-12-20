import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useAuth, type AuthError } from "../src/auth";
import { Button } from "../src/components/Button";
import { Screen } from "../src/components/Screen";
import {
  colors,
  MIN_TOUCH_TARGET,
  spacing,
  typography,
} from "../src/theme/tokens";

type Step = "email" | "code";

export default function SignIn() {
  const { t } = useTranslation();
  const router = useRouter();
  const { client } = useAuth();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AuthError | null>(null);

  const sendCode = async () => {
    setBusy(true);
    setError(null);
    const result = await client.sendCode(email);
    setBusy(false);
    if (result.ok) setStep("code");
    else setError(result.error);
  };

  const verify = async () => {
    setBusy(true);
    setError(null);
    const result = await client.verifyCode(email, code);
    setBusy(false);
    if (result.ok) router.replace("/log");
    else setError(result.error);
  };

  return (
    <Screen title={t("auth.title")}>
      <Text style={styles.body}>
        {step === "email" ? t("auth.intro") : t("auth.codeSent", { email })}
      </Text>
      {client.mode === "mock" && (
        <Text style={styles.muted}>{t("auth.demoHint")}</Text>
      )}
      {step === "email" ? (
        <View style={styles.group}>
          <Text style={styles.label} nativeID="email-label">
            {t("auth.email")}
          </Text>
          <TextInput
            accessibilityLabel={t("auth.email")}
            aria-labelledby="email-label"
            value={email}
            onChangeText={setEmail}
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            style={styles.input}
            testID="auth-email"
          />
          <Button
            label={busy ? t("common.loading") : t("auth.sendCode")}
            onPress={() => void sendCode()}
            testID="auth-send"
          />
        </View>
      ) : (
        <View style={styles.group}>
          <Text style={styles.label} nativeID="code-label">
            {t("auth.code")}
          </Text>
          <TextInput
            accessibilityLabel={t("auth.code")}
            aria-labelledby="code-label"
            value={code}
            onChangeText={setCode}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            style={styles.input}
            testID="auth-code"
          />
          <Button
            label={busy ? t("common.loading") : t("auth.verify")}
            onPress={() => void verify()}
            testID="auth-verify"
          />
          <Button
            label={t("auth.changeEmail")}
            variant="secondary"
            onPress={() => {
              setStep("email");
              setCode("");
              setError(null);
            }}
          />
        </View>
      )}
      {error && (
        <Text
          style={styles.error}
          role="alert"
        >{`⚠ ${t(`auth.error.${error}`)}`}</Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.text },
  muted: { ...typography.body, color: colors.textMuted },
  group: { gap: spacing.sm },
  label: { ...typography.label, fontSize: 16, color: colors.text },
  input: {
    ...typography.body,
    minHeight: MIN_TOUCH_TARGET,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    color: colors.text,
    backgroundColor: colors.background,
  },
  error: { ...typography.body, color: colors.danger, fontWeight: "600" },
});
