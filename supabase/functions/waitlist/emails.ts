/** Texts of the sign-up emails. Source of truth: docs/marketing/emails/waitlist.md (a test compares them). */
export type Locale = "en" | "de";
export interface EmailText {
  subject: string;
  body: string;
}

export const EMAILS: Record<
  "confirm" | "welcome",
  Record<Locale, EmailText>
> = {
  confirm: {
    de: {
      subject: "Bitte bestätige deine Anmeldung",
      body: `Hallo!

Ein Klick fehlt noch, dann melden wir uns, sobald {{name}} startet:

{{confirm_link}}

Du warst das nicht? Dann ignorier diese Mail einfach.`,
    },
    en: {
      subject: "Please confirm your sign-up",
      body: `Hello!

One more click and we'll write to you when {{name}} launches:

{{confirm_link}}

Wasn't you? Just ignore this email.`,
    },
  },
  welcome: {
    de: {
      subject: "Du bist dabei",
      body: `Schön, dass du da bist!

Wir schreiben dir selten: wenn die Birkenzeit beginnt und wenn {{name}} fertig ist, zuerst fürs iPhone.

Bis dahin ein Tipp, der ohne App funktioniert: Schreib auch die Tage auf, an denen es dir gut geht. Ohne sie fehlt der Vergleich. Mehr dazu: {{article_link}}

Eine Frage hätten wir noch: Was nervt dich im Frühling am meisten? Antworte einfach auf diese Mail, aber bitte ohne medizinische Details.`,
    },
    en: {
      subject: "You're in",
      body: `Lovely to have you!

We'll write rarely: when birch season starts and when {{name}} is ready, iPhone first.

Until then, a tip that works without any app: write down the days you feel fine, too. Without them there's nothing to compare. More on that: {{article_link}}

One question: what annoys you most about spring? Just reply to this email, but please leave out medical details.`,
    },
  },
};

export const FOOTER: Record<Locale, string> = {
  de: "Du bekommst diese Mail, weil du dich für Neuigkeiten zu {{name}} angemeldet hast. Abmelden: {{unsubscribe_link}} · {{legal_notice}}",
  en: "You're getting this because you signed up for news about {{name}}. Unsubscribe: {{unsubscribe_link}} · {{legal_notice}}",
};

export function renderEmail(
  kind: keyof typeof EMAILS,
  locale: Locale,
  values: Record<string, string>,
): EmailText {
  const { subject, body } = EMAILS[kind][locale];
  const text = `${body}\n\n--\n${FOOTER[locale]}`.replace(
    /\{\{(\w+)\}\}/g,
    (_, key: string) => {
      const value = values[key];
      if (value === undefined) throw new Error(`missing email value: ${key}`);
      return value;
    },
  );
  return { subject, body: text };
}
