import type { ToolId } from "@/config/tools";
import type { McpTool } from "../define";
import * as css from "./css";
import * as dev from "./dev";
import * as encoding from "./encoding";
import * as http from "./http";
import * as json from "./json";
import * as media from "./media";
import * as security from "./security";
import * as text from "./text";

/**
 * What the MCP server does with each tool of the site. Every ToolId needs an entry, or the project
 * does not compile; the server offers only the tools published in the registry (config/tools.ts),
 * so releasing one there adds it to the MCP too.
 */
export const mcpTools: Record<ToolId, McpTool> = {
  "json-format": json.jsonFormat,
  "json-diff": json.jsonDiff,
  "json-schema": json.jsonSchema,
  "json-mock": json.jsonMock,
  "json-to-ts": json.jsonToTs,
  "json-csv": json.jsonCsv,
  "env-json": json.envJson,
  "json-yaml": json.jsonYaml,
  "xml-format": json.xmlFormat,
  "xml-json": json.xmlJson,
  "jwt-decoder": security.jwtDecoder,
  "jwt-generator": security.jwtGenerator,
  base64: security.base64,
  hash: security.hash,
  hmac: security.hmac,
  bcrypt: security.bcrypt,
  "password-generator": security.passwordGenerator,
  uuid: security.uuid,
  keypair: security.keypair,
  x509: security.x509,
  "url-encode": http.urlEncode,
  "url-params": http.urlParams,
  "curl-to-fetch": http.curlToFetch,
  "http-status": http.httpStatus,
  "http-headers": http.httpHeaders,
  "user-agent": http.userAgent,
  "meta-tags": http.metaTags,
  "openapi-viewer": http.openapiViewer,
  "svg-optimize": media.svgOptimize,
  favicon: media.favicon,
  webp: media.webp,
  qr: media.qr,
  markdown: media.markdown,
  mermaid: media.mermaid,
  "sql-formatter": text.sqlFormatter,
  "sql-er": text.sqlEr,
  "html-entities": encoding.htmlEntities,
  unicode: encoding.unicode,
  punycode: encoding.punycode,
  "number-base": encoding.numberBase,
  gzip: encoding.gzip,
  timestamp: encoding.timestamp,
  timezones: encoding.timezones,
  "date-diff": encoding.dateDiff,
  cron: encoding.cron,
  cidr: dev.cidr,
  chmod: dev.chmod,
  semver: dev.semver,
  "docker-compose": dev.dockerCompose,
  "html-to-jsx": dev.htmlToJsxTool,
  "svg-to-react": dev.svgToReactTool,
  playground: dev.playground,
  keyboard: dev.keyboard,
  "css-clamp": css.cssClamp,
  "type-scale": css.typeScale,
  "px-rem": css.pxRem,
  "box-shadow": css.boxShadow,
  "cubic-bezier": css.cubicBezier,
  "color-converter": css.colorConverter,
  "color-scale": css.colorScale,
  contrast: css.contrast,
  gradient: css.gradient,
  "text-diff": text.textDiff,
  "regex-tester": text.regexTester,
  "regex-builder": text.regexBuilder,
  "regex-library": text.regexLibrary,
  "case-converter": text.caseConverter,
};
