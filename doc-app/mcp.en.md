# How the kitforweb MCP server works

This guide follows the code of the kitforweb MCP server: what it receives, how it picks and runs each tool and what it sends back to the assistant. The rest of the application (routes, pages, components) is in [the app flow guide](app-flow.en.md). To install and start the project, see the [README](../README.md).

[Versión en español](mcp.es.md)

## Contents

1. [MCP in a nutshell](#mcp-in-a-nutshell)
2. [Map](#map)
3. [The endpoint](#the-endpoint)
4. [Walkthrough of a request](#walkthrough-of-a-request)
5. [Tools](#tools)
6. [Prompts, resources and instructions](#prompts-resources-and-instructions)
7. [What it shares with the site](#what-it-shares-with-the-site)
8. [Errors and limits](#errors-and-limits)
9. [Testing it](#testing-it)
10. [Step by step: add a parameter to a tool](#step-by-step-add-a-parameter-to-a-tool)
11. [What to edit for each change](#what-to-edit-for-each-change)
12. [Libraries](#libraries)
13. [Glossary](#glossary)

## MCP in a nutshell

**MCP (Model Context Protocol)** is a protocol that lets an AI assistant (Claude, Cursor, VS Code with Copilot…) use external programs. The assistant is the **client**; kitforweb is the **server**.

Messages are **JSON-RPC 2.0**: a JSON object with `method` (what is asked), `params` (the data) and `id` (to pair it with its response). The methods this server uses:

| Method       | What for                                                                                        |
| ------------ | ----------------------------------------------------------------------------------------------- |
| `initialize` | The client introduces itself; the server answers with its name, its icons and its instructions. |
| `tools/list` | The client asks for the list of tools, with their descriptions and parameter schemas.           |
| `tools/call` | The client runs a tool with some arguments and gets the result.                                 |

An MCP server can offer four things. This one uses two:

- **Tools**: functions the model decides to call. Each has a name, a description the model reads to choose it, and a **schema** that says which parameters it accepts. There is one for every tool published on the site.
- **Instructions**: a text the client passes to the model when it connects, with the rules for using the server.
- **Prompts** and **resources**: not used (see [Prompts, resources and instructions](#prompts-resources-and-instructions)).

The **transport** is how messages travel. Here it is **Streamable HTTP**: every message is a `POST` to `https://kitforweb.com/mcp` and the response comes back in the body. The server is **stateless**: it remembers nothing between requests.

## Map

```
src/
├── app/
│   ├── mcp/route.ts             the /mcp endpoint: takes the POST and returns the response
│   └── [locale]/mcp/page.tsx    the /en/mcp page that explains how to install the server
└── mcp/
    ├── server.ts                creates the server, registers the tools and writes every answer
    ├── define.ts                the contract of a tool (defineTool) and shared helpers
    ├── context.ts               the texts of each answer, in the user's language
    ├── messages.ts              the server's own texts, in the four languages
    ├── clients.ts               version, server URL and the setup for each client
    └── tools/
        ├── index.ts             mcpTools: what the server does with each tool id
        ├── json.ts              JSON, JSON Schema, CSV, YAML, XML, .env
        ├── security.ts          JWT, Base64, hashes, passwords, UUID, keys, certificates
        ├── http.ts              URLs, curl, HTTP status codes and headers, User-Agent, meta tags, OpenAPI
        ├── media.ts             SVG, favicon, WebP, QR, Markdown, Mermaid
        ├── text.ts              SQL, text diff, regular expressions, case conversion
        ├── encoding.ts          HTML entities, Unicode, Punycode, number bases, gzip, dates, cron
        ├── dev.ts               CIDR, chmod, semver, Docker, HTML ↔ JSX, SVG ↔ React, playground, keyboard
        └── css.ts               clamp(), type and color scales, units, shadows, curves, gradients, contrast
```

The functions that do the actual work (formatting JSON, converting YAML…) are not here: they live in `src/lib/utils/` and are the same ones the site uses.

## The endpoint

[`route.ts`](../src/app/mcp/route.ts) is a Next.js **Route Handler**: a `route.ts` file inside `app/` that answers HTTP requests instead of rendering a page. Each exported function named after a method (`POST`, `GET`, `OPTIONS`) handles that method. It runs on the server, in Node.js, on every request.

The [`proxy`](../src/proxy.ts) lets `/mcp` through untouched (its `matcher` leaves it out), so the request goes straight to `route.ts`.

| Request                             | Response                                                                                      | Where     |
| ----------------------------------- | --------------------------------------------------------------------------------------------- | --------- |
| `POST /mcp` with a JSON-RPC message | The JSON-RPC response (`200`), with the CORS headers.                                         | `POST`    |
| `POST /mcp` over `MAX_KB` KB        | `413` with JSON-RPC error `-32600`, without creating the server.                              | `POST`    |
| `OPTIONS /mcp` (CORS preflight)     | Empty `204` with the CORS headers.                                                            | `OPTIONS` |
| `GET /mcp` from a browser           | `302` to the MCP page in the language of the `NEXT_LOCALE` cookie or the browser (`/en/mcp`). | `GET`     |
| `GET /mcp` from any other client    | `405` with JSON-RPC error `-32000`: this server only accepts `POST`.                          | `GET`     |

- **No session**: the transport is created with `sessionIdGenerator: undefined`, so there is no `Mcp-Session-Id` header and nothing is kept between requests.
- **JSON response**: `enableJsonResponse: true` makes the response plain JSON instead of an event stream (SSE).
- **Open CORS** (`Access-Control-Allow-Origin: *`) so that clients running in a browser can connect. `Cache-Control: no-store` keeps anyone from caching the responses.
- **Limits**: the body cannot exceed `MAX_KB` KB (in [`define.ts`](../src/mcp/define.ts)); `readBody` reads it whole because `Content-Length` may be missing or wrong. Each tool has `TIMEOUT_MS` to compute (in [`server.ts`](../src/mcp/server.ts)).
- **Links in development**: with `npm run dev`, the server gets the request's origin (`http://localhost:3000`), and the links in its answers lead to the local site instead of the published one.

## Walkthrough of a request

Example: the user asks their assistant to "validate this JSON" in English. The assistant has already connected (`initialize`), read the list of tools (`tools/list`) and picks `json_format`. It sends:

```json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "tools/call",
  "params": { "name": "json_format", "arguments": { "json": "{\"a\":1}", "lang": "en" } }
}
```

| File                                                  | Function            | What it does                                                                                                                                       |
| ----------------------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`route.ts`](../src/app/mcp/route.ts)                 | `POST`, `readBody`  | Reads the body and refuses it when it is over the limit. Works out the origin of the links (only in development).                                  |
| [`server.ts`](../src/mcp/server.ts)                   | `createMcpServer`   | Creates a new `McpServer` with the name, the icons and the instructions, and registers one tool for each one published in `tools`.                 |
| [`route.ts`](../src/app/mcp/route.ts)                 | `POST`              | Connects the server to a sessionless Streamable HTTP transport and hands it the request with `handleRequest`.                                      |
| MCP SDK                                               |                     | Reads the JSON-RPC, finds the `json_format` tool and validates the arguments against its Zod schema. If they do not fit, it answers with an error. |
| [`server.ts`](../src/mcp/server.ts)                   | `registerTool`      | The tool's handler takes `lang` apart from the other arguments.                                                                                    |
| [`context.ts`](../src/mcp/context.ts)                 | `createContext`     | Prepares the texts in English: the server's, the ones of the tool's page and the ones of the parsers' errors.                                      |
| [`server.ts`](../src/mcp/server.ts)                   | `runWithTimeout`    | Runs the tool with a time limit.                                                                                                                   |
| [`json.ts`](../src/mcp/tools/json.ts)                 | `jsonFormat`        | Parses the JSON with `analyzeJson` and formats it with `formatJson`. Returns an `McpOutcome`: valid, the JSON in a block and the link data.        |
| [`server.ts`](../src/mcp/server.ts)                   | `answer`, `toolUrl` | Writes the text: signature, "Valid.", the code block and the link to the page with the content compressed in `#data=…`.                            |
| [`tool-link.ts`](../src/lib/utils/share/tool-link.ts) | `encodeToolLink`    | Compresses the link data (deflate + base64url). If the URL is longer than `MAX_TOOL_LINK` characters, the link opens the empty tool.               |
| [`route.ts`](../src/app/mcp/route.ts)                 | `POST`              | Adds the CORS headers to the transport's response, returns it and closes the server.                                                               |

What the assistant gets (the text, shortened):

````text
`❯▮ kitforweb · json_format`
Valid.
```json
{
  "a": 1
}
```
[Open in kitforweb.com](https://kitforweb.com/en/json-formatter#data=eJw…)
````

The first line is the **signature**: the mark of the logo, the site's name and the tool. It is what clients show while the answer is folded. If the JSON had errors, "Not valid." would replace "Valid.", followed by one line per error with its line and column.

When the link is opened, the tool's page decompresses `#data=…` and starts with that content and those options (the [app flow guide](app-flow.en.md) explains how).

## Tools

Every MCP tool is an object created with `defineTool` in [`define.ts`](../src/mcp/define.ts):

- `description`: when to use it and what it returns. The model reads it to choose.
- `input`: the parameters, as a Zod schema. Each one carries its own description.
- `run(args, context)`: computes and returns an `McpOutcome` with `valid` (when there was something to validate), `lines` (text), `code` (code blocks) and `link` (the state the page will open with).

Rules shared by all of them:

- The name in the MCP is the tool id with underscores (`json-format` → `json_format`), from `mcpToolName` in [`clients.ts`](../src/mcp/clients.ts).
- All of them also accept `lang` (`en`, `es`, `fr`, `pt`), added by `createMcpServer`. It sets the language of the answer and of the linked page.
- All are registered as read-only (`readOnlyHint`): they change nothing outside the answer.
- Only the tools **published** in the registry ([`tools.ts`](../src/config/tools.ts)) are offered. [`index.ts`](../src/mcp/tools/index.ts) has an entry for every id, published or not, and the project does not compile if one is missing.
- Converters have a `to` parameter with the target format; the link carries `direction` so the page opens the same way.
- **Tools that handle secrets never receive them**: they only return their page with its options set (`onPage`), and the user writes the secret in their browser. The same goes for the ones that work with images, which do not fit in a link.

The tables below list every tool, grouped by file. "Page only" means it uses `onPage`.

### JSON, YAML, CSV and XML

| File                                  | Function     | Tool          | What it does                                                                                                 |
| ------------------------------------- | ------------ | ------------- | ------------------------------------------------------------------------------------------------------------ |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonFormat` | `json_format` | Validates the JSON and formats or minifies it, with sorted keys if asked. Errors with line and column.       |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonDiff`   | `json_diff`   | Compares two JSON documents by structure with `diffJson` and lists every path added, removed or changed.     |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonSchema` | `json_schema` | Depending on `action`: validates data against a schema, generates a schema or converts it to Zod or OpenAPI. |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonMock`   | `json_mock`   | Generates test records shaped like a sample JSON; the same `seed` gives the same data.                       |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonToTs`   | `json_to_ts`  | JSON → TypeScript types with `jsonToTypes`, or TypeScript → sample JSON with `tsToJson`.                     |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonCsv`    | `json_csv`    | JSON ↔ CSV; nested objects become columns such as `address.city`.                                            |
| [`json.ts`](../src/mcp/tools/json.ts) | `envJson`    | `env_json`    | Page only: a `.env` holds secrets. Opens the converter in the direction and with the options asked for.      |
| [`json.ts`](../src/mcp/tools/json.ts) | `jsonYaml`   | `json_yaml`   | JSON ↔ YAML, validating the input.                                                                           |
| [`json.ts`](../src/mcp/tools/json.ts) | `xmlFormat`  | `xml_format`  | Validates the XML and formats or minifies it.                                                                |
| [`json.ts`](../src/mcp/tools/json.ts) | `xmlJson`    | `xml_json`    | XML ↔ JSON, with a configurable attribute prefix.                                                            |

### Security

| File                                          | Function            | Tool                 | What it does                                                                                 |
| --------------------------------------------- | ------------------- | -------------------- | -------------------------------------------------------------------------------------------- |
| [`security.ts`](../src/mcp/tools/security.ts) | `jwtDecoder`        | `jwt_decoder`        | Page only: the user pastes the token there.                                                  |
| [`security.ts`](../src/mcp/tools/security.ts) | `jwtGenerator`      | `jwt_generator`      | Page only, with the algorithm, the expiry and the `kid` already set.                         |
| [`security.ts`](../src/mcp/tools/security.ts) | `base64`            | `base64`             | Encodes or decodes text as Base64. If decoding gives binary data, it says its type.          |
| [`security.ts`](../src/mcp/tools/security.ts) | `hash`              | `hash`               | Page only.                                                                                   |
| [`security.ts`](../src/mcp/tools/security.ts) | `hmac`              | `hmac`               | Page only, with the algorithm and the key encoding.                                          |
| [`security.ts`](../src/mcp/tools/security.ts) | `bcrypt`            | `bcrypt`             | Page only, with the cost.                                                                    |
| [`security.ts`](../src/mcp/tools/security.ts) | `passwordGenerator` | `password_generator` | Page only: the passwords are generated in the browser and never go through the conversation. |
| [`security.ts`](../src/mcp/tools/security.ts) | `uuid`              | `uuid`               | Generates v4 or v7 UUIDs, or validates one and tells its version, variant and date.          |
| [`security.ts`](../src/mcp/tools/security.ts) | `keypair`           | `keypair`            | Page only, with the key type and the curve or size.                                          |
| [`security.ts`](../src/mcp/tools/security.ts) | `x509`              | `x509`               | Page only: the user pastes the certificate there.                                            |

### HTTP and web

| File                                  | Function        | Tool             | What it does                                                                                               |
| ------------------------------------- | --------------- | ---------------- | ---------------------------------------------------------------------------------------------------------- |
| [`http.ts`](../src/mcp/tools/http.ts) | `urlEncode`     | `url_encode`     | Decodes, or encodes in the three usual variants (`encodeURIComponent`, `encodeURI`, form).                 |
| [`http.ts`](../src/mcp/tools/http.ts) | `urlParams`     | `url_params`     | Splits a URL into protocol, host, path, decoded parameters and fragment.                                   |
| [`http.ts`](../src/mcp/tools/http.ts) | `curlToFetch`   | `curl_to_fetch`  | curl → fetch, axios or Angular HttpClient with `parseCurl`, or JavaScript → curl with `jsToCurl`.          |
| [`http.ts`](../src/mcp/tools/http.ts) | `httpStatus`    | `http_status`    | Looks up HTTP status codes by number or name and explains each one.                                        |
| [`http.ts`](../src/mcp/tools/http.ts) | `httpHeaders`   | `http_headers`   | Analyzes response headers with `analyzeHeaders`: security, CORS, cookies and cache, with their severity.   |
| [`http.ts`](../src/mcp/tools/http.ts) | `userAgent`     | `user_agent`     | Reads a User-Agent: browser, engine, system, device and whether it is a bot.                               |
| [`http.ts`](../src/mcp/tools/http.ts) | `metaTags`      | `meta_tags`      | Generates the meta tags (Open Graph and Twitter included) and warns when the title or description is long. |
| [`http.ts`](../src/mcp/tools/http.ts) | `openapiViewer` | `openapi_viewer` | Validates an OpenAPI or Swagger document and lists its operations and problems.                            |

### Images and documents

| File                                    | Function      | Tool           | What it does                                                                                                      |
| --------------------------------------- | ------------- | -------------- | ----------------------------------------------------------------------------------------------------------------- |
| [`media.ts`](../src/mcp/tools/media.ts) | `svgOptimize` | `svg_optimize` | Optimizes the SVG with SVGO and gives the bytes before and after.                                                 |
| [`media.ts`](../src/mcp/tools/media.ts) | `favicon`     | `favicon`      | Page only: the image is opened there.                                                                             |
| [`media.ts`](../src/mcp/tools/media.ts) | `webp`        | `webp`         | Page only, with the quality and the maximum width.                                                                |
| [`media.ts`](../src/mcp/tools/media.ts) | `qr`          | `qr`           | Checks that the text fits in a QR code. For Wi-Fi or a contact it opens the filled page; never with the password. |
| [`media.ts`](../src/mcp/tools/media.ts) | `markdown`    | `markdown`     | Returns the statistics and the outline; with `table_of_contents`, the document with the index inside.             |
| [`media.ts`](../src/mcp/tools/media.ts) | `mermaid`     | `mermaid`      | Validates the diagram with `parseMermaid` and gives its type. It does not draw it: the page does.                 |

### Text, SQL and regular expressions

| File                                  | Function        | Tool             | What it does                                                                                                           |
| ------------------------------------- | --------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [`text.ts`](../src/mcp/tools/text.ts) | `sqlFormatter`  | `sql_formatter`  | Validates and formats the SQL for a dialect, or minifies it.                                                           |
| [`text.ts`](../src/mcp/tools/text.ts) | `sqlEr`         | `sql_er`         | Reads the `CREATE TABLE` statements with `parseSchema` and returns the entity-relationship diagram in Mermaid.         |
| [`text.ts`](../src/mcp/tools/text.ts) | `textDiff`      | `text_diff`      | Compares two texts line by line and returns a unified patch.                                                           |
| [`text.ts`](../src/mcp/tools/text.ts) | `regexTester`   | `regex_tester`   | Tests the expression against every line with `runRegexTest` (✓ / ✗ and what it captured) and explains it part by part. |
| [`text.ts`](../src/mcp/tools/text.ts) | `regexBuilder`  | `regex_builder`  | Validates the expression and exports it to another language or library.                                                |
| [`text.ts`](../src/mcp/tools/text.ts) | `regexLibrary`  | `regex_library`  | Returns a tested expression for a common format, with examples that match and that do not.                             |
| [`text.ts`](../src/mcp/tools/text.ts) | `caseConverter` | `case_converter` | Converts to camelCase, snake_case, kebab-case… and tells which style the input was in.                                 |

### Encoding, dates and time

| File                                          | Function       | Tool            | What it does                                                                          |
| --------------------------------------------- | -------------- | --------------- | ------------------------------------------------------------------------------------- |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `htmlEntities` | `html_entities` | Encodes or decodes HTML entities.                                                     |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `unicode`      | `unicode`       | Inspects every character: code point, category and UTF-8 bytes; finds invisible ones. |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `punycode`     | `punycode`      | Converts internationalized domains between Unicode and ASCII (`xn--`).                |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `numberBase`   | `number_base`   | Converts integers between bases, or a text to its UTF-8 bytes and back.               |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `gzip`         | `gzip`          | Compresses text with gzip or deflate into Base64, or decompresses it.                 |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `timestamp`    | `timestamp`     | Converts a Unix timestamp or a date into every usual format.                          |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `timezones`    | `timezones`     | Moves a date and time from one time zone to others.                                   |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `dateDiff`     | `date_diff`     | Calculates the time between two dates, or adds time to a date or subtracts it.        |
| [`encoding.ts`](../src/mcp/tools/encoding.ts) | `cron`         | `cron`          | Validates a cron expression, describes it in words and lists its next runs.           |

### Development and infrastructure

| File                                | Function         | Tool             | What it does                                                                                            |
| ----------------------------------- | ---------------- | ---------------- | ------------------------------------------------------------------------------------------------------- |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `cidr`           | `cidr`           | Calculates an IPv4 or IPv6 network, checks whether an address belongs to it and splits it into subnets. |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `chmod`          | `chmod`          | Converts Unix permissions between octal and symbolic and warns about unsafe ones.                       |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `semver`         | `semver`         | Checks whether a version satisfies an npm range, and sorts versions.                                    |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `dockerCompose`  | `docker_compose` | `docker run` ↔ Docker Compose, with the line of the error when there is one.                            |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `htmlToJsxTool`  | `html_to_jsx`    | HTML ↔ JSX.                                                                                             |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `svgToReactTool` | `svg_to_react`   | SVG ↔ React component.                                                                                  |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `playground`     | `playground`     | Opens HTML, CSS and JavaScript in the playground, which runs them in an isolated preview.               |
| [`dev.ts`](../src/mcp/tools/dev.ts) | `keyboard`       | `keyboard`       | Page only: the user presses the keys there.                                                             |

### CSS

| File                                | Function         | Tool              | What it does                                                                   |
| ----------------------------------- | ---------------- | ----------------- | ------------------------------------------------------------------------------ |
| [`css.ts`](../src/mcp/tools/css.ts) | `cssClamp`       | `css_clamp`       | Calculates a fluid `clamp()` between two sizes and two viewport widths.        |
| [`css.ts`](../src/mcp/tools/css.ts) | `typeScale`      | `type_scale`      | Generates a fluid type scale, as CSS variables or a Tailwind theme.            |
| [`css.ts`](../src/mcp/tools/css.ts) | `pxRem`          | `px_rem`          | Converts the lengths of a CSS code between px, rem and em.                     |
| [`css.ts`](../src/mcp/tools/css.ts) | `boxShadow`      | `box_shadow`      | Validates a `box-shadow`, returns it normalized and opens the visual editor.   |
| [`css.ts`](../src/mcp/tools/css.ts) | `cubicBezier`    | `cubic_bezier`    | The same with a `cubic-bezier()` curve.                                        |
| [`css.ts`](../src/mcp/tools/css.ts) | `gradient`       | `gradient`        | The same with a linear, radial or conic gradient.                              |
| [`css.ts`](../src/mcp/tools/css.ts) | `colorConverter` | `color_converter` | Converts a color to hex, RGB, HSL and OKLCH, with its name or the closest one. |
| [`css.ts`](../src/mcp/tools/css.ts) | `colorScale`     | `color_scale`     | Generates a color scale from 50 to 950 from one color.                         |
| [`css.ts`](../src/mcp/tools/css.ts) | `contrast`       | `contrast`        | Checks the contrast between text and background against WCAG AA and AAA.       |

## Prompts, resources and instructions

- **Instructions**: `INSTRUCTIONS`, in [`server.ts`](../src/mcp/server.ts), is sent in the answer to `initialize`. In short: what kitforweb is; use its tools instead of working things out by hand; send the content exactly as the user has it, without fixing it; how `to` works in converters; never send secrets (the tools that use them only return their page); pass `lang` with the user's language; copy the link as it comes; and ask before changing a file of the user's project with a result.
- **Server information**: name, version (`MCP_VERSION` in [`clients.ts`](../src/mcp/clients.ts)), website and icons (the favicon in its three formats), in `createMcpServer`.
- **Prompts and resources**: none are registered. `prompts/list` or `resources/list` answer with JSON-RPC error `-32601` (method not found), which is what the SDK does when none are registered.

## What it shares with the site

| What              | How                                                                                                                                                                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The computing     | Each tool imports the same functions from `src/lib/utils/` that its page uses: the MCP's result and the site's match.                                                                                                                            |
| The list of tools | `createMcpServer` loops over `tools` from [`tools.ts`](../src/config/tools.ts): publishing a tool on the site adds it to the MCP.                                                                                                                |
| The texts         | [`context.ts`](../src/mcp/context.ts) uses the messages of each tool's page and the site's error messages. [`messages.ts`](../src/mcp/messages.ts) only has what no page has.                                                                    |
| The links         | `toolUrl` builds the URL with `toolPath` (the slug of each language) and `encodeToolLink`, the same format as the Share button. The page reads it with `toolLink.receive` in [`tool-workspace.tsx`](../src/components/tools/tool-workspace.tsx). |
| The field names   | `link` uses the names of each page's `useToolInput` and `useToolOption` fields (`main`, `mode`, `indent`…): if they do not match, the page ignores that value.                                                                                   |
| The install page  | [`page.tsx`](../src/app/[locale]/mcp/page.tsx) shows `MCP_URL`, the setup for each client (`MCP_CLIENTS`) and the list of tools with their MCP names.                                                                                            |

## Errors and limits

| What happens                                                          | What it answers                                                                                                        | Where                                                   |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| The body is over `MAX_KB` KB                                          | HTTP `413`, error `-32600` "Request too large".                                                                        | `POST` in [`route.ts`](../src/app/mcp/route.ts)         |
| The body is not JSON                                                  | HTTP `400`, error `-32700` "Parse error".                                                                              | SDK (transport)                                         |
| The client does not accept `application/json` and `text/event-stream` | HTTP `406`, error `-32000` "Not Acceptable".                                                                           | SDK (transport)                                         |
| A `GET` that does not come from a browser                             | HTTP `405`, error `-32000`.                                                                                            | `GET` in [`route.ts`](../src/app/mcp/route.ts)          |
| A method that does not exist (`prompts/list`)                         | Error `-32601` "Method not found".                                                                                     | SDK                                                     |
| A tool that does not exist                                            | A result with `isError: true` and the text "MCP error -32602: Tool … not found".                                       | SDK                                                     |
| Arguments that do not fit the schema                                  | A result with `isError: true` and Zod's validation error (for example, `count` above 100).                             | SDK                                                     |
| A text over the maximum of `text()`                                   | Same as above: the schema limits every text to `MAX_KB` thousand characters.                                           | `text` in [`define.ts`](../src/mcp/define.ts)           |
| The tool takes longer than `TIMEOUT_MS`                               | `isError: true`, the "timeout" message (a regular expression with catastrophic backtracking) and the link to the page. | `runWithTimeout` in [`server.ts`](../src/mcp/server.ts) |
| The tool throws an error                                              | `isError: true`, "The content could not be processed…" with the reason, and the link to the empty page.                | `registerTool` in [`server.ts`](../src/mcp/server.ts)   |
| The link is longer than `MAX_TOOL_LINK` characters                    | A normal answer, with a notice and the link to the empty tool (the user pastes the content there).                     | `toolUrl` in [`server.ts`](../src/mcp/server.ts)        |
| The input is not valid (malformed JSON…)                              | A normal answer (not a server error): "Not valid." and one line per error.                                             | Each tool                                               |

`runWithTimeout` uses `runInNewContext` from `node:vm` only to be able to stop the computation: V8 can only interrupt code started through `vm`. It is not a sandbox and it runs none of the user's code.

## Testing it

**Tests** (with Vitest, from PowerShell: `npx vitest run src/mcp src/app/mcp`):

| File                                              | What it checks                                                                                                                                                   |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`route.test.ts`](../src/app/mcp/route.test.ts)   | The endpoint: sessionless answer with CORS, local links in development, the size limit, `OPTIONS` and the browser redirect.                                      |
| [`server.test.ts`](../src/mcp/server.test.ts)     | The server with a real SDK client in memory: only the published tools, the signature, the languages, the link, the time limit and the errors.                    |
| [`tools.test.ts`](../src/mcp/tools/tools.test.ts) | Every tool on its own, with its arguments passed through its schema. It fails if a tool has no case at all, and checks that the secret ones do not take secrets. |

**Connect it locally**: with `npm run dev` running, add the server to Claude Code with

```bash
claude mcp add --transport http kitforweb-local http://localhost:3000/mcp
```

The links in the answers will lead to `http://localhost:3000`.

**One tool by hand**, with curl (both `accept` types are required):

```bash
curl -s http://localhost:3000/mcp \
  -H "content-type: application/json" \
  -H "accept: application/json, text/event-stream" \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"json_format","arguments":{"json":"{\"a\":1}","lang":"en"}}}'
```

With `"method":"tools/list"` and no `params` you get the list of tools with their schemas.

## Step by step: add a parameter to a tool

The most common change is making the MCP open the page with an option the site already has. Example: the text diff page has the "Only changes" switch (`onlyChanges` in `useToolOption`), but `text_diff` does not offer it. These steps were checked in a copy of the project: it compiles and the MCP tests pass.

1. **The parameter and its link**, in [`text.ts`](../src/mcp/tools/text.ts). Add the parameter to `input` and pass it to `link` with the name of the page's field:

   ```ts
   export const textDiff = defineTool({
     description: "Compare two texts or versions of a file line by line. Returns a unified patch.",
     input: {
       left: text("Original text."),
       right: text("Modified text."),
       ignore_whitespace: flag("Ignore changes in spaces."),
       ignore_case: flag("Ignore upper and lower case."),
       only_changes: flag("The page shows only the changed lines and three lines around them."),
     },
     run(
       {
         left,
         right,
         ignore_whitespace: ignoreWhitespace = false,
         ignore_case: ignoreCase = false,
         only_changes: onlyChanges = false,
       },
       { t, page },
     ) {
       const link = { main: left, right, ignoreWhitespace, ignoreCase, onlyChanges };
       // … the rest stays the same
   ```

2. **A test case**, in the `cases` array of [`tools.test.ts`](../src/mcp/tools/tools.test.ts):

   ```ts
   ["text-diff", { left: "a", right: "b", only_changes: true }, undefined, "1 line added", { onlyChanges: true }],
   ```

3. **Check it**: `npx vitest run src/mcp` and `npm run typecheck`. To see it for real, call `text_diff` with `"only_changes": true` (with curl, as in [Testing it](#testing-it)) and open the link: the page starts with "Only changes" on.

**Why that is enough.** The SDK reads the `input` schema to validate the arguments and to describe the parameter in `tools/list`, so the assistant sees it with nothing else to change. `answer` compresses `link` into the URL, and the page applies every field whose name matches one of its `useToolOption`. Parameters are in English with underscores (`only_changes`), like the rest; `link` fields use the page's exact names.

## What to edit for each change

| I want to…                                               | File                                                                                                                                           |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Change what a tool does or returns                       | Its file in [`src/mcp/tools/`](../src/mcp/tools/)                                                                                              |
| Add the MCP tool for a new site tool                     | Its file in [`src/mcp/tools/`](../src/mcp/tools/) and [`index.ts`](../src/mcp/tools/index.ts) (step 6 of the [app flow guide](app-flow.en.md)) |
| Offer a tool or stop offering it                         | Publish or hide it in [`tools.ts`](../src/config/tools.ts); the MCP follows the registry                                                       |
| Change one of the answers' own texts                     | [`messages.ts`](../src/mcp/messages.ts), in the four languages                                                                                 |
| Change the instructions, the signature or the time limit | [`server.ts`](../src/mcp/server.ts)                                                                                                            |
| Change the size limit                                    | `MAX_KB` in [`define.ts`](../src/mcp/define.ts)                                                                                                |
| Change CORS or the browser redirect                      | [`route.ts`](../src/app/mcp/route.ts)                                                                                                          |
| Change the version or how it is installed in each client | [`clients.ts`](../src/mcp/clients.ts)                                                                                                          |
| Change the page that explains the MCP                    | [`page.tsx`](../src/app/[locale]/mcp/page.tsx) and the `mcp` namespace of the messages                                                         |

## Libraries

| Library                     | What it does                                                                                                                        | Where to see it                                                            |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `@modelcontextprotocol/sdk` | The protocol: `McpServer` registers the tools and answers each method; the Streamable HTTP transport reads and writes the requests. | [`server.ts`](../src/mcp/server.ts), [`route.ts`](../src/app/mcp/route.ts) |
| `zod`                       | Each tool's schema: it validates the arguments, and the SDK turns it into the JSON Schema the assistant sees.                       | [`define.ts`](../src/mcp/define.ts)                                        |
| `next-intl`                 | `createTranslator` prepares the texts of each answer in the user's language, outside React.                                         | [`context.ts`](../src/mcp/context.ts)                                      |
| `mermaid`, `dompurify`      | Validate Mermaid diagrams; DOMPurify is replaced by an empty stand-in because there is no DOM on the server and nothing is drawn.   | [`media.ts`](../src/mcp/tools/media.ts)                                    |
| `node:vm`                   | A Node.js module: `runInNewContext` makes it possible to stop a tool that runs past the time limit.                                 | [`server.ts`](../src/mcp/server.ts)                                        |

The other libraries that reach the MCP (SVGO, the SQL formatter, YAML, quicktype…) do so through the functions in `src/lib/utils/`; they are in the libraries section of the [app flow guide](app-flow.en.md).

## Glossary

- **MCP (Model Context Protocol)**: a protocol that lets an AI assistant use external tools.
- **MCP client**: the assistant's program that connects to the server (Claude, Cursor, VS Code…).
- **JSON-RPC 2.0**: the message format: `method`, `params` and `id` in the request; `result` or `error` in the response.
- **Tool**: a server function with a name, a description and a schema that the model can call.
- **Input schema**: the description of a tool's parameters. Here it is written with Zod and travels as JSON Schema.
- **Instructions**: a text the server sends on connection to tell the model how to use it.
- **Streamable HTTP**: an MCP transport in which every message is an HTTP `POST`.
- **Stateless**: the server keeps nothing between requests; each one creates its own server.
- **CORS**: headers that let a page from another domain call the endpoint from the browser.
- **`isError`**: the flag of a tool result that failed; the assistant reads it as an error, not as an answer.
- **Route Handler**: a Next.js `route.ts` file that answers HTTP requests instead of rendering a page.
- **Signature**: the first line of every answer, with the kitforweb mark and the tool's name.
