import { notFound } from "next/navigation";

// Deeper unknown paths (/es/a/b) also get the localized 404 inside the locale layout.
export const dynamicParams = true;

export default function UnknownPage() {
  notFound();
}
