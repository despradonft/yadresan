// Re-mounts on every navigation, so each screen eases in like an app screen (skipped with reduced motion).
export default function AppTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 ease-out motion-reduce:animate-none">{children}</div>;
}
