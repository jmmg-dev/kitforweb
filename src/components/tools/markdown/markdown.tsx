"use client";

import { useRef, type ComponentProps } from "react";
import { Download, ListTree } from "lucide-react";
import { useTranslations } from "next-intl";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import { CodeEditor } from "@/components/shared/code-editor";
import { FileDrop, FileOpenButton } from "@/components/shared/file-drop";
import { ToolShell } from "@/components/shared/tool-shell";
import { Button } from "@/components/ui/button";
import { useDebounced } from "@/hooks/use-debounced";
import { useMermaid } from "@/hooks/use-mermaid";
import { useToolInput } from "@/hooks/use-tool-input";
import { downloadBlob } from "@/lib/download";
import {
  extractHeadings,
  htmlDocument,
  insertTableOfContents,
  markdownStats,
  slugify,
} from "@/lib/utils/text/markdown";

const EXAMPLE = `# kitforweb

**The definitive toolkit for developers.** Format, validate, convert and generate code, data and images in your browser.

## Features

- [x] JSON, JWT and regex tools
- [x] Smart detection on the home page
- [ ] Plugins

| Tool | Group | Status |
| --- | --- | :---: |
| JSON Formatter | JSON | ✅ |
| Markdown | Text | ✅ |

## Usage

\`\`\`ts
import { format } from "kitforweb";

const pretty = format('{"a":1}', { indent: 2 });
\`\`\`

## Architecture

\`\`\`mermaid
flowchart LR
  Input --> Detector --> Tool
\`\`\`

> The privacy of your information is 100% secure: everything runs on your machine.
`;

// Keep the language class on code blocks so highlighting and Mermaid still work after sanitizing.
const schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.code ?? []), ["className", /^language-/]],
  },
};

type HastNode = {
  type: string;
  value?: string;
  tagName?: string;
  properties?: { className?: unknown; id?: string };
  children?: HastNode[];
};

const textOf = (node: HastNode | undefined): string =>
  !node ? "" : node.type === "text" ? (node.value ?? "") : (node.children ?? []).map(textOf).join("");

/** Gives headings their GitHub anchor as id, so the links of a table of contents work. */
const headingIds = () => (tree: HastNode) => {
  const seen = new Map<string, number>();
  const visit = (node: HastNode) => {
    if (/^h[1-6]$/.test(node.tagName ?? "")) {
      const base = slugify(textOf(node));
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      if (base) node.properties = { ...node.properties, id: n === 0 ? base : `${base}-${n}` };
    }
    node.children?.forEach(visit);
  };
  visit(tree);
};

function MermaidBlock({ code }: { code: string }) {
  const { svg, error } = useMermaid(code);
  if (error && !svg) return <pre className="text-destructive">{error}</pre>;
  return (
    <div
      className="my-4 flex justify-center [&_svg]:max-w-full"
      data-testid="md-mermaid"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

const components: Components = {
  pre({ node, ...props }: ComponentProps<"pre"> & { node?: HastNode }) {
    const code = node?.children?.[0];
    const classes = code?.properties?.className;
    if (Array.isArray(classes) && classes.includes("language-mermaid")) return <MermaidBlock code={textOf(code)} />;
    return <pre {...props} />;
  },
};

export default function MarkdownTool() {
  const t = useTranslations("tools.markdown");
  const [text, setText] = useToolInput("markdown", "");
  const debounced = useDebounced(text, 150);
  const previewRef = useRef<HTMLDivElement>(null);
  const stats = markdownStats(debounced);
  const headings = extractHeadings(debounced);
  const title = headings[0]?.text ?? "document";
  /** Downloads are named after the first heading. */
  const fileName =
    title
      .toLowerCase()
      // Any letter or digit, in any alphabet (é, ñ, ü…), stays in the file name.
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "") || "document";

  const html = () => previewRef.current?.innerHTML ?? "";

  return (
    <ToolShell
      toolId="markdown"
      inputLabel="README.md"
      outputLabel={t("preview")}
      onExample={() => setText(EXAMPLE)}
      onClear={() => setText("")}
      inputCopy={text}
      outputCopy={debounced.trim() ? html : undefined}
      inputActions={
        <>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={headings.length < 2}
            onClick={() => setText(insertTableOfContents(text))}
          >
            <ListTree />
            <span className="max-md:sr-only">{t("insertToc")}</span>
          </Button>
          <FileOpenButton accept=".md,.markdown,text/markdown,text/plain" onText={setText} />
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={!text.trim()}
            onClick={() => downloadBlob(text, `${fileName}.md`, "text/markdown;charset=utf-8")}
          >
            <Download />
            MD
          </Button>
        </>
      }
      outputActions={
        <>
          <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline" data-testid="md-stats">
            {t("stats", { words: stats.words, minutes: stats.readingMinutes })}
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={!debounced.trim()}
            onClick={() =>
              downloadBlob(new Blob([htmlDocument(html(), title)], { type: "text/html" }), `${fileName}.html`)
            }
          >
            <Download />
            HTML
          </Button>
        </>
      }
      input={
        <FileDrop onText={setText}>
          <CodeEditor
            value={text}
            onChange={setText}
            language="markdown"
            ariaLabel="Markdown"
            placeholder={t("placeholder")}
          />
        </FileDrop>
      }
      output={
        debounced.trim() ? (
          <div className="h-full overflow-auto">
            <div
              ref={previewRef}
              className="prose-tool markdown-preview mx-auto max-w-3xl p-6 group-data-full/panel:max-w-none group-data-full/panel:px-0"
              data-testid="md-preview"
            >
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[[rehypeSanitize, schema], headingIds, [rehypeHighlight, { plainText: ["mermaid"] }]]}
                components={components}
              >
                {debounced}
              </ReactMarkdown>
            </div>
          </div>
        ) : (
          <p className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
            <ListTree className="size-4" aria-hidden />
            {t("hint")}
          </p>
        )
      }
    />
  );
}
