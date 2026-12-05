import type { ReactElement } from "react";
import { fireEvent, render, screen, type RenderOptions } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { NextIntlClientProvider } from "next-intl";
import { TooltipProvider } from "@/components/ui/tooltip";
import en from "@/i18n/messages/en.json";
import es from "@/i18n/messages/es.json";
import fr from "@/i18n/messages/fr.json";
import pt from "@/i18n/messages/pt.json";
import { withToolMessages } from "@/i18n/messages";
import type { Locale } from "@/i18n/routing";

const base = { en, es, fr, pt } as const;

/** All the messages of a locale, as the server would send them (shell + every tool). */
export const messagesFor = (locale: Locale) => withToolMessages(base[locale], locale);

export type User = ReturnType<typeof userEvent.setup>;

/** Renders a component inside next-intl, in Spanish unless said otherwise, with a user-event session. */
export function renderWithIntl(
  ui: ReactElement,
  { locale = "es", ...options }: RenderOptions & { locale?: Locale } = {},
) {
  const user = userEvent.setup();
  const messages = messagesFor(locale);
  const wrap = (node: ReactElement) => (
    <NextIntlClientProvider locale={locale} messages={messages} timeZone="UTC">
      <TooltipProvider>{node}</TooltipProvider>
    </NextIntlClientProvider>
  );
  const result = render(wrap(ui), options);
  return { user, ...result, rerender: (node: ReactElement) => result.rerender(wrap(node)) };
}

/** Replaces the text of an editor (the textarea stand-in of CodeMirror) found by its label. */
export function setEditor(label: string | RegExp, text: string) {
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value: text } });
}

/** Current text of an editor found by its label. */
export const editorValue = (label: string | RegExp) =>
  (screen.getByRole("textbox", { name: label }) as HTMLTextAreaElement).value;

/** Picks an option of a toolbar select (Radix) by the select's label and the option's text. */
export async function choose(user: User, label: string | RegExp, option: string | RegExp) {
  await user.click(screen.getByRole("combobox", { name: label }));
  // Radix selects on a pointer sequence jsdom does not reproduce; the keyboard path is the same action.
  (await screen.findByRole("option", { name: option })).focus();
  await user.keyboard("{Enter}");
}

/** Selects a file in the hidden file input (the nth one in the page). */
export function pickFile(file: File, index = 0) {
  const input = document.querySelectorAll<HTMLInputElement>('input[type="file"]')[index];
  fireEvent.change(input, { target: { files: [file] } });
}

/** Drops a file on an element, as dragging it from the desktop would. */
export function dropFile(target: Element, file: File) {
  fireEvent.dragOver(target, { dataTransfer: { types: ["Files"], files: [file] } });
  fireEvent.drop(target, { dataTransfer: { types: ["Files"], files: [file] } });
}

/** Stubs navigator.clipboard and returns its writeText spy. */
export function stubClipboard(fail = false) {
  const writeText = fail
    ? vi.fn(() => Promise.reject(new Error("denied")))
    : vi.fn<(text: string) => Promise<void>>(() => Promise.resolve());
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  return writeText;
}
