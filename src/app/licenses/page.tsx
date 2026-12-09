import Link from "next/link";

export const metadata = { title: "مجوزها" };

// Third-party credits the licenses require; linked once from Settings.
export default function LicensesPage() {
  return (
    <main className="mx-auto grid max-w-xl gap-4 p-6">
      <h1 className="text-2xl font-black">مجوزها</h1>
      <ul className="grid gap-2 text-sm text-muted-foreground" dir="ltr">
        <li>
          Avatars: <a className="underline" href="https://www.figma.com/community/file/829741575478342595">Micah</a> by Micah Lanier,{" "}
          <a className="underline" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a> · via DiceBear
        </li>
        <li>
          Card illustrations include <a className="underline" href="https://github.com/microsoft/fluentui-emoji">Fluent Emoji</a> © Microsoft Corporation,{" "}
          <a className="underline" href="https://github.com/microsoft/fluentui-emoji/blob/main/LICENSE">MIT License</a>
        </li>
        <li>
          Card font <a className="underline" href="https://github.com/BornaIz/Lalezar">Lalezar</a> © 2015 The Lalezar Project Authors,{" "}
          <a className="underline" href="/fonts/Lalezar-OFL.txt">SIL Open Font License 1.1</a>
        </li>
      </ul>
      <Link href="/settings" className="text-sm text-primary">← بازگشت</Link>
    </main>
  );
}
