"use client";
import Papa from "papaparse";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { importContactsAction } from "@/app/(app)/actions";
import { Field, NativeSelect } from "@/components/form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FilePick } from "@/components/file-pick";
import { num } from "@/lib/format";
import { useT } from "@/lib/i18n/client";
import { guessField, IMPORT_FIELDS, rowToContact, type ImportField } from "@/lib/import-parse";
import { parseVcards, type VcardEntry } from "@/lib/vcard";
import type { CalendarType } from "@/types/domain";

const SAMPLE = "نام,نام مستعار,تاریخ تولد,نسبت,موبایل,ایمیل\nسارا احمدی,سارا,1370/05/14,دوست صمیمی,09121234567,sara@example.com\nحمید توکلی,,1990-12-25,همکار,09127654321,hamid@example.com\n";

export function ImportClient({ defaultCalendar }: { defaultCalendar: CalendarType }) {
  const { t, locale } = useT();
  const router = useRouter();
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, ImportField | "">>({});
  const [busy, setBusy] = useState(false);
  // Phone exports come with known fields: no column mapping step.
  const [vcards, setVcards] = useState<VcardEntry[] | null>(null);

  const labels: Record<ImportField, string> = {
    full_name: t.contacts.fullName, nickname: t.contacts.nickname, birth_date: t.contacts.birthDate, relation: t.contacts.relation,
    phone: t.contacts.phone, email: t.contacts.email, telegram_username: t.contacts.telegramUsername, gift_ideas: t.contacts.giftIdeas, notes: t.contacts.notes,
  };

  function load(data: Record<string, unknown>[], cols: string[]) {
    setVcards(null);
    setRows(data.slice(0, 5000));
    setHeaders(cols);
    setMapping(Object.fromEntries(cols.map((c) => [c, guessField(c)])));
  }

  async function onFile(file: File) {
    if (file.name.toLowerCase().endsWith(".vcf")) {
      // Contacts with a birthday first, so the preview shows what will be imported.
      const list = parseVcards(await file.text(), defaultCalendar).sort((a, b) => Number(!!b.contact) - Number(!!a.contact)).slice(0, 5000);
      setHeaders([]);
      setRows([]);
      setVcards(list);
      if (!list.length) toast.error(t.common.error);
    } else if (file.name.toLowerCase().endsWith(".csv")) {
      Papa.parse<Record<string, unknown>>(file, {
        header: true, skipEmptyLines: true,
        complete: (r) => load(r.data, r.meta.fields ?? []),
        error: (e) => toast.error(e.message),
      });
    } else {
      const { readSheet } = await import("read-excel-file/browser");
      const sheet = (await readSheet(file)) as unknown[][];
      const cols = (sheet[0] ?? []).map((c) => String(c ?? ""));
      load(sheet.slice(1).map((r) => Object.fromEntries(cols.map((c, i) => [c, r[i]]))), cols);
    }
  }

  const parsed = useMemo(
    () => vcards
      ? vcards.map((v) => (v.contact ? { ok: true as const, contact: v.contact } : { ok: false as const, reason: t.importPage.noBirthday }))
      : rows.map((r) => rowToContact(r, mapping, defaultCalendar)),
    [vcards, rows, mapping, defaultCalendar, t],
  );
  const valid = parsed.flatMap((p) => (p.ok ? [p.contact] : []));
  const anniversaries = vcards ? vcards.filter((v) => v.contact).map((v) => v.anniversary) : [];
  const total = vcards?.length ?? rows.length;
  const nameAt = (i: number) => (vcards ? vcards[i].name : String(Object.values(rows[i])[0] ?? ""));

  async function run() {
    setBusy(true);
    const r = await importContactsAction(valid, anniversaries);
    setBusy(false);
    if (!r.ok) return toast.error(r.error ?? t.common.error);
    toast.success(`${num(r.inserted ?? 0, locale)} ${t.importPage.done}${r.duplicates ? ` · ${num(r.duplicates, locale)} ${t.importPage.duplicates}` : ""}`);
    router.push("/contacts");
  }

  return (
    <div className="grid gap-6">
      <Card>
        <CardContent className="grid gap-3">
          <Field label={t.importPage.pick} hint={t.importPage.dateHint}>
            <FilePick accept=".csv,.xlsx,.vcf,text/vcard" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
          </Field>
          <a className="text-sm text-primary underline-offset-4 hover:underline" download="contacts-sample.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent("﻿" + SAMPLE)}`}>
            {t.importPage.sample}
          </a>
          <p className="text-xs text-muted-foreground">📱 {t.importPage.vcfHint}</p>
        </CardContent>
      </Card>

      {(headers.length > 0 || vcards) && (
        <>
          {headers.length > 0 && <Card>
            <CardHeader><CardTitle>{t.importPage.mapping}</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {headers.map((h) => (
                <Field key={h} label={h}>
                  <NativeSelect value={mapping[h] ?? ""} onChange={(e) => setMapping({ ...mapping, [h]: e.target.value as ImportField | "" })}>
                    <option value="">{t.importPage.skip}</option>
                    {IMPORT_FIELDS.map((f) => <option key={f} value={f}>{labels[f]}</option>)}
                  </NativeSelect>
                </Field>
              ))}
            </CardContent>
          </Card>}

          <Card>
            <CardHeader>
              <CardTitle>
                {t.importPage.preview}: {num(total, locale)} {t.importPage.rows} ·{" "}
                <span className="text-emerald-600">{num(valid.length, locale)} {t.importPage.valid}</span> ·{" "}
                <span className="text-destructive">{num(total - valid.length, locale)} {t.importPage.invalid}</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody>
                  {parsed.slice(0, 10).map((p, i) => (
                    <tr key={i} className="border-b">
                      <td className="py-1.5">{p.ok ? "✅" : "❌"}</td>
                      <td>{p.ok ? p.contact.full_name : nameAt(i)}{vcards?.[i]?.anniversary && p.ok && " 💍"}</td>
                      <td className="text-muted-foreground" dir="ltr">
                        {p.ok ? `${p.contact.birth_year ?? "????"}/${p.contact.birth_month}/${p.contact.birth_day} (${t.calendars[p.contact.birth_calendar]})` : p.reason}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Button className="mt-4" disabled={busy || valid.length === 0} onClick={run}>
                {t.importPage.run} ({num(valid.length, locale)})
              </Button>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
