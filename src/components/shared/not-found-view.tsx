import type { ReactNode } from "react";
import Link from "next/link";
import { House } from "lucide-react";

interface NotFoundViewProps {
  title: string;
  text: string;
  back: string;
  homeHref: string;
  /** Extra content under the button (the global 404 links the other languages). */
  children?: ReactNode;
}

/**
 * The 404 page: a huge "404" with the logo's cursor, the translated title as h1, a short
 * hint and the primary button back to the home page of the current language.
 * Shared by the localized not-found (inside the IDE shell) and the global one.
 */
export function NotFoundView({ title, text, back, homeHref, children }: NotFoundViewProps) {
  return (
    <div className="grid min-h-full place-items-center px-6 py-16 text-center">
      <div className="max-w-xl">
        <p
          aria-hidden
          className="kfw-404 inline-flex items-end font-heading leading-none font-bold tracking-tighter text-accent-text"
          style={{ fontSize: "clamp(5rem, 14vw, 9rem)" }}
        >
          404
          {/* The logo's terminal cursor, static. */}
          <span className="mb-[0.08em] ml-[0.06em] inline-block h-[0.62em] w-[0.4em] rounded-[2px] bg-(--kfw-accent)" />
        </p>
        <h1 className="mt-6 font-heading text-2xl font-bold tracking-tight text-balance md:text-4xl">{title}</h1>
        <p className="mt-4 text-base leading-7 text-pretty text-muted-foreground">{text}</p>
        <Link
          href={homeHref}
          className="mt-8 inline-flex h-10 items-center gap-2 rounded-md bg-primary px-5 text-sm font-medium text-primary-foreground shadow-glow transition-shadow hover:shadow-glow-strong"
        >
          <House className="size-4" aria-hidden />
          {back}
        </Link>
        {children}
      </div>
    </div>
  );
}
