import { site } from "@/config/site";
import type { CSSProperties } from "react";
import { cn } from "cn";

// Outlines from assets/images/logo-wordmark-dark.svg (viewBox 0 0 567 91).
const KIT_WEB =
  "M28 81L16.30 81L16.30 8L28 8L28 47.90L37.20 47.90L51.20 26L64.30 26L47.20 52.50L64.60 81L51.30 81L37.20 57.80L28 57.80 M119.70 81L71.80 81L71.80 70.40L91.10 70.40L91.10 36.50L74.30 36.50L74.30 26L102.30 26L102.30 70.40L119.70 70.40L119.70 81 M95.70 16.60Q92 16.60 89.90 14.75Q87.80 12.90 87.80 9.70Q87.80 6.40 89.90 4.50Q92 2.60 95.70 2.60Q99.40 2.60 101.50 4.50Q103.60 6.40 103.60 9.70Q103.60 12.90 101.50 14.75Q99.40 16.60 95.70 16.60 M171.70 81L156 81Q148.30 81 144 76.75Q139.70 72.50 139.70 65L139.70 36.50L124.60 36.50L124.60 26L139.70 26L139.70 10.50L151.30 10.50L151.30 26L172.70 26L172.70 36.50L151.30 36.50L151.30 65Q151.30 70.50 156.70 70.50L171.70 70.50 M367 81L354.80 81L346.40 26L356.20 26L361 61Q361.40 63.70 361.75 67Q362.10 70.30 362.30 72.40Q362.50 70.30 363 67Q363.50 63.70 363.90 61L369.30 26L378.70 26L384.10 61Q384.50 63.70 385 67Q385.50 70.30 385.70 72.50Q385.90 70.30 386.35 67Q386.80 63.70 387.20 61L392.20 26L401.60 26L392.90 81L380.70 81L375.60 46.10Q375.20 43.30 374.70 40Q374.20 36.70 374 34.70Q373.70 36.70 373.25 40Q372.80 43.30 372.40 46.10 M430 82Q423.20 82 418.10 79.35Q413 76.70 410.20 71.85Q407.40 67 407.40 60.60L407.40 46.40Q407.40 40 410.20 35.15Q413 30.30 418.10 27.65Q423.20 25 430 25Q436.90 25 441.95 27.65Q447 30.30 449.80 35.15Q452.60 40 452.60 46.40L452.60 56.30L418.60 56.30L418.60 60.60Q418.60 66.50 421.55 69.60Q424.50 72.70 430.10 72.70Q434.60 72.70 437.35 71.10Q440.10 69.50 440.80 66.60L452.30 66.60Q451 73.60 444.90 77.80Q438.80 82 430 82 M418.60 48.70L441.40 48.60L441.40 46.40Q441.40 40.50 438.55 37.35Q435.70 34.20 430 34.20Q424.50 34.20 421.55 37.40Q418.60 40.60 418.60 46.40 M490.30 82Q483.50 82 479.50 78.20Q476.40 75.20 475.70 70.50L475.50 70.50L475.50 81L464 81L464 8L475.70 8L475.70 23.60L475.40 36.50L475.70 36.50Q476.40 31.80 479.60 28.80Q483.60 25 490.30 25Q498.60 25 503.60 30.65Q508.60 36.30 508.60 45.90L508.60 61.10Q508.60 70.70 503.60 76.35Q498.60 82 490.30 82 M486.20 71.90Q491.30 71.90 494.15 68.95Q497 66 497 60.60L497 46.40Q497 41 494.15 38.05Q491.30 35.10 486.20 35.10Q481.40 35.10 478.55 38.10Q475.70 41.10 475.70 46.40L475.70 60.60Q475.70 65.90 478.55 68.90Q481.40 71.90 486.20 71.90";
const FOR =
  "M208.50 81L196.90 81L196.90 42.50L181.50 42.50L181.50 31.90L196.90 31.90L196.90 23.30Q196.90 16.30 201.50 12.15Q206.10 8 213.90 8L230 8L230 18.30L214.10 18.30Q211.50 18.30 210 19.65Q208.50 21 208.50 23.50L208.50 31.90L230 31.90L230 42.50L208.50 42.50 M262 81.90Q255.10 81.90 250.05 79.30Q245 76.70 242.20 71.85Q239.40 67 239.40 60.40L239.40 46.60Q239.40 40 242.20 35.15Q245 30.30 250.05 27.70Q255.10 25.10 262 25.10Q269 25.10 274 27.70Q279 30.30 281.80 35.15Q284.60 40 284.60 46.50L284.60 60.40Q284.60 67 281.80 71.85Q279 76.70 274 79.30Q269 81.90 262 81.90 M262 71.70Q267.20 71.70 270.10 68.80Q273 65.90 273 60.40L273 46.60Q273 41 270.10 38.15Q267.20 35.30 262 35.30Q256.90 35.30 253.95 38.15Q251 41 251 46.60L251 60.40Q251 65.90 253.95 68.80Q256.90 71.70 262 71.70 M309.50 81L297.80 81L297.80 26L308.90 26L308.90 36.50Q309.90 32.30 312.30 29.50Q316.20 25 323.90 25Q332.80 25 337.90 30.45Q343 35.90 343 45.60L343 49.40L330.90 49.40L330.90 46.40Q330.90 40.80 328.05 37.80Q325.20 34.80 320.20 34.80Q315.10 34.80 312.30 37.85Q309.50 40.90 309.50 46.40";
const ACCENT = { fill: "var(--kfw-accent)" };

/** Splits a path at the subpaths given by `groups`: one entry per letter (an "i" is body + dot). */
const letters = (d: string, groups: number[][]) => {
  const parts = d.split(" M").map((part, i) => (i ? `M${part}` : part));
  return groups.map((g) => g.map((i) => parts[i]).join(" "));
};
const [K, I, T, W, E, B] = letters(KIT_WEB, [[0], [1, 2], [3], [4], [5, 6], [7, 8]]);
const [F, O, R] = letters(FOR, [[0], [1, 2], [3]]);
/** The letters in the order they are typed, and where each one starts: the cursor waits there. */
const TYPED = [
  { d: K, accent: false, x: 16 },
  { d: I, accent: false, x: 72 },
  { d: T, accent: false, x: 124 },
  { d: F, accent: true, x: 181 },
  { d: O, accent: true, x: 239 },
  { d: R, accent: true, x: 298 },
  { d: W, accent: false, x: 346 },
  { d: E, accent: false, x: 407 },
  { d: B, accent: false, x: 464 },
];
const CURSOR_X = 522;
/** Pause with only the cursor on screen, and time per letter (ms). */
const TYPE_START = 500;
const TYPE_STEP = 110;

/**
 * The kitforweb wordmark. "kit" and "web" follow the text colour, "for" and the
 * cursor use --kfw-accent; the neon glow (dark theme only) lives in globals.css.
 *
 * `typing` writes it once when it mounts: first the cursor alone, then one letter at a time with
 * the cursor moving ahead of them, and then it blinks. It is CSS only (globals.css), so it also
 * runs before hydration; with prefers-reduced-motion the wordmark is shown complete.
 */
export function Logo({
  blink = false,
  typing = false,
  className,
}: {
  blink?: boolean;
  typing?: boolean;
  className?: string;
}) {
  const typed = TYPE_START + TYPED.length * TYPE_STEP;
  return (
    <svg
      viewBox="0 0 567 91"
      role="img"
      aria-label={site.name}
      className={cn("kfw-logo", typing && "kfw-logo-typing", className)}
      style={
        typing
          ? ({
              "--kfw-type-start": `${TYPE_START}ms`,
              "--kfw-type-total": `${TYPED.length * TYPE_STEP}ms`,
              "--kfw-type-end": `${typed}ms`,
            } as CSSProperties)
          : undefined
      }
    >
      {typing ? (
        TYPED.map(({ d, accent }, i) => (
          <path
            key={d}
            className="kfw-logo-letter"
            fill={accent ? undefined : "currentColor"}
            // Hidden until its turn: the animation lasts exactly that long.
            style={{ ...(accent ? ACCENT : {}), animationDuration: `${TYPE_START + (i + 1) * TYPE_STEP}ms` }}
            d={d}
          />
        ))
      ) : (
        <>
          <path fill="currentColor" d={KIT_WEB} />
          {/* var() is only valid in CSS, not in presentation attributes. */}
          <path style={ACCENT} d={FOR} />
        </>
      )}
      <rect
        x={CURSOR_X}
        y={26}
        width={37}
        height={55}
        rx={2}
        style={ACCENT}
        className={cn(blink && "kfw-logo-blink", typing && "kfw-logo-cursor")}
      />
    </svg>
  );
}
