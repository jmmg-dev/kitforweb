<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="docs/brand/logo-light.svg">
    <img alt="kitforweb" src="docs/brand/logo-light.svg" width="320">
  </picture>
</h1>

**The definitive toolkit for developers.** Format, validate, convert and generate code, data and images in your browser, at [kitforweb.com](https://kitforweb.com).

- **Privacy.** The privacy of your information is 100% secure: every tool runs on your machine, in the browser.
- **One interface for every tool.** An IDE-style workspace with tabs, an explorer, a command palette (Ctrl+K), favorites and light and dark themes. You enter the input and the result updates in real time.
- **Smart detector.** Paste or drop content on the home page: it identifies the format (JSON, JWT, SQL, Mermaid, cURL…) and opens the right tool.
- **Four languages.** English, Spanish, French and Portuguese, with their own URLs and SEO content.
- **Shareable views and an MCP server.** A link reproduces what you see in a tool, and AI assistants can use the same tools through MCP.

![The JSON Formatter in kitforweb, with the tool list on the left and the input and the formatted result side by side](docs/brand/screenshot.png)

Created by **Juan Manuel Muñoz González**, Solution Architect · [jmmg.dev](https://jmmg.dev) · [LinkedIn](https://www.linkedin.com/in/juan-manuel-muñoz-gonzález). If the project is useful to you, you can support it on [Ko-fi](https://ko-fi.com/jmmgdev). To report a bug or suggest a tool, open an [issue](https://github.com/jmmg-dev/kitforweb/issues).

## Tools

The share column says whether the tool has the Share button (see [Sharing a view](#sharing-a-view)). 🔒 marks the tools that handle secrets: they never store their input, never open with content from a link and the MCP server sends them no data.

**JSON, XML and YAML**

| Tool                                                                     | What it does                                                                              | Share |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ----- |
| [JSON Formatter](https://kitforweb.com/en/json-formatter)                | Format, minify and validate JSON, with every error located.                               | ✓     |
| [JSON Diff](https://kitforweb.com/en/json-diff)                          | Compare two JSON documents and list the differences by path.                              | ✓     |
| [JSON Schema Validator](https://kitforweb.com/en/json-schema-validator)  | Validate a JSON document against a JSON Schema and identify which field breaks each rule. | ✓     |
| [JSON Mock Generator](https://kitforweb.com/en/json-mock-data-generator) | Generate synthetic records with the same structure as your JSON.                          | ✓     |
| [JSON ↔ TypeScript](https://kitforweb.com/en/json-to-typescript)         | Generate TypeScript types from a JSON sample, or a sample JSON from types.                | ✓     |
| [JSON ↔ CSV](https://kitforweb.com/en/json-to-csv)                       | Convert a JSON array to CSV and back, flattening nested objects.                          | ✓     |
| [JSON ↔ YAML](https://kitforweb.com/en/json-to-yaml)                     | Convert JSON to YAML and back, with syntax errors located.                                | ✓     |
| [XML Formatter](https://kitforweb.com/en/xml-formatter)                  | Format, minify and validate XML, with every error located.                                | ✓     |
| [XML ↔ JSON](https://kitforweb.com/en/xml-to-json)                       | Convert XML to JSON and back, keeping the attributes.                                     | ✓     |

**Security and tokens**

| Tool                                                              | What it does                                                                 | Share |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------- | ----- |
| [JWT Decoder](https://kitforweb.com/en/jwt-decoder)               | Decode a JWT, check its validity period and verify its signature.            | 🔒    |
| [JWT Generator](https://kitforweb.com/en/jwt-generator)           | Create and sign test JWTs with HS256, RS256, ES256 and other algorithms.     | 🔒    |
| [Base64](https://kitforweb.com/en/base64-encode-decode)           | Encode and decode text and files in Base64 and Base64URL.                    | ✓     |
| [Hash](https://kitforweb.com/en/hash-generator)                   | Calculate the MD5, SHA-1, SHA-256, SHA-384 and SHA-512 of a text or file.    | 🔒    |
| [Bcrypt](https://kitforweb.com/en/bcrypt-generator)               | Generate the bcrypt hash of a password and verify a password against a hash. | 🔒    |
| [Password generator](https://kitforweb.com/en/password-generator) | Generate random passwords and secrets for .env files, with their entropy.    | 🔒    |
| [UUID](https://kitforweb.com/en/uuid-generator)                   | Generate UUID v4 and v7 in bulk, and identify the version of any UUID.       | —     |

**URL, HTTP & SEO**

| Tool                                                            | What it does                                                                         | Share |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ----- |
| [URL Encode](https://kitforweb.com/en/url-encode-decode)        | Encode and decode text for URLs with encodeURIComponent, encodeURI or form encoding. | ✓     |
| [URL Parameters](https://kitforweb.com/en/url-parser)           | Parse a URL, decode its parameters, edit them and rebuild it.                        | ✓     |
| [cURL → fetch](https://kitforweb.com/en/curl-to-fetch)          | Convert a cURL command into fetch, axios or Angular HttpClient code.                 | ✓     |
| [HTTP status codes](https://kitforweb.com/en/http-status-codes) | Reference of HTTP status codes, with their meaning and when to use them.             | —     |
| [HTTP headers](https://kitforweb.com/en/http-headers-analyzer)  | Explain the headers of a response and detect security gaps (CSP, HSTS…).             | ✓     |
| [Meta tags](https://kitforweb.com/en/meta-tags-generator)       | Preview a page in Google, LinkedIn, X and WhatsApp and generate its meta tags.       | ✓     |

**Images**

| Tool                                                            | What it does                                                                   | Share |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------ | ----- |
| [SVG Optimizer](https://kitforweb.com/en/svg-optimizer)         | Reduce the size of an SVG with SVGO and compare the result with the original.  | ✓     |
| [Favicon Generator](https://kitforweb.com/en/favicon-generator) | Generate favicon.ico, the Apple and PWA icons, the manifest and the link tags. | —     |
| [WebP Converter](https://kitforweb.com/en/webp-converter)       | Convert images to WebP with adjustable quality and compare the resulting size. | —     |
| [QR Code Generator](https://kitforweb.com/en/qr-code-generator) | Generate QR codes for text, URLs, WiFi or contacts, with colors and a logo.    | ✓     |

**Editors**

| Tool                                                        | What it does                                                                 | Share |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------- | ----- |
| [Markdown Editor](https://kitforweb.com/en/markdown-editor) | Edit Markdown with a GitHub-style preview, Mermaid diagrams and HTML export. | ✓     |
| [Mermaid Editor](https://kitforweb.com/en/mermaid-editor)   | Edit Mermaid diagrams in real time, with zoom, templates and SVG/PNG export. | ✓     |

**SQL**

| Tool                                                           | What it does                                                                  | Share |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----- |
| [SQL Formatter](https://kitforweb.com/en/sql-formatter)        | Format SQL queries according to their dialect, or compact them into one line. | ✓     |
| [SQL → ER diagram](https://kitforweb.com/en/sql-to-er-diagram) | Generate the entity-relationship diagram from CREATE TABLE statements.        | ✓     |

**Other**

| Tool                                                                   | What it does                                                                                     | Share |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----- |
| [Text Diff](https://kitforweb.com/en/text-diff)                        | Compare two texts or code snippets, with the differences by line and by word.                    | ✓     |
| [Regex Tester](https://kitforweb.com/en/regex-tester)                  | Evaluate a regular expression against several test cases, with matches, groups and explanation.  | ✓     |
| [docker run → Compose](https://kitforweb.com/en/docker-run-to-compose) | Convert docker run commands into a docker-compose.yml and back.                                  | ✓     |
| [Case Converter](https://kitforweb.com/en/case-converter)              | Convert identifiers between camelCase, snake_case, kebab-case, PascalCase and other conventions. | ✓     |

## Sharing a view

The **Share** button, at the end of the action bar, copies a link that opens the tool exactly as you see it: the content and the options (indentation, dialect, direction of a conversion…). Send it to a colleague and they get the same view. The copy buttons copy the code; Share copies the whole view.

- The data travels compressed (deflate + base64url) in the URL fragment (`#data=…`), which the browser never sends to the server.
- Only content and options travel, not the state of the interface (filters, expanded nodes).
- What does not fit in a link is left out and the site says so: a file loaded in Base64 must be removed before sharing, and the QR logo and the WiFi password are not included.
- Links are limited to 8,000 characters. Above that, the site warns and copies nothing.
- The tools that handle secrets, the image tools (WebP, Favicon), UUID and HTTP status codes have no Share button.

## MCP server

kitforweb is also a [Model Context Protocol](https://modelcontextprotocol.io) server, so an AI assistant can validate, format, convert and generate content with the same code the site uses. Every answer includes a link that opens the tool with the content loaded, in the same format as the Share button.

It is a remote server at `https://kitforweb.com/mcp` (Streamable HTTP, no account and no authentication). Full guide: [kitforweb.com/en/mcp](https://kitforweb.com/en/mcp).

| Client                   | Setup                                                                                                          |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| Claude Code              | `claude mcp add --transport http kitforweb https://kitforweb.com/mcp`                                          |
| Claude (web and desktop) | Settings → Connectors → add a custom connector with `https://kitforweb.com/mcp`                                |
| Cursor                   | `{ "mcpServers": { "kitforweb": { "url": "https://kitforweb.com/mcp" } } }` in `mcp.json`                      |
| VS Code                  | `{ "servers": { "kitforweb": { "type": "http", "url": "https://kitforweb.com/mcp" } } }` in `.vscode/mcp.json` |

- It offers the tools published on the site, and answers in the user's language.
- Unlike the site, what the assistant sends is processed on the kitforweb server, which does not store or log it.
- The tools that handle secrets (JWT, hash, bcrypt, passwords) receive no data: they return the page with its options set, and the user enters the content in the browser. Favicon and WebP return the page, because an image does not fit in a URL.

## What the site stores

The site remembers your theme, open tabs, favorites, settings and the last input of each tool in the localStorage of your browser. Inputs can be turned off in Settings, and the tools that handle secrets never store them. Settings → _Delete all local data_ removes it all.

## Tech stack

| Area           | Technology                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------- |
| Framework      | [Next.js](https://nextjs.org) 16 (App Router, static generation) and React 19, in strict TypeScript |
| UI             | Tailwind CSS 4, Radix UI (shadcn/ui), Lucide icons, JetBrains Mono                                  |
| Editor         | CodeMirror 6                                                                                        |
| i18n and SEO   | next-intl, MDX content per tool and language, JSON-LD, sitemap and `llms.txt`                       |
| MCP            | `@modelcontextprotocol/sdk` in a Next.js route handler, with zod schemas                            |
| Tool libraries | mermaid, sql-formatter, svgo, quicktype-core, ajv, jose, yaml, fast-xml-parser, qrcode, faker…      |
| Quality        | Vitest with Testing Library, Playwright with axe, Lighthouse CI, ESLint and Prettier                |

The tools load on demand: each page only downloads the code of its own tool.

## Getting started

Requires Node.js 20.9 or later.

```bash
npm install
npm run dev          # http://localhost:3000 → redirects to /en, /es, /fr or /pt based on Accept-Language
```

| Script                                                  | What it does                                                                                  |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `npm run build` / `npm start`                           | Production build (SSG) and server                                                             |
| `npm run lint` / `npm run typecheck` / `npm run format` | ESLint, strict TypeScript, Prettier                                                           |
| `npm test`                                              | Vitest (pure functions in `src/lib/utils`, detectors, i18n messages)                          |
| `npm run test:e2e`                                      | Playwright against the production build (run `npm run build` first)                           |
| `npm run lhci`                                          | Lighthouse CI with the thresholds in `lighthouserc.json`                                      |
| `npm run generate:icons`                                | Favicons, PWA icons, README logos and GitHub images, from the SVG sources in `assets/images/` |

## Structure

For a walkthrough of how the code fits together (routes, layouts, how a tool page is built), read the app flow guide: [English](./doc-app/app-flow.en.md) · [Español](./doc-app/app-flow.es.md).

For how the MCP server works (the endpoint, each tool, errors and limits), read the MCP guide: [English](./doc-app/mcp.en.md) · [Español](./doc-app/mcp.es.md).

```
src/
├── app/[locale]/            IDE layout, Home, [slug] (tools), about, OG images
├── app/sitemap.ts, robots.ts, llms.txt/route.ts, global-not-found.tsx
├── components/layout/       ActivityBar, Explorer, TabBar, StatusBar, CommandPalette, Settings
├── components/shared/       ToolShell, CodeEditor (CodeMirror 6), SplitPane, CopyButton, FileDrop, DonateButton
├── components/tools/<id>/   one folder per tool
├── config/site.ts           name, domain, links, Ko-fi (the only place they are defined)
├── config/tools.ts          tool registry
├── config/tool-loaders.ts   lazy import of each tool (client code only)
├── content/<id>/<locale>.mdx  SEO content (exports `faq` for the FAQPage JSON-LD)
├── i18n/                    routing, request and en/es/fr/pt messages
├── lib/utils/               pure functions, no React
└── proxy.ts                 locale redirect, only on "/"
```

## License

[MIT](./LICENSE) © 2027 Juan Manuel Muñoz González. The code can be reused freely, keeping the copyright notice. The kitforweb name and logo identify this project and are not part of the license.
