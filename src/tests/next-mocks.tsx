/**
 * Stand-ins for the parts of Next.js and CodeMirror that need a browser or the
 * Next router, registered for every component test in vitest.setup.ts.
 */
import { lazy, Suspense, type AnchorHTMLAttributes, type ComponentType, type ReactNode } from "react";
import { vi } from "vitest";
import type { CodeEditorProps } from "@/components/shared/code-editor";

/** The route the components see; tests change it with `navigation.pathname = …`. */
export const navigation = {
  pathname: "/es",
  router: { push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), back: vi.fn(), refresh: vi.fn() },
};

export const nextNavigation = {
  usePathname: () => navigation.pathname,
  useRouter: () => navigation.router,
  useSearchParams: () => new URLSearchParams(),
};

export function Link({
  href,
  children,
  prefetch: _prefetch,
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & {
  href: string;
  prefetch?: boolean;
  children?: ReactNode;
}) {
  return (
    <a href={href} {...props}>
      {children}
    </a>
  );
}

/** next/dynamic as React.lazy, showing the `loading` component while the module loads. */
export function dynamic<P extends object>(
  load: () => Promise<{ default: ComponentType<P> } | ComponentType<P>>,
  options: { loading?: ComponentType } = {},
) {
  const Lazy = lazy(async () => {
    const mod = await load();
    return "default" in mod ? mod : { default: mod };
  });
  const Loading = options.loading;
  return function Dynamic(props: P) {
    return (
      <Suspense fallback={Loading ? <Loading /> : null}>
        <Lazy {...props} />
      </Suspense>
    );
  };
}

/**
 * The CodeMirror editor as a textarea with the same props: jsdom cannot lay out
 * CodeMirror, and a textarea lets tests type and read values directly. The real
 * editor has its own test (code-editor-impl.test.tsx).
 */
export function CodeEditor({ value, onChange, readOnly, ariaLabel, placeholder, diagnostics }: CodeEditorProps) {
  return (
    <textarea
      aria-label={ariaLabel}
      value={value}
      readOnly={readOnly}
      placeholder={placeholder}
      data-diagnostics={diagnostics?.map((d) => `${d.from}-${d.to}:${d.message}`).join("|") ?? ""}
      onChange={(e) => onChange?.(e.target.value)}
    />
  );
}
