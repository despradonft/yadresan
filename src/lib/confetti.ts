/** A short burst of confetti from the middle of the screen when a card is saved or shared. */
export function confetti(count = 48) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#ce2854", "#f2b33d", "#2f9e8f", "#5b6cf0", "#ff8fb1"];
  for (let i = 0; i < count; i++) {
    const el = Object.assign(document.createElement("i"), { ariaHidden: "true" });
    Object.assign(el.style, { position: "fixed", left: "50%", top: "45%", width: "8px", height: "12px", borderRadius: "2px", background: colors[i % colors.length], zIndex: "60", pointerEvents: "none" });
    document.body.appendChild(el);
    const a = Math.random() * Math.PI * 2, d = 140 + Math.random() * 260;
    el.animate(
      [{ transform: "translate(-50%,-50%) rotate(0)", opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d + 220}px) rotate(${Math.random() * 720}deg)`, opacity: 0 }],
      { duration: 1100 + Math.random() * 600, easing: "cubic-bezier(.2,.7,.4,1)" },
    ).onfinish = () => el.remove();
  }
}
