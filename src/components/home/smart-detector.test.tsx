import { createEvent, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { handoff } from "@/lib/handoff";
import { navigation } from "@/tests/next-mocks";
import { renderWithIntl } from "@/tests/render";
import { SmartDetector } from "./smart-detector";

const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln";
const area = () => screen.getByRole("textbox", { name: "Pega lo que sea" });
const paste = (target: Element | Document, text: string) => {
  const event = createEvent.paste(target, { clipboardData: { getData: () => text } });
  fireEvent(target, event);
  return event;
};

describe("Smart detector", () => {
  it("offers the matching tools for what is typed", async () => {
    const { user } = renderWithIntl(<SmartDetector />);
    expect(screen.getByRole("status")).toHaveTextContent("Reconocemos lo que pegas");
    fireEvent.change(area(), { target: { value: "CREATE TABLE a (id INT PRIMARY KEY);" } });
    expect(screen.getByRole("status")).toHaveTextContent(/^Parece/);
    const buttons = screen.getAllByRole("button");
    expect(buttons).toHaveLength(2);
    expect(buttons[1]).toHaveTextContent(/^o /);
    await user.click(buttons[0]);
    expect(navigation.router.push).toHaveBeenCalledTimes(1);
    expect(handoff.peek("sql-er")).toBe("CREATE TABLE a (id INT PRIMARY KEY);");
    handoff.clear("sql-er");

    fireEvent.change(area(), { target: { value: "*/5 * * * *" } });
    expect(screen.getByRole("status")).toHaveTextContent("pero todavía no hay herramienta para ello");
    fireEvent.change(area(), { target: { value: "hello world" } });
    expect(screen.getByRole("status")).toHaveTextContent("No hemos reconocido el contenido.");
  });

  it("opens the tool straight away when a clear match is pasted", () => {
    renderWithIntl(<SmartDetector />);
    const event = paste(area(), JWT);
    expect(event.defaultPrevented).toBe(true);
    expect(navigation.router.push).toHaveBeenCalledWith("/es/decodificador-jwt");
    expect(handoff.peek("jwt-decoder")).toBe(JWT);
    handoff.clear("jwt-decoder");

    expect(paste(area(), "   ").defaultPrevented).toBe(false);
  });

  it("catches Ctrl+V anywhere on the page unless something editable has focus", () => {
    renderWithIntl(
      <>
        <SmartDetector />
        <input aria-label="other" />
      </>,
    );
    paste(document, "a,b\n1,2");
    expect(area()).toHaveValue("a,b\n1,2");
    expect(area()).toHaveFocus();
    expect(navigation.router.push).not.toHaveBeenCalled();

    screen.getByRole("textbox", { name: "other" }).focus();
    paste(document, "hello");
    expect(area()).toHaveValue("a,b\n1,2");
    (document.activeElement as HTMLElement).blur();
    paste(document, "  ");
    expect(area()).toHaveValue("a,b\n1,2");
  });
});
