# How kitforweb works inside

This guide follows the code of kitforweb from the moment a URL arrives until the tool reacts to what you type, so you can find your way around without knowing Next.js. To install and run the project, see the [README](../README.md). [Versión en español](app-flow.es.md).

## Contents

1. [The minimum of Next.js for this application](#the-minimum-of-nextjs-for-this-application)
2. [Project map](#project-map)
3. [How the pieces fit together](#how-the-pieces-fit-together)
4. [How they communicate](#how-they-communicate)
5. [Full walkthrough of a page](#full-walkthrough-of-a-page)
6. [The other routes](#the-other-routes)
7. [Step by step: add a tool](#step-by-step-add-a-tool)
8. [What to touch for each change](#what-to-touch-for-each-change)
9. [Common errors](#common-errors)
10. [Libraries](#libraries)
11. [Glossary](#glossary)

## The minimum of Next.js for this application

kitforweb uses Next.js with the **App Router**: the folder structure of [`src/app/`](../src/app/) is the route table. Before touching Next.js code, read the documentation of the installed version in `node_modules/next/dist/docs/`, as [`AGENTS.md`](../AGENTS.md) asks: this version changes APIs compared with earlier ones.

**From URL to file.** Each folder is a segment of the URL. A folder in square brackets is a variable segment (a _route parameter_):

| URL                        | Folder                                | Parameters                                 |
| -------------------------- | ------------------------------------- | ------------------------------------------ |
| `/en`                      | `src/app/[locale]/page.tsx`           | `locale = "en"`                            |
| `/en/json-formatter`       | `src/app/[locale]/[slug]/page.tsx`    | `locale = "en"`, `slug = "json-formatter"` |
| `/en/mcp`                  | `src/app/[locale]/mcp/page.tsx`       | `locale = "en"`                            |
| `/en/a/b` (does not exist) | `src/app/[locale]/[...rest]/page.tsx` | `rest = ["a", "b"]`                        |

A folder with a fixed name (`mcp`) wins over a variable one (`[slug]`) at the same level.

**Files with a special role.** Next.js looks for them by name; nobody imports them:

| Name                                      | What it does                                                                                    |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `layout.tsx`                              | Frame around every page in its folder and the folders inside it. The `<html>` element is here.  |
| `page.tsx`                                | The page for that URL. Without a `page.tsx`, the folder is not a route.                         |
| `not-found.tsx`                           | What is shown when a page calls `notFound()`.                                                   |
| `route.ts`                                | An HTTP endpoint: it exports `GET`, `POST`… functions instead of a page.                        |
| `opengraph-image.tsx`, `twitter-image.ts` | Generate the image shown when the link is shared on social networks.                            |
| `sitemap.ts`, `robots.ts`, `manifest.ts`  | Generate `/sitemap.xml`, `/robots.txt` and `/manifest.webmanifest`.                             |
| `global-not-found.tsx`                    | The 404 page for URLs that do not enter any layout.                                             |
| [`proxy.ts`](../src/proxy.ts)             | Runs before every request that matches its `matcher` (earlier versions called it `middleware`). |

Inside a page or a layout, Next.js recognises these exports: `default` (the component), `generateMetadata` (title, description, SEO tags), `generateStaticParams` (which parameter values are generated at build time) and `dynamicParams` (what happens with a value that was not in that list).

**Server and browser.** By default, a component is a **server component**: it runs on the server (or at build time), produces HTML and its code never reaches the browser. A file that starts with `"use client"` is a **client component**: it is also sent to the browser, where it can use state (`useState`), effects and events. In kitforweb:

- Pages, layouts, SEO content and metadata are server code.
- The IDE-like frame ([`ide-shell.tsx`](../src/components/layout/ide-shell.tsx)), the home page detector and every tool are client code.
- Tools are loaded with `next/dynamic` and `ssr: false`: they only exist in the browser and their code is downloaded when they are opened.

**Static build.** Almost everything is generated at build time (`next build`): one HTML page per language and per tool. The server only computes on demand the redirect of `/`, the MCP endpoint and unknown URLs.

## Project map

```
src/
├── app/                     routes: layouts, pages, endpoints and social images
│   ├── [locale]/            everything under /en, /es, /fr and /pt
│   └── mcp/route.ts         the MCP server (/mcp)
├── proxy.ts                 redirects "/" to the visitor's language
├── config/
│   ├── tools.ts             the tool registry: the source of almost everything
│   ├── tool-loaders.ts      the import() of each tool's component (client only)
│   └── site.ts              name, domain and external links
├── components/
│   ├── layout/              the IDE-like frame: explorer, tabs, status bar, Ctrl+K, settings
│   ├── home/                parts of the home page: detector, MCP panel, "About the project", footer
│   ├── shared/              parts the tools share: ToolShell, CodeEditor, buttons
│   ├── tools/<id>/          one folder per tool, with its component
│   ├── seo/                 the structured data <script>
│   └── ui/                  buttons, dialogs, selects… (generated with shadcn/ui)
├── content/<id>/<lang>.mdx  long text of each tool (SEO and frequently asked questions)
├── i18n/
│   ├── messages/<lang>.json site texts
│   └── tools/<id>.json      texts of each tool, every language in one file
├── hooks/                   shared React hooks (tool state, preferences)
├── lib/                     site logic: routes, SEO, storage, passing data between pages
│   └── utils/               pure functions of each tool, without React
├── mcp/                     the tools as the MCP server offers them
└── workers/                 Web Workers for heavy computations
```

## How the pieces fit together

For `/en/json-formatter`, Next.js nests these components (outside to inside):

```
src/app/[locale]/layout.tsx          <html lang="en"> and the language's texts
└── IdeShell                         explorer, tabs, <main>, status bar
    └── src/app/[locale]/[slug]/page.tsx   title, SEO text and structured data
        └── ToolWorkspace            picks and loads the tool (browser only)
            └── JsonFormat           the tool
                └── ToolShell        action bar and the two panels
                    ├── CodeEditor   input
                    └── CodeEditor   result
```

Next.js decides this from the folders: the `[locale]` layout wraps everything below it and receives the page as `children`. The layout hands it to [`IdeShell`](../src/components/layout/ide-shell.tsx), which places it inside `<main>`. From the page down, the nesting is plain React: the page renders `ToolWorkspace`, and it picks the tool by its id.

There is no layout above `[locale]`: the `<html>` element comes from [`layout.tsx`](../src/app/[locale]/layout.tsx), because it needs the language. That is why URLs without a language end up in [`global-not-found.tsx`](../src/app/global-not-found.tsx), which brings its own `<html>`.

## How they communicate

| From → to                           | Mechanism                             | Example in the project                                                                                                                                                                                       |
| ----------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| URL → page                          | Route parameters (`params`)           | [`page.tsx`](../src/app/[locale]/[slug]/page.tsx) reads `locale` and `slug` and finds the tool with `findToolBySlug`.                                                                                        |
| Server page → client component      | Props                                 | The page passes `toolId` to [`ToolWorkspace`](../src/components/tools/tool-workspace.tsx).                                                                                                                   |
| Tool → shared skeleton              | Props                                 | `JsonFormat` passes [`ToolShell`](../src/components/shared/tool-shell.tsx) the panels, their titles and `onExample`, `onClear`, `onSwap`.                                                                    |
| Any file → tool data                | Shared module                         | [`tools.ts`](../src/config/tools.ts): slugs, menu group, icon, whether it is sensitive.                                                                                                                      |
| Server → browser (texts)            | next-intl context                     | `NextIntlClientProvider` in the layout and in the page; components read them with `useTranslations`. [`clientMessages`](../src/i18n/messages.ts) decides which texts are sent.                               |
| Frame components among themselves   | React context                         | [`ide-context.tsx`](../src/components/layout/ide-context.tsx): explorer open, Ctrl+K, settings.                                                                                                              |
| Home page detector → tool           | Shared memory (module)                | [`handoff.ts`](../src/lib/handoff.ts) keeps what was pasted; the tool reads it when it starts. The content never goes through the URL.                                                                       |
| MCP server → tool                   | URL fragment (`#data=…`)              | [`tool-link.ts`](../src/lib/tool-link.ts) decompresses it and [`use-tool-option.ts`](../src/hooks/use-tool-option.ts) applies it to each option.                                                             |
| Tool → Share button                 | Shared memory (module)                | `useToolInput` and `useToolOption` record their value in [`share-state.ts`](../src/lib/share-state.ts); [`share-button.tsx`](../src/components/shared/share-button.tsx) compresses it into a `#data=…` link. |
| Editor → status bar                 | External store                        | [`status-store.ts`](../src/lib/status-store.ts): line, column and size of the text.                                                                                                                          |
| User preferences                    | `localStorage` with the `kfw:` prefix | [`workspace-store.ts`](../src/lib/workspace-store.ts): favourites, tabs, theme and whether each tool remembers its last input.                                                                               |
| Preferences visible before painting | Cookies and attributes on `<html>`    | [`layout-prefs.ts`](../src/lib/layout-prefs.ts): collapsed explorer and favourites filter (`data-explorer`, `data-favorites`).                                                                               |
| Chosen language                     | `NEXT_LOCALE` cookie                  | [`locale-links.tsx`](../src/components/layout/locale-links.tsx) writes it; [`proxy.ts`](../src/proxy.ts) reads it when someone enters `/`.                                                                   |

## Full walkthrough of a page

We follow `/en/json-formatter`, the JSON formatter. Every tool takes this same path; only the component in the [`components/tools/`](../src/components/tools/) folder changes.

Its entry in the registry is this one (shortened):

```ts
{
  id: "json-format",
  group: "json",
  icon: Braces,
  slugs: { en: "json-formatter", es: "formatear-json", fr: "formater-json", pt: "formatar-json" },
  sensitive: false,
  detects: ["json"],
}
```

### 1. Build (`next build`)

| File                                                                    | Function                        | What it does                                                                                   |
| ----------------------------------------------------------------------- | ------------------------------- | ---------------------------------------------------------------------------------------------- |
| [`layout.tsx`](../src/app/[locale]/layout.tsx)                          | `generateStaticParams`          | Asks for one version per language (`en`, `es`, `fr`, `pt`).                                    |
| [`page.tsx`](../src/app/[locale]/[slug]/page.tsx)                       | `generateStaticParams`          | For each language, asks for one page per tool in the registry, with its slug in that language. |
| [`tools.ts`](../src/config/tools.ts)                                    | `tools`                         | The list of published tools. Commented-out ones get no page.                                   |
| [`opengraph-image.tsx`](../src/app/[locale]/[slug]/opengraph-image.tsx) | `generateStaticParams`, `Image` | Generates the social image of each tool and language.                                          |
| [`sitemap.ts`](../src/app/sitemap.ts)                                   | `sitemap`                       | Writes `/sitemap.xml` with the home page, the MCP page and every tool in the four languages.   |

### 2. Request

| File                          | Function | What it does                                                                                              |
| ----------------------------- | -------- | --------------------------------------------------------------------------------------------------------- |
| [`proxy.ts`](../src/proxy.ts) | `config` | Its `matcher` lets URLs that start with a language, such as `/en/json-formatter`, through untouched.      |
| [`proxy.ts`](../src/proxy.ts) | `proxy`  | Only acts on `/` (redirects to a language) and on URLs without a language (sends them to the global 404). |

Since the page was generated at build time, the server returns the finished HTML.

### 3. Frame

| File                                                      | Function                             | What it does                                                                                                               | Where   |
| --------------------------------------------------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | ------- |
| [`layout.tsx`](../src/app/[locale]/layout.tsx)            | `LocaleLayout`                       | Checks the language, renders `<html lang>`, loads the fonts and wraps the page in `NextIntlClientProvider` and `IdeShell`. | Server  |
| [`request.ts`](../src/i18n/request.ts)                    | `getRequestConfig`                   | Loads the language's texts and adds those of every tool.                                                                   | Server  |
| [`messages.ts`](../src/i18n/messages.ts)                  | `withToolMessages`, `clientMessages` | The first merges the texts; the second picks the subset that travels to the browser (the frame and each tool's name).      | Server  |
| [`layout.tsx`](../src/app/[locale]/layout.tsx)            | `generateMetadata`                   | Shared metadata: title template, alternate languages, Open Graph.                                                          | Server  |
| [`workspace-store.ts`](../src/lib/workspace-store.ts)     | `themeBootScript`                    | Script in `<head>` that applies the light theme before painting, if the user chose it.                                     | Browser |
| [`layout-prefs.ts`](../src/lib/layout-prefs.ts)           | `layoutBootScript`                   | Script in `<head>` that marks `<html>` with the collapsed explorer and the favourites filter, read from the cookies.       | Browser |
| [`ide-shell.tsx`](../src/components/layout/ide-shell.tsx) | `IdeShell`                           | The frame: explorer, tabs, `<main>` with the page, status bar, mobile navigation and Ctrl+K.                               | Browser |
| [`tab-bar.tsx`](../src/components/layout/tab-bar.tsx)     | `TabBar`                             | Finds the tool from the URL with `toolFromPath` and opens its tab with `workspaceActions.visit`.                           | Browser |

### 4. Page

| File                                               | Function                               | What it does                                                                                                               |
| -------------------------------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| [`page.tsx`](../src/app/[locale]/[slug]/page.tsx)  | `resolve`                              | Validates the language and finds the tool by its slug; if there is none, it calls `notFound()`.                            |
| [`page.tsx`](../src/app/[locale]/[slug]/page.tsx)  | `generateMetadata`                     | Title, description, keywords and `hreflang` links to the same tool in the other languages.                                 |
| [`seo.ts`](../src/lib/seo.ts)                      | `alternates`, `openGraph`, `pageTitle` | Build the SEO tags with absolute URLs from `site.url`.                                                                     |
| [`page.tsx`](../src/app/[locale]/[slug]/page.tsx)  | `ToolPage`                             | Renders the `h1`, the short text, the structured data (`WebApplication`, `BreadcrumbList`, `FAQPage`) and `ToolWorkspace`. |
| [`routes.ts`](../src/lib/routes.ts)                | `toolPath`                             | The URL of a tool in a language: `/en/json-formatter`.                                                                     |
| [`json-ld.tsx`](../src/components/seo/json-ld.tsx) | `JsonLd`                               | Writes the structured data in a `<script type="application/ld+json">`.                                                     |

### 5. Content

| File                                                                     | Function                       | What it does                                                                                                                                                              | Where   |
| ------------------------------------------------------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| [`content.ts`](../src/lib/content.ts)                                    | `loadToolContent`              | Imports `src/content/json-format/en.mdx`; in another language, its file, or English if it does not exist.                                                                 | Server  |
| [`json-format/`](../src/content/json-format/)                            | `faq`                          | One `.mdx` per language with the tool's long text and its frequently asked questions, which also feed the `FAQPage` structured data.                                      | Server  |
| [`mdx-components.tsx`](../src/mdx-components.tsx)                        | `useMDXComponents`             | Adjusts how the MDX headings and links are rendered.                                                                                                                      | Server  |
| [`info-dialog.tsx`](../src/components/shared/info-dialog.tsx)            | `InfoDialog`                   | Shows that content in a dialog ("About this tool"), while the HTML is already in the page for search engines.                                                             | Browser |
| [`tool-workspace.tsx`](../src/components/tools/tool-workspace.tsx)       | `ToolWorkspace`, `useToolLink` | Reads a possible `#data=…` link and, once it is ready, mounts the tool. Meanwhile it shows a loading block.                                                               | Browser |
| [`tool-loaders.ts`](../src/config/tool-loaders.ts)                       | `toolLoaders`                  | The `import()` of every tool. Only `ToolWorkspace` imports it: that way the browser downloads only the open tool.                                                         | Browser |
| [`json-format.tsx`](../src/components/tools/json-format/json-format.tsx) | `JsonFormat`                   | The tool: its state, its options and the two panels.                                                                                                                      | Browser |
| [`tool-shell.tsx`](../src/components/shared/tool-shell.tsx)              | `ToolShell`                    | The shared skeleton: bar with Example, Clear, Swap and Share, input panel, result panel with its options, and copy and full-screen buttons (`Panel`, large screens only). | Browser |
| [`code-editor.tsx`](../src/components/shared/code-editor.tsx)            | `CodeEditor`                   | The CodeMirror editor, which is also downloaded the first time it is used.                                                                                                | Browser |

### 6. Interaction: pasting a JSON

1. When it mounts, `JsonFormat` asks for its initial text with `useToolInput`. [`use-tool-input.ts`](../src/hooks/use-tool-input.ts) looks for it, in this order, in the `#data=…` link, in what the home page detector left, in the last thing the user typed (stored in `localStorage`) and, if there is nothing, leaves the editor empty.
2. Each option (format or minify, indentation, sort keys, view) is a `useToolOption`, which works like `useState` but can take its value from the link.
3. When you type or paste, the editor calls `setInput`. `useDebounced` waits until the text stops changing (150 ms) before analysing it.
4. `analyzeJson` from [`analyze.ts`](../src/lib/utils/json/analyze.ts) validates the JSON. If it is valid, `formatJson` or `minifyJson` produce the result; if not, each error comes back with its line and column.
5. The errors become marks on the editor (`diagnostics`) and the result is rendered in the second, read-only editor.
6. After 300 ms without changes, `usePersistInput` stores the text in `localStorage` for the next visit. Tools marked `sensitive` in the registry store nothing.

| File                                                    | Function                                              | What it does                                                                                 |
| ------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| [`use-tool-input.ts`](../src/hooks/use-tool-input.ts)   | `useToolInput`, `initialToolInput`, `usePersistInput` | Initial value of the input, how it is kept in the browser and how it reaches the Share link. |
| [`use-tool-option.ts`](../src/hooks/use-tool-option.ts) | `useToolOption`                                       | State of an option that a link can set and that the Share link carries.                      |
| [`use-debounced.ts`](../src/hooks/use-debounced.ts)     | `useDebounced`                                        | Returns the value once it has stopped changing for a while.                                  |
| [`analyze.ts`](../src/lib/utils/json/analyze.ts)        | `analyzeJson`, `formatJson`, `minifyJson`, `sortKeys` | The formatter's logic, without React.                                                        |
| [`storage.ts`](../src/lib/storage.ts)                   | `readStorage`, `writeStorage`                         | Read and write `localStorage` with the `kfw:` prefix, without failing when it is blocked.    |

## The other routes

**Home page (`/en`).** [`page.tsx`](../src/app/[locale]/page.tsx) renders the title, the detector, the MCP panel, the tool list grouped with `groupedTools` and the closing sections. The detector, [`smart-detector.tsx`](../src/components/home/smart-detector.tsx), recognises what you paste with `detectTools` and, after a countdown, stores the content with `handoff.put` and navigates to the tool with `router.push`. The tool picks it up in step 1 of the interaction.

**Root (`/`).** [`proxy.ts`](../src/proxy.ts) chooses the language with `preferredLocale` (the `NEXT_LOCALE` cookie and, without it, the browser's `Accept-Language` header) and redirects to `/en`, `/es`…

**MCP page (`/en/mcp`).** [`page.tsx`](../src/app/[locale]/mcp/page.tsx) explains how to connect the server. Its slug is the same in every language.

**MCP server (`/mcp`).** [`route.ts`](../src/app/mcp/route.ts) is an endpoint: `POST` creates the server with `createMcpServer` from [`server.ts`](../src/mcp/server.ts) and answers the assistant's request. A `GET` from a browser redirects to the MCP page. Each MCP tool lives in [`src/mcp/tools/`](../src/mcp/tools/) and reuses the functions of `lib/utils`; the link it returns opens the page with `#data=…`. The full detail is in [the MCP guide](mcp.en.md).

**404.** A tool that does not exist inside a language (`/en/does-not-exist`) ends in `notFound()` and shows [`not-found.tsx`](../src/app/[locale]/not-found.tsx), with the frame and in that language. Deeper paths (`/en/a/b`) go through [`[...rest]/page.tsx`](../src/app/[locale]/[...rest]/page.tsx), which does the same. URLs without a language end up in [`global-not-found.tsx`](../src/app/global-not-found.tsx), in English.

**Files for search engines and assistants.** [`sitemap.ts`](../src/app/sitemap.ts), [`robots.ts`](../src/app/robots.ts), [`manifest.ts`](../src/app/manifest.ts) and [`llms.txt/route.ts`](../src/app/llms.txt/route.ts), which summarises the site for AI assistants. All of them are generated from the registry.

## Step by step: add a tool

Example: a word counter with the id `word-count`. These steps were tested on a copy of the project: it compiles, the `/en/word-counter` page counts what you type and the MCP answers with `word_count`.

1. **Its logic**, without React, in `src/lib/utils/text/word-count.ts`:

   ```ts
   /** Words of a text: groups of characters between spaces or line breaks. */
   export const countWords = (text: string): number => (text.trim() ? text.trim().split(/\s+/).length : 0);
   ```

2. **Its component**, in `src/components/tools/word-count/word-count.tsx`:

   ```tsx
   "use client";

   import { useTranslations } from "next-intl";
   import { CodeEditor } from "@/components/shared/code-editor";
   import { ToolShell } from "@/components/shared/tool-shell";
   import { useToolInput } from "@/hooks/use-tool-input";
   import { countWords } from "@/lib/utils/text/word-count";

   export default function WordCount() {
     const t = useTranslations("tools.word-count");
     const [text, setText] = useToolInput("word-count", "");
     return (
       <ToolShell
         toolId="word-count"
         inputLabel="input.txt"
         outputLabel={t("output")}
         onClear={() => setText("")}
         inputCopy={text}
         input={<CodeEditor value={text} onChange={setText} ariaLabel={t("input")} />}
         output={<p className="p-4 text-sm">{t("result", { words: countWords(text), chars: text.length })}</p>}
       />
     );
   }
   ```

3. **Its texts**, in `src/i18n/tools/word-count.json`. `en` is required; missing languages fall back to English key by key:

   ```json
   {
     "en": {
       "name": "Word Counter",
       "short": "Count the words and characters of a text.",
       "title": "Word and character counter online",
       "description": "Count the words and characters of any text as you type. 100% in your browser.",
       "h1": "Word Counter",
       "lead": "Enter a text and see how many words and characters it has.",
       "input": "Text",
       "output": "Count",
       "result": "{words} words · {chars} characters"
     },
     "es": {
       "name": "Contador de palabras",
       "short": "Cuenta las palabras y los caracteres de un texto.",
       "title": "Contador de palabras y caracteres online",
       "description": "Cuenta las palabras y los caracteres de cualquier texto mientras escribes. 100% en tu navegador.",
       "h1": "Contador de palabras",
       "lead": "Introduce un texto y comprueba cuántas palabras y caracteres tiene.",
       "input": "Texto",
       "output": "Recuento",
       "result": "{words} palabras · {chars} caracteres"
     }
   }
   ```

   And in [`src/i18n/tools/index.ts`](../src/i18n/tools/index.ts): `import wordCount from "./word-count.json";` and the entry `"word-count": wordCount,` in `toolMessageFiles`.

4. **The registry**, [`src/config/tools.ts`](../src/config/tools.ts): add `"word-count"` at the end of `toolIds` and its entry at the end of `tools` (the icon has to be imported from `lucide-react` in that file; `FileText` already is):

   ```ts
   {
     id: "word-count",
     group: "other",
     icon: FileText,
     slugs: { en: "word-counter", es: "contador-de-palabras", fr: "compteur-de-mots", pt: "contador-de-palavras" },
     keywords: ["words", "characters", "count", "length"],
     sensitive: false,
     shareable: false,
     detects: [],
   },
   ```

5. **How it loads**, in [`src/config/tool-loaders.ts`](../src/config/tool-loaders.ts):

   ```ts
   "word-count": () => import("@/components/tools/word-count/word-count"),
   ```

6. **Its MCP version**. In [`src/mcp/tools/text.ts`](../src/mcp/tools/text.ts), import `countWords` and add:

   ```ts
   export const wordCount = defineTool({
     description: "Count the words and characters of a text.",
     input: { text: text("The text.") },
     run({ text: main }, { page }) {
       return { lines: [page("result", { words: countWords(main), chars: main.length })], link: { main } };
     },
   });
   ```

   And in [`src/mcp/tools/index.ts`](../src/mcp/tools/index.ts), the entry `"word-count": text.wordCount,`.

7. **Its line in [`docs/tools.md`](../docs/tools.md)**: ``- [x] `word-count` Word Counter (/en/word-counter)``, so the `/add-doc` skill recognises it.

8. **Check it**: `npm run typecheck` and `npm run dev`, then open `http://localhost:3000/en/word-counter`. Optionally, add its long text in `src/content/word-count/<lang>.mdx`.

**Why that is enough.** Everything else comes from the registry: `generateStaticParams` creates the page in each language, `ToolWorkspace` loads it from `toolLoaders`, the explorer, the home page, Ctrl+K, the sitemap, `llms.txt` and the social images go through `tools`, and the MCP server offers the published tools. If you forget an entry in `toolMessageFiles`, `toolLoaders` or `mcpTools`, the project does not compile: all three require an entry for every id in `toolIds`.

## What to touch for each change

| I want to…                                              | File                                                                                                                                        |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Change a tool's slug, group or icon                     | [`tools.ts`](../src/config/tools.ts) (and a redirect if the slug was already published)                                                     |
| Publish or hide tools                                   | [`docs/tools.md`](../docs/tools.md) and the `/add-doc` skill                                                                                |
| Change a text of a tool                                 | [`src/i18n/tools/`](../src/i18n/tools/), the file of its id                                                                                 |
| Change a general text of the site                       | [`src/i18n/messages/`](../src/i18n/messages/), one file per language                                                                        |
| Change the long text or the frequently asked questions  | [`src/content/`](../src/content/), the tool's folder                                                                                        |
| Change the skeleton the tools share                     | [`tool-shell.tsx`](../src/components/shared/tool-shell.tsx)                                                                                 |
| Change the code editor                                  | [`code-editor-impl.tsx`](../src/components/shared/code-editor-impl.tsx)                                                                     |
| Change the explorer, the tabs or the status bar         | [`src/components/layout/`](../src/components/layout/)                                                                                       |
| Change the home page                                    | [`page.tsx`](../src/app/[locale]/page.tsx) and [`src/components/home/`](../src/components/home/)                                            |
| Change the domain, the repository or the donation links | [`site.ts`](../src/config/site.ts)                                                                                                          |
| Change the colours, the theme or the fonts              | [`globals.css`](../src/app/globals.css) and [`layout.tsx`](../src/app/[locale]/layout.tsx)                                                  |
| Change the shared SEO (Open Graph, `hreflang`)          | [`seo.ts`](../src/lib/seo.ts)                                                                                                               |
| Add a language                                          | [`routing.ts`](../src/i18n/routing.ts), a JSON in `messages/`, the `matcher` in [`proxy.ts`](../src/proxy.ts) and the slugs in the registry |
| Change what the home page detects                       | [`src/lib/utils/detect/`](../src/lib/utils/detect/) and the `detects` field of the registry                                                 |
| Change what the MCP answers                             | [`src/mcp/tools/`](../src/mcp/tools/) and [`server.ts`](../src/mcp/server.ts)                                                               |

## Common errors

| What you see                                                                                                                                 | Why                                                                                                                                   | How to fix it                                                                                              |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `You're importing a component that needs useState. It only works in a Client Component but none of its parents are marked with "use client"` | You use state, effects or events in a file without `"use client"`: it is a server component.                                          | Add `"use client"` as the first line, or move that part to a client component.                             |
| `` `ssr: false` is not allowed with `next/dynamic` in Server Components. Please move it into a Client Component. ``                          | You put a `dynamic(..., { ssr: false })` in a page or a layout.                                                                       | Do it inside a client component, as `ToolWorkspace` does.                                                  |
| `Event handlers cannot be passed to Client Component props.`                                                                                 | A server page passes a function (`onClick`) to a client component.                                                                    | Define the function inside the client component.                                                           |
| `Hydration failed because the server rendered HTML didn't match the client.`                                                                 | The server HTML and the browser's first render differ, for example when reading `localStorage` or the date while rendering.           | Read that data in an effect or with `useSyncExternalStore` and a server value, as `useWorkspace` does.     |
| `MISSING_MESSAGE: Could not resolve ... in messages for locale ...`                                                                          | The key is missing from the JSON, or the client component does not get it because `clientMessages` does not send that group of texts. | Add the key in `i18n/tools/<id>.json`; for a shared group, declare it in `messages` of the registry entry. |
| `Cannot find name 'PageProps'` (or `LayoutProps`)                                                                                            | Next.js generates those types; they have not been generated yet.                                                                      | `npm run typecheck` (it runs `next typegen`) or start `npm run dev`.                                       |
| `Property '<id>' is missing in type`                                                                                                         | You added an id to `toolIds` and it is missing from `toolMessageFiles`, `toolLoaders` or `mcpTools`.                                  | Add the missing entry (steps 3, 5 and 6 of the step by step).                                              |
| `Unknown tool: <id>`                                                                                                                         | `getTool` or `toolPath` receive a tool that is not published in the registry.                                                         | Publish it in `docs/tools.md` with `/add-doc`, or remove the reference.                                    |
| A new tool's page returns 404                                                                                                                | Its entry in `tools` is missing or commented out.                                                                                     | Check the registry and `docs/tools.md`.                                                                    |
| Every page gets heavier                                                                                                                      | A server file imports `tool-loaders.ts` or a tool's component, and Next.js adds it to every page.                                     | Import tools only from `ToolWorkspace`.                                                                    |

## Libraries

Versions are in [`package.json`](../package.json).

### From the framework

What `create-next-app` brings with its default options (TypeScript, ESLint, Tailwind CSS and App Router) and the Next.js modules this code imports.

| Library                                           | What it does                                                                           | Where to see it                                                    |
| ------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `next`                                            | The framework: routes, build, server and metadata.                                     | [`src/app/`](../src/app/)                                          |
| `next/link`                                       | Internal links that navigate without reloading the page.                               | [`page.tsx`](../src/app/[locale]/page.tsx)                         |
| `next/navigation`                                 | `notFound`, `usePathname` and `useRouter`.                                             | [`tab-bar.tsx`](../src/components/layout/tab-bar.tsx)              |
| `next/dynamic`                                    | Loads components when they are used, only in the browser.                              | [`tool-workspace.tsx`](../src/components/tools/tool-workspace.tsx) |
| `next/font/google`                                | Downloads Geist and JetBrains Mono at build time and serves them from the site itself. | [`layout.tsx`](../src/app/[locale]/layout.tsx)                     |
| `next/image`                                      | The optimised photo in "About the project".                                            | [`about-section.tsx`](../src/components/home/about-section.tsx)    |
| `next/og`                                         | `ImageResponse`, which draws the social images.                                        | [`og.tsx`](../src/lib/og.tsx)                                      |
| `next/server`                                     | Responses and redirects of the proxy.                                                  | [`proxy.ts`](../src/proxy.ts)                                      |
| `react`, `react-dom`                              | Components and their rendering.                                                        | [`src/components/`](../src/components/)                            |
| `tailwindcss`                                     | The styles, as classes in the JSX itself.                                              | [`globals.css`](../src/app/globals.css)                            |
| `eslint`, `eslint-config-next`                    | Code checks with the Next.js rules.                                                    | [`eslint.config.mjs`](../eslint.config.mjs)                        |
| `@types/node`, `@types/react`, `@types/react-dom` | Node and React types for TypeScript.                                                   | [`tsconfig.json`](../tsconfig.json)                                |

### External, in the site

| Library                                                                                                                                                                                                                                                                                                                                                                                          | What it does                                                                                        | Where to see it                                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `next-intl`                                                                                                                                                                                                                                                                                                                                                                                      | Texts per language, on the server and in the browser.                                               | [`request.ts`](../src/i18n/request.ts)                                         |
| `@codemirror/autocomplete`, `@codemirror/commands`, `@codemirror/lang-css`, `@codemirror/lang-html`, `@codemirror/lang-javascript`, `@codemirror/lang-json`, `@codemirror/lang-markdown`, `@codemirror/lang-sql`, `@codemirror/lang-xml`, `@codemirror/lang-yaml`, `@codemirror/language`, `@codemirror/lint`, `@codemirror/search`, `@codemirror/state`, `@codemirror/view`, `@lezer/highlight` | The code editor of every tool, with highlighting, search and error marks per language.              | [`code-editor-impl.tsx`](../src/components/shared/code-editor-impl.tsx)        |
| `codemirror`                                                                                                                                                                                                                                                                                                                                                                                     | Package that bundles the CodeMirror modules. The code imports the `@codemirror/*` modules directly. | [`package.json`](../package.json)                                              |
| `@lezer/common`, `@lezer/javascript`                                                                                                                                                                                                                                                                                                                                                             | Read JavaScript code as a tree to convert values and JSX.                                           | [`js-value.ts`](../src/lib/utils/text/js-value.ts)                             |
| `@mdx-js/loader`, `@mdx-js/react`, `@next/mdx`, `remark-gfm`                                                                                                                                                                                                                                                                                                                                     | Compile each tool's `.mdx` content and Markdown with tables.                                        | [`next.config.ts`](../next.config.ts)                                          |
| `@tailwindcss/turbopack`                                                                                                                                                                                                                                                                                                                                                                         | Runs Tailwind inside Turbopack, the Next.js compiler.                                               | [`next.config.ts`](../next.config.ts)                                          |
| `shadcn`, `tw-animate-css`                                                                                                                                                                                                                                                                                                                                                                       | Base styles of the interface components and their animations.                                       | [`globals.css`](../src/app/globals.css)                                        |
| `radix-ui`, `class-variance-authority`, `cn`                                                                                                                                                                                                                                                                                                                                                     | Accessible dialogs, menus and selects, button variants and merging of Tailwind classes.             | [`button.tsx`](../src/components/ui/button.tsx)                                |
| `cmdk`                                                                                                                                                                                                                                                                                                                                                                                           | The search box of the Ctrl+K palette.                                                               | [`command.tsx`](../src/components/ui/command.tsx)                              |
| `react-resizable-panels`                                                                                                                                                                                                                                                                                                                                                                         | The two panels of each tool, with the draggable divider.                                            | [`split-pane.tsx`](../src/components/shared/split-pane.tsx)                    |
| `lucide-react`                                                                                                                                                                                                                                                                                                                                                                                   | The icons.                                                                                          | [`tools.ts`](../src/config/tools.ts)                                           |
| `@fontsource/jetbrains-mono`                                                                                                                                                                                                                                                                                                                                                                     | The font embedded in the social images.                                                             | [`og-card.ts`](../src/lib/og-card.ts)                                          |
| `@modelcontextprotocol/sdk`, `zod`                                                                                                                                                                                                                                                                                                                                                               | The MCP server protocol and the validation of each tool's arguments.                                | [`server.ts`](../src/mcp/server.ts)                                            |
| `dompurify`                                                                                                                                                                                                                                                                                                                                                                                      | Cleans the HTML that Markdown produces in the MCP server.                                           | [`media.ts`](../src/mcp/tools/media.ts)                                        |
| `jsonc-parser`                                                                                                                                                                                                                                                                                                                                                                                   | Parses JSON and gives each error with its position.                                                 | [`analyze.ts`](../src/lib/utils/json/analyze.ts)                               |
| `ajv`, `ajv-formats`                                                                                                                                                                                                                                                                                                                                                                             | Validate a JSON against a JSON Schema.                                                              | [`json-schema.ts`](../src/lib/utils/api/json-schema.ts)                        |
| `@faker-js/faker`                                                                                                                                                                                                                                                                                                                                                                                | Realistic sample data for JSON Mock.                                                                | [`mock.ts`](../src/lib/utils/json/mock.ts)                                     |
| `quicktype-core`                                                                                                                                                                                                                                                                                                                                                                                 | Generates TypeScript types from a JSON, in a Web Worker.                                            | [`quicktype.ts`](../src/lib/utils/json/quicktype.ts)                           |
| `papaparse`                                                                                                                                                                                                                                                                                                                                                                                      | Reads and writes CSV.                                                                               | [`csv.ts`](../src/lib/utils/json/csv.ts)                                       |
| `yaml`                                                                                                                                                                                                                                                                                                                                                                                           | Converts between JSON and YAML.                                                                     | [`yaml.ts`](../src/lib/utils/json/yaml.ts)                                     |
| `fast-xml-parser`                                                                                                                                                                                                                                                                                                                                                                                | Reads, formats and converts XML.                                                                    | [`xml.ts`](../src/lib/utils/xml/xml.ts)                                        |
| `diff`                                                                                                                                                                                                                                                                                                                                                                                           | Compares texts line by line and produces the patch.                                                 | [`diff.ts`](../src/lib/utils/text/diff.ts)                                     |
| `jsondiffpatch`                                                                                                                                                                                                                                                                                                                                                                                  | It is installed, but no file imports it.                                                            | [`package.json`](../package.json)                                              |
| `jose`                                                                                                                                                                                                                                                                                                                                                                                           | Signs and verifies JWTs, and converts keys between JWK and PEM.                                     | [`keys.ts`](../src/lib/utils/crypto/keys.ts)                                   |
| `bcryptjs`                                                                                                                                                                                                                                                                                                                                                                                       | Computes and checks bcrypt hashes.                                                                  | [`bcrypt.ts`](../src/lib/utils/crypto/bcrypt.ts)                               |
| `spark-md5`                                                                                                                                                                                                                                                                                                                                                                                      | The MD5 hash, which Web Crypto does not offer.                                                      | [`hash.ts`](../src/lib/utils/crypto/hash.ts)                                   |
| `uuid`                                                                                                                                                                                                                                                                                                                                                                                           | Generates v4 and v7 UUIDs.                                                                          | [`uuid.ts`](../src/lib/utils/crypto/uuid.ts)                                   |
| `@peculiar/x509`, `reflect-metadata`                                                                                                                                                                                                                                                                                                                                                             | Read X.509 certificates (the first needs the second).                                               | [`x509.ts`](../src/lib/utils/crypto/x509.ts)                                   |
| `svgo`                                                                                                                                                                                                                                                                                                                                                                                           | Optimises SVG, in a Web Worker.                                                                     | [`svg-optimize.ts`](../src/lib/utils/image/svg-optimize.ts)                    |
| `qrcode`                                                                                                                                                                                                                                                                                                                                                                                         | Generates the QR codes.                                                                             | [`qr.ts`](../src/lib/utils/image/qr.ts)                                        |
| `jszip`                                                                                                                                                                                                                                                                                                                                                                                          | Packs the favicon generator's icons into a ZIP.                                                     | [`favicon.tsx`](../src/components/tools/favicon/favicon.tsx)                   |
| `mermaid`                                                                                                                                                                                                                                                                                                                                                                                        | Draws the diagrams of the Mermaid editor, the Markdown editor and the ER diagram.                   | [`use-mermaid.ts`](../src/hooks/use-mermaid.ts)                                |
| `react-markdown`, `rehype-highlight`, `rehype-sanitize`                                                                                                                                                                                                                                                                                                                                          | The Markdown editor's preview, with highlighted code and sanitised HTML.                            | [`markdown.tsx`](../src/components/tools/markdown/markdown.tsx)                |
| `sql-formatter`                                                                                                                                                                                                                                                                                                                                                                                  | Formats SQL per dialect.                                                                            | [`sql-formatter.tsx`](../src/components/tools/sql-formatter/sql-formatter.tsx) |
| `regexp-tree`                                                                                                                                                                                                                                                                                                                                                                                    | Parses regular expressions to explain them.                                                         | [`parse.ts`](../src/lib/utils/regex/parse.ts)                                  |
| `change-case`                                                                                                                                                                                                                                                                                                                                                                                    | Converts between camelCase, snake_case and the other styles.                                        | [`case.ts`](../src/lib/utils/text/case.ts)                                     |
| `he`                                                                                                                                                                                                                                                                                                                                                                                             | Encodes and decodes HTML entities.                                                                  | [`entities.ts`](../src/lib/utils/encoding/entities.ts)                         |
| `punycode`                                                                                                                                                                                                                                                                                                                                                                                       | Converts international domain names to Punycode and back.                                           | [`punycode.ts`](../src/lib/utils/encoding/punycode.ts)                         |
| `lz-string`                                                                                                                                                                                                                                                                                                                                                                                      | Compresses the state some tools keep in the URL.                                                    | [`hash.ts`](../src/lib/utils/share/hash.ts)                                    |
| `htmlparser2`                                                                                                                                                                                                                                                                                                                                                                                    | Reads HTML and SVG to convert them to JSX.                                                          | [`html-to-jsx.ts`](../src/lib/utils/text/html-to-jsx.ts)                       |
| `cron-parser`, `cronstrue`                                                                                                                                                                                                                                                                                                                                                                       | Compute the next runs of a cron expression and describe it in words.                                | [`cron.ts`](../src/lib/utils/time/cron.ts)                                     |
| `date-fns`                                                                                                                                                                                                                                                                                                                                                                                       | Date differences and additions, including business days.                                            | [`diff.ts`](../src/lib/utils/time/diff.ts)                                     |
| `culori`                                                                                                                                                                                                                                                                                                                                                                                         | Conversion between colour formats.                                                                  | [`color.ts`](../src/lib/utils/css/color.ts)                                    |
| `semver`                                                                                                                                                                                                                                                                                                                                                                                         | Compares versions and checks semver ranges.                                                         | [`semver.ts`](../src/lib/utils/http/semver.ts)                                 |
| `ua-parser-js`                                                                                                                                                                                                                                                                                                                                                                                   | Identifies browser, system and device in a User-Agent.                                              | [`user-agent.ts`](../src/lib/utils/http/user-agent.ts)                         |
| `@dnd-kit/core`, `@dnd-kit/sortable`, `@dnd-kit/utilities`                                                                                                                                                                                                                                                                                                                                       | Drag and drop of blocks in the regular expression builder.                                          | [`canvas.tsx`](../src/components/tools/regex-builder/canvas.tsx)               |

Some things libraries often solve are handled here by the browser or by our own code: SHA hashes and key generation use Web Crypto, gzip uses `CompressionStream`, Base64 and URLs use the standard APIs, and the workspace store is a module of its own with `useSyncExternalStore`, without a state library.

### External, development only

| Library                                                                                                                                                        | What it does                                                                      | Where to see it                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `vitest`, `@vitest/coverage-v8`, `jsdom`                                                                                                                       | Unit tests, with their coverage and a simulated DOM.                              | [`vitest.config.mts`](../vitest.config.mts)           |
| `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom`, `@testing-library/user-event`                                                   | Render components in tests and act like a user.                                   | [`vitest.setup.ts`](../vitest.setup.ts)               |
| `@playwright/test`, `@axe-core/playwright`                                                                                                                     | End-to-end tests in a real browser, with accessibility checks.                    | [`playwright.config.ts`](../playwright.config.ts)     |
| `@lhci/cli`                                                                                                                                                    | Lighthouse in continuous integration.                                             | [`lighthouserc.json`](../lighthouserc.json)           |
| `prettier`, `prettier-plugin-tailwindcss`, `eslint-config-prettier`                                                                                            | Code formatting, Tailwind class order and ESLint rules that do not clash with it. | [`.prettierrc.json`](../.prettierrc.json)             |
| `sharp`                                                                                                                                                        | Generates the site's PNG icons from the SVG.                                      | [`generate-icons.mjs`](../scripts/generate-icons.mjs) |
| `@types/mdx`, `@types/culori`, `@types/he`, `@types/papaparse`, `@types/punycode`, `@types/qrcode`, `@types/semver`, `@types/spark-md5`, `@types/ua-parser-js` | TypeScript types for libraries that do not include them.                          | [`tsconfig.json`](../tsconfig.json)                   |

## Glossary

- **App Router**: the Next.js routing system based on the `app/` folder.
- **Server component**: a component that runs only on the server or at build time; its code never reaches the browser.
- **Client component**: a file with `"use client"`; it also runs in the browser and can have state and events.
- **Hydration**: the moment React takes the server HTML in the browser and attaches events and state to it.
- **Layout**: a component that wraps every page in its folder.
- **Route parameter**: a variable segment of the URL, defined by a folder in square brackets (`[slug]`).
- **Catch-all route**: a `[...rest]` folder, which collects any number of segments.
- **Static generation**: creating the pages' HTML at build time, with `generateStaticParams`.
- **Proxy**: a function Next.js runs before the requests that match its `matcher`; it used to be called middleware.
- **Metadata**: title, description and SEO tags that Next.js puts in `<head>` from `generateMetadata`.
- **Slug**: the part of the URL that identifies a tool, translated in each language (`json-formatter`).
- **MDX**: Markdown that can contain JavaScript components and exports.
- **Turbopack**: the compiler Next.js uses by default.
- **Web Worker**: code the browser runs in another thread so the page does not freeze.
- **MCP (Model Context Protocol)**: a protocol an AI assistant uses to call external tools.
