import { describe, expect, it } from "vitest";
import { getTool } from "@/config/tools";
import { searchWords } from "./words";

const translator = (messages: Record<string, string>) =>
  Object.assign((key: string) => messages[key]!, { has: (key: string) => key in messages });

describe("searchWords", () => {
  const tool = getTool("json-format");

  it("adds the words of the language to the technical ones, without repeating", () => {
    const words = searchWords(tool, translator({ "tools.json-format.keywords": `indenter, ${tool.keywords[0]}` }));
    expect(words).toEqual([...tool.keywords, "indenter"]);
  });

  it("uses only the technical ones when the language has none", () => {
    expect(searchWords(tool, translator({}))).toEqual(tool.keywords);
  });
});
