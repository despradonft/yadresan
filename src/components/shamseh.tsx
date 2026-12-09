/** Persian sun medallion (shamseh) drawn in hairlines: two 16-point star rings and a petal band. */
export function Shamseh({ className }: { className?: string }) {
  const star = (n: number, r1: number, r2: number) =>
    Array.from({ length: n * 2 }, (_, i) => {
      const a = (Math.PI * i) / n, r = i % 2 ? r2 : r1;
      return `${(200 + r * Math.sin(a)).toFixed(1)},${(200 - r * Math.cos(a)).toFixed(1)}`;
    }).join(" ");
  return (
    <svg viewBox="0 0 400 400" aria-hidden className={className} fill="none" stroke="currentColor" strokeWidth="0.8">
      {[196, 150, 70, 34].map((r) => <circle key={r} cx="200" cy="200" r={r} />)}
      <polygon points={star(16, 190, 156)} />
      <polygon points={star(16, 146, 112)} />
      <polygon points={star(8, 66, 40)} />
      {Array.from({ length: 24 }, (_, i) => <ellipse key={i} cx="200" cy="110" rx="9" ry="34" transform={`rotate(${i * 15} 200 200)`} />)}
    </svg>
  );
}
