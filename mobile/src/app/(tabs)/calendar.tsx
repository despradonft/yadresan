import { CalendarDays, ChevronLeft, ChevronRight, type LucideIcon } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { addDays, gregorianToJalali, jalaliMonthLength, jalaliToGregorian, nextBirthday, occasionsAhead } from "@/core/index.ts";
import * as contacts from "@/services/contacts.service";
import { fa, jalaliText, useScreenData, weekday } from "~/lib/data";
import { t } from "~/lib/i18n";
import { loadPeople } from "~/lib/people";
import { PersonRow } from "~/person-row";
import { space, useColors } from "~/theme";
import { Button, Card, Group, Notice, Skeleton, SectionTitle, T } from "~/ui";

const WEEK = ["ش", "ی", "د", "س", "چ", "پ", "ج"]; // Saturday first, as in Iran

export default function Calendar() {
  const c = useColors();
  const { data, error } = useScreenData(() => loadPeople());
  const [shift, setShift] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);

  const month = useMemo(() => {
    if (!data) return null;
    const now = gregorianToJalali(data.from);
    const m0 = now.m - 1 + shift;
    const y = now.y + Math.floor(m0 / 12), m = ((m0 % 12) + 12) % 12 + 1;
    const len = jalaliMonthLength(y, m);
    const first = jalaliToGregorian({ y, m, d: 1 });
    const lead = (new Date(Date.UTC(first.y, first.m - 1, first.d)).getUTCDay() + 1) % 7; // columns before day 1
    const byDay = new Map<number, typeof data.people>();
    for (const p of data.people) {
      const nb = nextBirthday(contacts.toBirthDate(p.item), first);
      const j = gregorianToJalali(nb.date);
      if (j.y === y && j.m === m) byDay.set(j.d, [...(byDay.get(j.d) ?? []), { ...p, next: { ...p.next, age: nb.age } }]);
    }
    const occ = new Map<number, string[]>();
    for (const o of occasionsAhead(first, len).filter((x) => !x.occasion.personal)) {
      const d = gregorianToJalali(o.date).d;
      occ.set(d, [...(occ.get(d) ?? []), o.occasion.fa]);
    }
    return { y, m, len, first, lead, byDay, occ, today: shift === 0 ? now.d : null };
  }, [data, shift]);

  if (!data || !month) return error ? <View style={{ padding: 16 }}><Notice text={error} /></View> : <Skeleton rows={3} />;
  const cells = [...Array(month.lead).fill(0), ...Array.from({ length: month.len }, (_, i) => i + 1)];
  const day = picked ?? month.today;
  const list = day ? month.byDay.get(day) ?? [] : [...month.byDay.entries()].sort((a, b) => a[0] - b[0]).flatMap(([, v]) => v);
  const move = (n: number) => { setShift((s) => s + n); setPicked(null); };

  const birthdays = [...month.byDay.values()].reduce((n, v) => n + v.length, 0);

  return (
    <SafeAreaView edges={["top"]} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView contentContainerStyle={{ padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, paddingTop: space.sm }}>
          <Pressable onPress={() => move(-shift)} accessibilityRole="button" accessibilityLabel={t.calendarPage.today} style={{ flex: 1 }}>
            <T w="black" size={26}>{t.jalaliMonths[month.m - 1]} {fa(month.y)}</T>
            <T size={13} color={c.mutedText}>{birthdays ? `${fa(birthdays)} ${t.calendarPage.birthdays}` : t.calendarPage.monthEmpty}</T>
          </Pressable>
          {/* RTL: the first arrow sits on the right and goes back a month */}
          <NavButton icon={ChevronRight} label={t.calendarPage.prevMonth} onPress={() => move(-1)} />
          <NavButton icon={ChevronLeft} label={t.calendarPage.nextMonth} onPress={() => move(1)} />
        </View>
        {shift !== 0 && <Button compact variant="secondary" title={t.calendarPage.today} onPress={() => move(-shift)} style={{ alignSelf: "flex-start" }} />}

        <Card style={{ padding: space.sm, gap: 2 }}>
          <View style={{ flexDirection: "row", paddingVertical: space.xs }}>
            {WEEK.map((w, i) => <T key={w} w="bold" size={12} color={i === 6 ? c.danger : c.mutedText} style={{ flex: 1, textAlign: "center" }}>{w}</T>)}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
            {cells.map((d, i) => {
              const people = d ? month.byDay.get(d) : undefined;
              const holiday = d ? month.occ.has(d) : false;
              const on = d === day;
              const isToday = d === month.today;
              return (
                <View key={i} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 2 }}>
                  {d > 0 && (
                    <Pressable accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setPicked(d)}
                      accessibilityLabel={`${fa(d)} ${t.jalaliMonths[month.m - 1]}${people ? `، ${fa(people.length)} ${t.calendarPage.birthdays}` : ""}`}
                      style={({ pressed }) => ({
                        flex: 1, borderRadius: 12, alignItems: "center", justifyContent: "center", gap: 2,
                        backgroundColor: on ? c.primary : people ? c.accent : pressed ? c.muted : "transparent",
                        borderWidth: isToday && !on ? 1.5 : 0, borderColor: c.primary,
                      })}>
                      <T w={people || isToday ? "bold" : "regular"} size={15} style={{ lineHeight: 20 }}
                        color={on ? c.primaryText : people ? c.accentText : i % 7 === 6 ? c.danger : c.text}>{fa(d)}</T>
                      <View style={{ flexDirection: "row", gap: 3, height: 4 }}>
                        {people && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: on ? c.primaryText : c.primary }} />}
                        {holiday && <View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: on ? c.primaryText : c.celebrate }} />}
                      </View>
                    </Pressable>
                  )}
                </View>
              );
            })}
          </View>
          <View style={{ flexDirection: "row", gap: space.lg, justifyContent: "center", paddingVertical: space.sm }}>
            <Legend color={c.primary} label={t.calendarPage.birthdays} />
            <Legend color={c.celebrate} label={t.calendarPage.occasion} />
          </View>
        </Card>

        <View style={{ gap: space.sm }}>
          <SectionTitle>{day ? `${weekday(addDays(month.first, day - 1))}، ${jalaliText(addDays(month.first, day - 1))}` : t.calendarPage.monthList}</SectionTitle>
          {day && (month.occ.get(day) ?? []).map((o) => (
            <Card key={o} flat style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.md }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.celebrate }} />
              <T w="medium" style={{ flex: 1 }}>{o}</T>
            </Card>
          ))}
          {list.length > 0 && (
            <Group>{list.map((p, i) => <PersonRow key={p.item.id} first={i === 0} p={p} photo={p.item.avatar_path ? data.photos.get(p.item.avatar_path) : null} />)}</Group>
          )}
          {!list.length && !(day && month.occ.has(day)) && (
            <Card flat style={{ alignItems: "center", paddingVertical: space.xl }}>
              <CalendarDays color={c.mutedText} size={26} />
              <T size={14} color={c.mutedText} style={{ textAlign: "center" }}>{day ? t.calendarPage.dayEmpty : t.calendarPage.monthEmpty}</T>
            </Card>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function NavButton({ icon: Icon, label, onPress }: { icon: LucideIcon; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}
      style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: c.border, backgroundColor: pressed ? c.muted : c.card, alignItems: "center", justifyContent: "center" })}>
      <Icon color={c.text} size={20} />
    </Pressable>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <T size={12} color={c.mutedText}>{label}</T>
    </View>
  );
}
