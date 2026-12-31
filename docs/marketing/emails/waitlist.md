# Sign-up emails

Emails 1 and 2 are sent by `supabase/functions/waitlist` (AAI-041); a test keeps its texts equal to this file. Emails 3 and 4 have no sender yet. Each email ends with the footer. Send only to confirmed addresses, except email 1. Placeholders: `{{name}}`, `{{confirm_link}}`, `{{app_link}}`, `{{unsubscribe_link}}`, `{{legal_notice}}`, `{{article_link}}`.

**Footer DE:** Du bekommst diese Mail, weil du dich für Neuigkeiten zu {{name}} angemeldet hast. Abmelden: {{unsubscribe_link}} · {{legal_notice}}

**Footer EN:** You're getting this because you signed up for news about {{name}}. Unsubscribe: {{unsubscribe_link}} · {{legal_notice}}

## 1. Confirm (right after sign-up)

No promotion in this one: the person has not confirmed yet.

**DE · Betreff:** Bitte bestätige deine Anmeldung

Hallo!

Ein Klick fehlt noch, dann melden wir uns, sobald {{name}} startet:

{{confirm_link}}

Du warst das nicht? Dann ignorier diese Mail einfach.

**EN · Subject:** Please confirm your sign-up

Hello!

One more click and we'll write to you when {{name}} launches:

{{confirm_link}}

Wasn't you? Just ignore this email.

## 2. Welcome (right after confirming)

**DE · Betreff:** Du bist dabei

Schön, dass du da bist!

Wir schreiben dir selten: wenn die Birkenzeit beginnt und wenn {{name}} fertig ist, zuerst fürs iPhone.

Bis dahin ein Tipp, der ohne App funktioniert: Schreib auch die Tage auf, an denen es dir gut geht. Ohne sie fehlt der Vergleich. Mehr dazu: {{article_link}}

Eine Frage hätten wir noch: Was nervt dich im Frühling am meisten? Antworte einfach auf diese Mail, aber bitte ohne medizinische Details.

**EN · Subject:** You're in

Lovely to have you!

We'll write rarely: when birch season starts and when {{name}} is ready, iPhone first.

Until then, a tip that works without any app: write down the days you feel fine, too. Without them there's nothing to compare. More on that: {{article_link}}

One question: what annoys you most about spring? Just reply to this email, but please leave out medical details.

## 3. Birch season (when post 10 goes out)

**DE · Betreff:** Die Birke fliegt

Hallo!

Die Vorhersage zeigt Birkenpollen in Wien. Ein guter Tag, um ein Tagebuch anzufangen, egal ob auf Papier oder am Handy: was du spürst, wie stark, wann und wo.

Wenn dich das jedes Jahr trifft, ist ein Arzttermin eine gute Idee. Nimm deine Notizen mit.

{{name}} ist noch in Arbeit. Du hörst von uns, sobald es losgeht.

**EN · Subject:** Birch is flying

Hello!

The forecast shows birch pollen in Vienna. A good day to start a diary, on paper or on your phone: what you feel, how strong, when and where.

If this happens to you every year, a doctor's appointment is a good idea. Take your notes along.

{{name}} is still in the works. We'll write as soon as it's ready.

## 4. Launch

**DE · Betreff:** {{name}} ist da

Hallo!

Es ist so weit: {{app_link}}

Trag heute ein, wie es dir geht, auch wenn alles gut ist. Mit jedem Eintrag gibt es mehr zu vergleichen.

Gut zu wissen: Die Auswertung möglicher Auslöser ist kostenpflichtig. Hat sie noch zu wenige Einträge, sagt sie das.

{{name}} ersetzt keine ärztliche Abklärung.

Etwas funktioniert nicht oder nervt? Antworte auf diese Mail. Wir lesen alles.

**EN · Subject:** {{name}} is here

Hello!

It's ready: {{app_link}}

Log how you feel today, even if all is well. Every entry adds something to compare.

Good to know: the analysis of possible triggers is paid. If it doesn't have enough entries yet, it says so.

{{name}} does not replace medical advice.

Something broken or annoying? Reply to this email. We read everything.
