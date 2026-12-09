/** The two-tone name: «یاد» in the accent, «رسان» in the text color (same split as the logo images). */
export function AppName({ parts, accentClass = "text-primary" }: { parts: readonly string[]; accentClass?: string }) {
  return (
    <span>
      <span className={accentClass}>{parts[0]}</span>
      {parts[1]}
    </span>
  );
}
