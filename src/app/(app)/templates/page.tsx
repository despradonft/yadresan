import { CopyPlus, Plus, Search, Trash2 } from "lucide-react";
import { ActionButton, ActionForm, Field, NativeSelect, SubmitButton } from "@/components/form";
import { PageHeader } from "@/components/layout/app-nav";
import { TemplateText } from "@/components/template-text";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { getDict, pageTitle } from "@/lib/i18n/server";
import { requireUser } from "@/lib/supabase/server";
import { listTemplates } from "@/services/content.service";
import { normalizePersian, relationGroup } from "@/core/index.ts";
import { num } from "@/lib/format";
import { RELATIONS, TONES, type Locale, type MessageTemplate, type Relation } from "@/types/domain";
import { deleteTemplateAction, saveTemplateAction } from "../actions";

export const generateMetadata = pageTitle((t) => t.nav.templates);

type Filters = { tone?: string; rel?: string; lang?: string; q?: string };

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<Filters> }) {
  const sp = await searchParams;
  const { supabase } = await requireUser();
  const { t, locale } = await getDict();
  const all = await listTemplates(supabase);
  const tone = TONES.find((v) => v === sp.tone);
  const rel = RELATIONS.find((v) => v === sp.rel);
  // the UI language by default: a Persian user rarely wants the English texts in the way
  const lang: Locale | "all" = sp.lang === "all" || sp.lang === "en" || sp.lang === "fa" ? sp.lang : locale;
  const q = normalizePersian(sp.q?.trim() ?? "").toLowerCase();
  // a relation shows its own texts and its group's (mother: mother + family)
  const fits = (r: Relation | null) => !rel || r === rel || r === relationGroup(rel);
  const list = all
    .filter((x) => (!tone || x.tone === tone) && (lang === "all" || x.locale === lang) && fits(x.relation))
    .filter((x) => !q || normalizePersian(`${x.title ?? ""} ${x.body}`).toLowerCase().includes(q))
    // UI-language texts first, then own before system (sort is stable, so tone order is kept)
    .sort((a, b) => Number(b.locale === locale) - Number(a.locale === locale) || Number(!!b.user_id) - Number(!!a.user_id));
  const href = (f: Filters) => {
    const p = new URLSearchParams(Object.entries({ tone, rel, lang: lang === locale ? undefined : lang, q: sp.q, ...f }).filter((e): e is [string, string] => !!e[1]));
    return `/templates${p.size ? `?${p}` : ""}`;
  };

  const form = (x?: MessageTemplate) => (
    <ActionForm action={saveTemplateAction} resetOnSuccess={!x} className="grid gap-3">
      {x && <input type="hidden" name="id" value={x.id} />}
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label={t.templates.locale}>
          <NativeSelect name="locale" defaultValue={x?.locale ?? locale}>
            <option value="fa">فارسی</option><option value="en">English</option>
          </NativeSelect>
        </Field>
        <Field label={t.contacts.tone}>
          <NativeSelect name="tone" defaultValue={x?.tone ?? "friendly"}>
            {TONES.map((v) => <option key={v} value={v}>{t.tones[v]}</option>)}
          </NativeSelect>
        </Field>
        <Field label={t.contacts.relation}>
          <NativeSelect name="relation" defaultValue={x?.relation ?? ""}>
            <option value="">{t.templates.anyRelation}</option>
            {RELATIONS.map((v) => <option key={v} value={v}>{t.relations[v]}</option>)}
          </NativeSelect>
        </Field>
        <Field label={t.templates.titleField}><Input name="title" maxLength={80} defaultValue={x?.title ?? ""} /></Field>
      </div>
      <Field label={t.templates.body} hint={t.auto.placeholders}>
        <Textarea name="body" rows={3} required maxLength={2000} defaultValue={x?.body ?? ""} dir="auto" />
      </Field>
      <div className="flex justify-end"><SubmitButton>{x ? t.common.save : t.common.add}</SubmitButton></div>
    </ActionForm>
  );

  return (
    <>
      <PageHeader title={t.templates.title} />
      {/* Collapsed by default so the template list is what you see first, especially on phones. */}
      <details className="group mb-6 rounded-xl border bg-card">
        <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl px-4 py-3 font-semibold transition-colors hover:bg-muted/60 [&::-webkit-details-marker]:hidden">
          <Plus className="size-4 text-primary transition-transform group-open:rotate-45" />{t.templates.new}
        </summary>
        <div className="border-t p-4">{form()}</div>
      </details>

      {/* A plain GET form: filters live in the URL, so they work without JS and survive a reload. */}
      <form action="/templates" className="mb-3 flex flex-wrap items-center gap-2">
        {tone && <input type="hidden" name="tone" value={tone} />}
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input name="q" type="search" defaultValue={sp.q ?? ""} placeholder={t.templates.searchPh} aria-label={t.templates.search} className="ps-9" />
        </div>
        <NativeSelect name="rel" defaultValue={rel ?? ""} aria-label={t.contacts.relation} className="w-40">
          <option value="">{t.templates.anyRelation}</option>
          {RELATIONS.map((v) => <option key={v} value={v}>{t.relations[v]}</option>)}
        </NativeSelect>
        <NativeSelect name="lang" defaultValue={lang} aria-label={t.templates.locale} className="w-32">
          <option value="fa">فارسی</option><option value="en">English</option><option value="all">{t.templates.allLanguages}</option>
        </NativeSelect>
        <SubmitButton variant="outline">{t.templates.filter}</SubmitButton>
      </form>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <a href={href({ tone: undefined })}><Badge variant={!tone ? "default" : "outline"}>{t.common.all}</Badge></a>
        {TONES.map((v) => (
          <a key={v} href={href({ tone: v })}><Badge variant={tone === v ? "default" : "outline"}>{t.tones[v]}</Badge></a>
        ))}
        <span className="ms-auto text-sm text-muted-foreground">{t.templates.count.replace("{n}", num(list.length, locale))}</span>
      </div>
      {list.length === 0 && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">{t.templates.noResults}</p>}

      <div className="grid gap-3 lg:grid-cols-2">
        {list.map((x) => (
          <Card key={x.id}>
            <CardContent className="grid gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary">{x.locale === "fa" ? "فا" : "EN"}</Badge>
                <Badge variant="secondary">{t.tones[x.tone]}</Badge>
                {x.relation && <Badge variant="outline">{t.relations[x.relation]}</Badge>}
                <Badge variant="outline">{x.user_id ? t.common.mine : t.common.system}</Badge>
                {x.title && <span className="text-sm font-medium">{x.title}</span>}
              </div>
              {x.user_id ? (
                <details>
                  <summary className="cursor-pointer text-sm"><TemplateText body={x.body} locale={x.locale} uiLocale={locale} /></summary>
                  <div className="mt-3 border-t pt-3">{form(x)}</div>
                  <div className="mt-2 flex justify-end">
                    <ActionButton action={deleteTemplateAction.bind(null, x.id)} variant="ghost" confirmText={t.common.confirmDelete}>
                      <Trash2 /> {t.common.delete}
                    </ActionButton>
                  </div>
                </details>
              ) : (
                <>
                  <p className="text-sm"><TemplateText body={x.body} locale={x.locale} uiLocale={locale} /></p>
                  {/* a system text is read-only: copy it into "mine" to reword it */}
                  <ActionForm action={saveTemplateAction} className="flex justify-end">
                    <input type="hidden" name="locale" value={x.locale} />
                    <input type="hidden" name="tone" value={x.tone} />
                    <input type="hidden" name="relation" value={x.relation ?? ""} />
                    <input type="hidden" name="title" value={x.title ?? ""} />
                    <input type="hidden" name="body" value={x.body} />
                    <SubmitButton variant="ghost" className="h-8 text-xs"><CopyPlus /> {t.templates.saveCopy}</SubmitButton>
                  </ActionForm>
                </>
              )}
            </CardContent>
          </Card>
        ))}
      </div>
    </>
  );
}
