import type { Locale } from "@/types/domain";

const LABELS: Record<Locale, Record<string, string>> = {
  fa: { name: "نام", nickname: "نام مستعار", age: "سن", sender: "فرستنده" },
  en: { name: "name", nickname: "nickname", age: "age", sender: "sender" },
};

/**
 * Template body with {placeholders} as isolated chips. The direction comes from the template's locale:
 * dir="auto" picks LTR for a Persian text that starts with "{nickname}" and scrambles it.
 */
export function TemplateText({ body, locale, uiLocale }: { body: string; locale: Locale; uiLocale: Locale }) {
  return (
    <span dir={locale === "fa" ? "rtl" : "ltr"} className="block whitespace-pre-line leading-7">
      {body.split(/(\{\w+\})/).map((part, i) => {
        const key = /^\{(\w+)\}$/.exec(part)?.[1];
        return key ? (
          <bdi key={i} className="mx-0.5 rounded-md bg-primary/15 px-1.5 py-0.5 text-xs font-medium text-primary">
            {LABELS[uiLocale][key] ?? key}
          </bdi>
        ) : (
          part
        );
      })}
    </span>
  );
}
