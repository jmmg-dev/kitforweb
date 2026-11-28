import type { ComponentType } from "react";
import type { LucideIcon } from "lucide-react";
import {
  // add-doc:icon Ampersand,
  AppWindow,
  ArrowRightLeft,
  Asterisk,
  // add-doc:icon Atom,
  // add-doc:icon Binary,
  // add-doc:icon Blend,
  // add-doc:icon Blocks,
  // add-doc:icon BookOpen,
  Braces,
  // add-doc:icon CalendarClock,
  // add-doc:icon CalendarRange,
  CaseSensitive,
  // add-doc:icon Clock4,
  Code,
  CodeXml,
  Container,
  // add-doc:icon Contrast,
  Database,
  Dices,
  Diff,
  // add-doc:icon Earth,
  // add-doc:icon FileArchive,
  // add-doc:icon FileBadge,
  FileCheck,
  FileCode,
  // add-doc:icon FileCog,
  // add-doc:icon FileKey,
  FileText,
  // add-doc:icon GitBranch,
  GitCompareArrows,
  // add-doc:icon Globe,
  Hash,
  IdCard,
  ImageDown,
  KeyRound,
  // add-doc:icon KeySquare,
  // add-doc:icon Keyboard,
  // add-doc:icon Layers2,
  // add-doc:icon Library,
  Link,
  ListOrdered,
  ListTree,
  Lock,
  Monitor,
  Network,
  // add-doc:icon Palette,
  Percent,
  // add-doc:icon Pipette,
  QrCode,
  Regex,
  // add-doc:icon Router,
  // add-doc:icon Ruler,
  // add-doc:icon Scaling,
  // add-doc:icon ScanText,
  Sheet,
  // add-doc:icon ShieldCheck,
  ShieldHalf,
  Shrink,
  Signature,
  // add-doc:icon Spline,
  // add-doc:icon SquareCode,
  Tags,
  Terminal,
  // add-doc:icon Type,
  // add-doc:icon Variable,
  Workflow,
} from "lucide-react";
import { locales, type Locale } from "@/i18n/routing";
import type { DataKind } from "@/lib/utils/detect/detectors";

export { locales, type Locale };

export const toolIds = [
  // JSON, XML and YAML
  "json-format",
  "xml-format",
  "json-schema",
  "json-diff",
  "json-yaml",
  "json-csv",
  "xml-json",
  "env-json",
  "json-to-ts",
  "json-to-zod",
  "json-mock",
  // Security and tokens
  "jwt-decoder",
  "jwt-generator",
  "hash",
  "hmac",
  "bcrypt",
  "password-generator",
  "uuid",
  "keypair",
  "x509",
  // SQL
  "sql-formatter",
  "sql-er",
  // Encoding
  "base64",
  "url-encode",
  "url-params",
  "html-entities",
  "unicode",
  "punycode",
  "number-base",
  "gzip",
  // Date and time
  "timestamp",
  "timezones",
  "date-diff",
  "cron",
  // HTTP
  "curl-to-fetch",
  "http-status",
  "http-headers",
  "user-agent",
  "meta-tags",
  "openapi-viewer",
  // DevOps
  "docker-compose",
  "cidr",
  "chmod",
  "semver",
  // Text
  "text-diff",
  "case-converter",
  "markdown",
  "mermaid",
  // Front-end
  "html-to-jsx",
  "svg-to-react",
  "playground",
  "keyboard",
  // CSS and color
  "css-clamp",
  "type-scale",
  "px-rem",
  "box-shadow",
  "cubic-bezier",
  "color-converter",
  "color-scale",
  "contrast",
  "gradient",
  // Images
  "svg-optimize",
  "favicon",
  "webp",
  "qr",
  // Other
  "regex-tester",
  "regex-builder",
  "regex-library",
] as const;
export type ToolId = (typeof toolIds)[number];

/**
 * Menu sections, in order. Titles are in the messages: `groups.<key>`.
 * One rule: a tool goes to the technology it works with (anything that touches
 * JSON, XML or YAML is in "json"); "other" holds what fits no technology.
 * Inside a section: format/validate, compare, convert, generate.
 */
export const toolGroups = [
  "json",
  "security",
  "sql",
  "encoding",
  "time",
  "http",
  "devops",
  "text",
  "frontend",
  "css",
  "images",
  "other",
] as const;
export type ToolGroup = (typeof toolGroups)[number];

export interface ToolDefinition {
  id: ToolId;
  group: ToolGroup; // menu section, shown with its title
  icon: LucideIcon;
  slugs: Record<Locale, string>; // slug per locale
  keywords: string[]; // search and Ctrl+K
  sensitive: boolean; // no persistence or share link
  shareable: boolean; // content stored in the URL hash
  detects: DataKind[]; // smart-detector data kinds that open this tool
  messages?: string[]; // shared message namespaces it needs on the client (e.g. "regex")
  load: () => Promise<{ default: ComponentType }>;
}

/**
 * Tool registry. Adding a tool = its component folder, its utils, its MDX
 * content and one entry here; menu, routes, sitemap, search and detector pick
 * it up automatically. Order inside the array is the menu order.
 */
export const tools: readonly ToolDefinition[] = [
  {
    id: "json-format",
    group: "json",
    icon: Braces,
    slugs: { en: "json-formatter", es: "formatear-json", fr: "formater-json", pt: "formatar-json" },
    keywords: ["json", "format", "formatter", "beautify", "minify", "validate", "validator", "lint", "pretty", "tree"],
    sensitive: false,
    shareable: false,
    detects: ["json"],
    load: () => import("@/components/tools/json-format/json-format"),
  },
  {
    id: "xml-format",
    group: "json",
    icon: ListTree,
    slugs: { en: "xml-formatter", es: "formatear-xml", fr: "formater-xml", pt: "formatar-xml" },
    keywords: ["xml", "format", "beautify", "minify", "validate", "pretty print", "soap", "wsdl"],
    sensitive: false,
    shareable: false,
    detects: ["xml"],
    load: () => import("@/components/tools/xml-format/xml-format"),
  },
  {
    id: "json-schema",
    group: "json",
    icon: FileCheck,
    slugs: {
      en: "json-schema-validator",
      es: "validar-json-schema",
      fr: "valider-json-schema",
      pt: "validar-json-schema",
    },
    keywords: ["json schema", "validate", "validator", "ajv", "schema", "generate schema", "draft 2020-12"],
    sensitive: false,
    shareable: false,
    detects: ["json-schema"],
    load: () => import("@/components/tools/json-schema/json-schema"),
  },
  {
    id: "json-diff",
    group: "json",
    icon: GitCompareArrows,
    slugs: { en: "json-diff", es: "comparar-json", fr: "comparer-json", pt: "comparar-json" },
    keywords: ["json", "diff", "compare", "difference", "changes", "path", "delta"],
    sensitive: false,
    shareable: false,
    detects: [],
    load: () => import("@/components/tools/json-diff/json-diff"),
  },
  {
    id: "json-yaml",
    group: "json",
    icon: ArrowRightLeft,
    slugs: { en: "json-to-yaml", es: "json-a-yaml", fr: "json-vers-yaml", pt: "json-para-yaml" },
    keywords: ["json", "yaml", "yml", "convert", "docker-compose", "github actions", "openapi", "kubernetes"],
    sensitive: false,
    shareable: false,
    detects: ["yaml"],
    load: () => import("@/components/tools/json-yaml/json-yaml"),
  },
  {
    id: "json-csv",
    group: "json",
    icon: Sheet,
    slugs: { en: "json-to-csv", es: "json-a-csv", fr: "json-vers-csv", pt: "json-para-csv" },
    keywords: ["json", "csv", "excel", "spreadsheet", "convert", "table", "flatten", "tsv"],
    sensitive: false,
    shareable: false,
    detects: ["csv"],
    load: () => import("@/components/tools/json-csv/json-csv"),
  },
  {
    id: "xml-json",
    group: "json",
    icon: CodeXml,
    slugs: { en: "xml-to-json", es: "xml-a-json", fr: "xml-vers-json", pt: "xml-para-json" },
    keywords: ["xml", "json", "convert", "soap", "attributes", "b2b", "parser"],
    sensitive: false,
    shareable: false,
    detects: [],
    load: () => import("@/components/tools/xml-json/xml-json"),
  },
  // add-doc:off env-json start
  // {
  //   id: "env-json",
  //   group: "json",
  //   icon: Variable,
  //   slugs: { en: "env-to-json", es: "env-a-json", fr: "env-vers-json", pt: "env-para-json" },
  //   keywords: [".env", "dotenv", "env", "environment variables", "json", "convert", "duplicate keys"],
  //   sensitive: true,
  //   shareable: false,
  //   detects: ["env"],
  //   load: () => import("@/components/tools/env-json/env-json"),
  // },
  // add-doc:off env-json end
  {
    id: "json-to-ts",
    group: "json",
    icon: FileCode,
    slugs: {
      en: "json-to-typescript",
      es: "json-a-typescript",
      fr: "json-vers-typescript",
      pt: "json-para-typescript",
    },
    keywords: ["json", "typescript", "ts", "interface", "type", "types", "quicktype", "generate", "convert"],
    sensitive: false,
    shareable: false,
    detects: [],
    load: () => import("@/components/tools/json-to-ts/json-to-ts"),
  },
  // add-doc:off json-to-zod start
  // {
  //   id: "json-to-zod",
  //   group: "json",
  //   icon: ShieldCheck,
  //   slugs: { en: "json-to-zod", es: "json-a-zod", fr: "json-vers-zod", pt: "json-para-zod" },
  //   keywords: ["json", "zod", "schema", "validation", "typescript", "infer", "generate"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: [],
  //   load: () => import("@/components/tools/json-to-zod/json-to-zod"),
  // },
  // add-doc:off json-to-zod end
  {
    id: "json-mock",
    group: "json",
    icon: Dices,
    slugs: {
      en: "json-mock-data-generator",
      es: "generar-datos-falsos-json",
      fr: "generer-donnees-fictives-json",
      pt: "gerar-dados-falsos-json",
    },
    keywords: ["json", "mock", "fake", "faker", "random", "test data", "fixtures", "seed", "generator"],
    sensitive: false,
    shareable: false,
    detects: [],
    load: () => import("@/components/tools/json-mock/json-mock"),
  },
  {
    id: "jwt-decoder",
    group: "security",
    icon: KeyRound,
    slugs: { en: "jwt-decoder", es: "decodificador-jwt", fr: "decodeur-jwt", pt: "decodificador-jwt" },
    keywords: ["jwt", "token", "decode", "bearer", "jose", "jws", "claims", "exp", "verify", "signature"],
    sensitive: true,
    shareable: false,
    detects: ["jwt"],
    load: () => import("@/components/tools/jwt-decoder/jwt-decoder"),
  },
  {
    id: "jwt-generator",
    group: "security",
    icon: Signature,
    slugs: { en: "jwt-generator", es: "generador-jwt", fr: "generateur-jwt", pt: "gerador-jwt" },
    keywords: ["jwt", "token", "sign", "create", "generate", "hs256", "rs256", "es256", "jose", "test token"],
    sensitive: true,
    shareable: false,
    detects: [],
    load: () => import("@/components/tools/jwt-generator/jwt-generator"),
  },
  {
    id: "hash",
    group: "security",
    icon: Hash,
    slugs: { en: "hash-generator", es: "generador-hash", fr: "generateur-hash", pt: "gerador-hash" },
    keywords: ["hash", "md5", "sha1", "sha256", "sha512", "checksum", "integrity", "sri", "digest", "file"],
    sensitive: true,
    shareable: false,
    detects: [],
    load: () => import("@/components/tools/hash/hash"),
  },
  // add-doc:off hmac start
  // {
  //   id: "hmac",
  //   group: "security",
  //   icon: FileBadge,
  //   slugs: { en: "hmac-generator", es: "generador-hmac", fr: "generateur-hmac", pt: "gerador-hmac" },
  //   keywords: ["hmac", "signature", "webhook", "stripe", "github", "sha256", "verify", "secret"],
  //   sensitive: true,
  //   shareable: false,
  //   detects: [],
  //   load: () => import("@/components/tools/hmac/hmac"),
  // },
  // add-doc:off hmac end
  {
    id: "bcrypt",
    group: "security",
    icon: Lock,
    slugs: { en: "bcrypt-generator", es: "generador-bcrypt", fr: "generateur-bcrypt", pt: "gerador-bcrypt" },
    keywords: ["bcrypt", "password hash", "verify", "compare", "cost", "salt", "rounds"],
    sensitive: true,
    shareable: false,
    detects: ["bcrypt"],
    load: () => import("@/components/tools/bcrypt/bcrypt"),
  },
  {
    id: "password-generator",
    group: "security",
    icon: Asterisk,
    slugs: {
      en: "password-generator",
      es: "generador-contrasenas",
      fr: "generateur-mot-de-passe",
      pt: "gerador-senhas",
    },
    keywords: ["password", "generator", "secure", "random", "secret", "env", "entropy", "api key"],
    sensitive: true,
    shareable: false,
    detects: [],
    load: () => import("@/components/tools/password-generator/password-generator"),
  },
  {
    id: "uuid",
    group: "security",
    icon: IdCard,
    slugs: { en: "uuid-generator", es: "generador-uuid", fr: "generateur-uuid", pt: "gerador-uuid" },
    keywords: ["uuid", "guid", "v4", "v7", "generate", "validate", "random id", "unique"],
    sensitive: false,
    shareable: false,
    detects: ["uuid"],
    load: () => import("@/components/tools/uuid/uuid"),
  },
  // add-doc:off keypair start
  // {
  //   id: "keypair",
  //   group: "security",
  //   icon: KeySquare,
  //   slugs: {
  //     en: "rsa-ec-key-generator",
  //     es: "generador-claves-rsa-ec",
  //     fr: "generateur-cles-rsa-ec",
  //     pt: "gerador-chaves-rsa-ec",
  //   },
  //   keywords: ["rsa", "ecdsa", "ec", "ed25519", "key pair", "pem", "jwk", "public key", "private key", "convert"],
  //   sensitive: true,
  //   shareable: false,
  //   detects: ["pem-key", "jwk"],
  //   load: () => import("@/components/tools/keypair/keypair"),
  // },
  // add-doc:off keypair end
  // add-doc:off x509 start
  // {
  //   id: "x509",
  //   group: "security",
  //   icon: FileKey,
  //   slugs: {
  //     en: "x509-certificate-decoder",
  //     es: "decodificar-certificado-x509",
  //     fr: "decoder-certificat-x509",
  //     pt: "decodificar-certificado-x509",
  //   },
  //   keywords: ["x509", "certificate", "ssl", "tls", "pem", "crt", "san", "expiry", "fingerprint", "decoder"],
  //   sensitive: true,
  //   shareable: false,
  //   detects: ["pem"],
  //   load: () => import("@/components/tools/x509/x509"),
  // },
  // add-doc:off x509 end
  {
    id: "sql-formatter",
    group: "sql",
    icon: Database,
    slugs: { en: "sql-formatter", es: "formatear-sql", fr: "formater-sql", pt: "formatar-sql" },
    keywords: ["sql", "format", "beautify", "minify", "postgresql", "mysql", "sql server", "sqlite", "query"],
    sensitive: false,
    shareable: false,
    detects: ["sql"],
    load: () => import("@/components/tools/sql-formatter/sql-formatter"),
  },
  {
    id: "sql-er",
    group: "sql",
    icon: Network,
    slugs: {
      en: "sql-to-er-diagram",
      es: "sql-a-diagrama-er",
      fr: "sql-vers-diagramme-er",
      pt: "sql-para-diagrama-er",
    },
    keywords: ["sql", "er diagram", "entity relationship", "create table", "schema", "database", "mermaid", "erd"],
    sensitive: false,
    shareable: false,
    detects: ["sql-ddl"],
    load: () => import("@/components/tools/sql-er/sql-er"),
  },
  {
    id: "base64",
    group: "encoding",
    icon: Code,
    slugs: {
      en: "base64-encode-decode",
      es: "codificar-decodificar-base64",
      fr: "encoder-decoder-base64",
      pt: "codificar-decodificar-base64",
    },
    keywords: ["base64", "base64url", "encode", "decode", "data url", "image", "file", "atob", "btoa"],
    sensitive: false,
    shareable: false,
    detects: ["base64"],
    load: () => import("@/components/tools/base64/base64"),
  },
  {
    id: "url-encode",
    group: "encoding",
    icon: Percent,
    slugs: { en: "url-encode-decode", es: "codificar-url", fr: "encoder-url", pt: "codificar-url" },
    keywords: ["url", "encode", "decode", "percent", "encodeURIComponent", "encodeURI", "escape", "uri"],
    sensitive: false,
    shareable: false,
    detects: ["url-encoded"],
    load: () => import("@/components/tools/url-encode/url-encode"),
  },
  {
    id: "url-params",
    group: "encoding",
    icon: Link,
    slugs: { en: "url-parser", es: "parametros-url", fr: "parametres-url", pt: "parametros-url" },
    keywords: ["url", "query", "parameters", "query string", "parse", "decode", "redirect_uri", "utm", "fragment"],
    sensitive: false,
    shareable: false,
    detects: ["url"],
    load: () => import("@/components/tools/url-params/url-params"),
  },
  // add-doc:off html-entities start
  // {
  //   id: "html-entities",
  //   group: "encoding",
  //   icon: Ampersand,
  //   slugs: { en: "html-entities", es: "entidades-html", fr: "entites-html", pt: "entidades-html" },
  //   keywords: ["html", "entities", "escape", "unescape", "encode", "decode", "&amp;", "special characters"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["html-entities"],
  //   load: () => import("@/components/tools/html-entities/html-entities"),
  // },
  // add-doc:off html-entities end
  // add-doc:off unicode start
  // {
  //   id: "unicode",
  //   group: "encoding",
  //   icon: ScanText,
  //   slugs: { en: "unicode-inspector", es: "inspector-unicode", fr: "inspecteur-unicode", pt: "inspetor-unicode" },
  //   keywords: ["unicode", "utf-8", "code point", "escape", "invisible", "zero width", "emoji", "bom", "characters"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["invisible-chars"],
  //   load: () => import("@/components/tools/unicode/unicode"),
  // },
  // add-doc:off unicode end
  // add-doc:off punycode start
  // {
  //   id: "punycode",
  //   group: "encoding",
  //   icon: Globe,
  //   slugs: {
  //     en: "punycode-converter",
  //     es: "convertir-punycode",
  //     fr: "convertisseur-punycode",
  //     pt: "conversor-punycode",
  //   },
  //   keywords: ["punycode", "idn", "domain", "xn--", "international", "unicode domain", "ascii"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["idn"],
  //   load: () => import("@/components/tools/punycode/punycode"),
  // },
  // add-doc:off punycode end
  // add-doc:off number-base start
  // {
  //   id: "number-base",
  //   group: "encoding",
  //   icon: Binary,
  //   slugs: {
  //     en: "hex-binary-converter",
  //     es: "conversor-hex-binario",
  //     fr: "convertisseur-hex-binaire",
  //     pt: "conversor-hex-binario",
  //   },
  //   keywords: ["hex", "binary", "octal", "decimal", "base", "radix", "convert", "bytes", "text to binary"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["radix"],
  //   load: () => import("@/components/tools/number-base/number-base"),
  // },
  // add-doc:off number-base end
  // add-doc:off gzip start
  // {
  //   id: "gzip",
  //   group: "encoding",
  //   icon: FileArchive,
  //   slugs: {
  //     en: "gzip-compress-decompress",
  //     es: "comprimir-descomprimir-gzip",
  //     fr: "compresser-decompresser-gzip",
  //     pt: "comprimir-descomprimir-gzip",
  //   },
  //   keywords: ["gzip", "deflate", "zlib", "compress", "decompress", "base64", "inflate", "payload"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["gzip"],
  //   load: () => import("@/components/tools/gzip/gzip"),
  // },
  // add-doc:off gzip end
  // add-doc:off timestamp start
  // {
  //   id: "timestamp",
  //   group: "time",
  //   icon: Clock4,
  //   slugs: {
  //     en: "unix-timestamp-converter",
  //     es: "convertir-timestamp",
  //     fr: "convertisseur-timestamp",
  //     pt: "conversor-timestamp",
  //   },
  //   keywords: ["timestamp", "unix", "epoch", "iso 8601", "date", "convert", "milliseconds", "now"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["timestamp", "iso-date"],
  //   load: () => import("@/components/tools/timestamp/timestamp"),
  // },
  // add-doc:off timestamp end
  // add-doc:off timezones start
  // {
  //   id: "timezones",
  //   group: "time",
  //   icon: Earth,
  //   slugs: { en: "time-zone-converter", es: "zonas-horarias", fr: "fuseaux-horaires", pt: "fusos-horarios" },
  //   keywords: ["time zone", "timezone", "utc", "meeting", "world clock", "convert", "dst", "offset"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["timezone"],
  //   load: () => import("@/components/tools/timezones/timezones"),
  // },
  // add-doc:off timezones end
  // add-doc:off date-diff start
  // {
  //   id: "date-diff",
  //   group: "time",
  //   icon: CalendarRange,
  //   slugs: {
  //     en: "date-difference-calculator",
  //     es: "diferencia-entre-fechas",
  //     fr: "difference-entre-dates",
  //     pt: "diferenca-entre-datas",
  //   },
  //   keywords: ["date", "difference", "days between", "business days", "add days", "duration", "calculator"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: [],
  //   load: () => import("@/components/tools/date-diff/date-diff"),
  // },
  // add-doc:off date-diff end
  // add-doc:off cron start
  // {
  //   id: "cron",
  //   group: "time",
  //   icon: CalendarClock,
  //   slugs: { en: "cron-expression", es: "expresion-cron", fr: "expression-cron", pt: "expressao-cron" },
  //   keywords: ["cron", "crontab", "schedule", "expression", "next run", "explain", "generator"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["cron"],
  //   load: () => import("@/components/tools/cron/cron"),
  // },
  // add-doc:off cron end
  {
    id: "curl-to-fetch",
    group: "http",
    icon: Terminal,
    slugs: { en: "curl-to-fetch", es: "curl-a-fetch", fr: "curl-vers-fetch", pt: "curl-para-fetch" },
    keywords: ["curl", "fetch", "axios", "angular", "httpclient", "convert", "devtools", "copy as curl", "request"],
    sensitive: false,
    shareable: false,
    detects: ["curl"],
    load: () => import("@/components/tools/curl-to-fetch/curl-to-fetch"),
  },
  {
    id: "http-status",
    group: "http",
    icon: ListOrdered,
    slugs: { en: "http-status-codes", es: "codigos-http", fr: "codes-http", pt: "codigos-http" },
    keywords: ["http", "status", "code", "404", "500", "401", "403", "301", "cheat sheet", "response"],
    sensitive: false,
    shareable: false,
    detects: ["http-status"],
    load: () => import("@/components/tools/http-status/http-status"),
  },
  {
    id: "http-headers",
    group: "http",
    icon: ShieldHalf,
    slugs: {
      en: "http-headers-analyzer",
      es: "analizar-cabeceras-http",
      fr: "analyser-en-tetes-http",
      pt: "analisar-cabecalhos-http",
    },
    keywords: ["http", "headers", "security", "csp", "hsts", "cors", "cookies", "cache-control", "analyzer"],
    sensitive: false,
    shareable: false,
    detects: ["http-headers"],
    load: () => import("@/components/tools/http-headers/http-headers"),
  },
  {
    id: "user-agent",
    group: "http",
    icon: Monitor,
    slugs: { en: "user-agent-parser", es: "analizar-user-agent", fr: "analyser-user-agent", pt: "analisar-user-agent" },
    keywords: ["user agent", "ua", "browser", "os", "device", "bot", "parser", "detect"],
    sensitive: false,
    shareable: false,
    detects: ["user-agent"],
    load: () => import("@/components/tools/user-agent/user-agent"),
  },
  {
    id: "meta-tags",
    group: "http",
    icon: Tags,
    slugs: {
      en: "meta-tags-generator",
      es: "generador-meta-tags",
      fr: "generateur-meta-tags",
      pt: "gerador-meta-tags",
    },
    keywords: ["meta tags", "open graph", "og", "twitter card", "seo", "preview", "social", "whatsapp", "linkedin"],
    sensitive: false,
    shareable: false,
    detects: [],
    load: () => import("@/components/tools/meta-tags/meta-tags"),
  },
  // add-doc:off openapi-viewer start
  // {
  //   id: "openapi-viewer",
  //   group: "http",
  //   icon: BookOpen,
  //   slugs: { en: "openapi-viewer", es: "visor-openapi", fr: "visualiseur-openapi", pt: "visualizador-openapi" },
  //   keywords: ["openapi", "swagger", "api", "documentation", "yaml", "rest", "endpoints", "validate", "spec"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["openapi"],
  //   load: () => import("@/components/tools/openapi-viewer/openapi-viewer"),
  // },
  // add-doc:off openapi-viewer end
  {
    id: "docker-compose",
    group: "devops",
    icon: Container,
    slugs: {
      en: "docker-run-to-compose",
      es: "docker-run-a-compose",
      fr: "docker-run-vers-compose",
      pt: "docker-run-para-compose",
    },
    keywords: ["docker", "docker run", "docker-compose", "compose", "yaml", "container", "composerize"],
    sensitive: false,
    shareable: false,
    detects: ["docker-run"],
    load: () => import("@/components/tools/docker-compose/docker-compose"),
  },
  // add-doc:off cidr start
  // {
  //   id: "cidr",
  //   group: "devops",
  //   icon: Router,
  //   slugs: { en: "cidr-calculator", es: "calculadora-cidr", fr: "calculateur-cidr", pt: "calculadora-cidr" },
  //   keywords: ["cidr", "subnet", "ip", "ipv4", "ipv6", "netmask", "mask", "network", "subred", "vpc"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["cidr"],
  //   load: () => import("@/components/tools/cidr/cidr"),
  // },
  // add-doc:off cidr end
  // add-doc:off chmod start
  // {
  //   id: "chmod",
  //   group: "devops",
  //   icon: FileCog,
  //   slugs: {
  //     en: "chmod-calculator",
  //     es: "calculadora-chmod",
  //     fr: "calculateur-chmod",
  //     pt: "calculadora-chmod",
  //   },
  //   keywords: ["chmod", "permissions", "unix", "linux", "755", "644", "rwx", "octal", "permisos"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["chmod"],
  //   load: () => import("@/components/tools/chmod/chmod"),
  // },
  // add-doc:off chmod end
  // add-doc:off semver start
  // {
  //   id: "semver",
  //   group: "devops",
  //   icon: GitBranch,
  //   slugs: { en: "semver-checker", es: "comprobar-semver", fr: "verifier-semver", pt: "verificar-semver" },
  //   keywords: ["semver", "version", "range", "npm", "caret", "tilde", "satisfies", "sort versions"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["semver"],
  //   load: () => import("@/components/tools/semver/semver"),
  // },
  // add-doc:off semver end
  {
    id: "text-diff",
    group: "text",
    icon: Diff,
    slugs: { en: "text-diff", es: "comparar-textos", fr: "comparer-textes", pt: "comparar-textos" },
    keywords: ["diff", "compare", "text", "code", "differences", "patch", "side by side", "comparar"],
    sensitive: false,
    shareable: false,
    detects: [],
    load: () => import("@/components/tools/text-diff/text-diff"),
  },
  {
    id: "case-converter",
    group: "text",
    icon: CaseSensitive,
    slugs: {
      en: "case-converter",
      es: "convertir-mayusculas-camelcase",
      fr: "convertisseur-casse",
      pt: "conversor-de-caixa",
    },
    keywords: ["camelcase", "snake_case", "kebab-case", "pascalcase", "constant", "title case", "case", "identifier"],
    sensitive: false,
    shareable: false,
    detects: ["identifier"],
    load: () => import("@/components/tools/case-converter/case-converter"),
  },
  {
    id: "markdown",
    group: "text",
    icon: FileText,
    slugs: { en: "markdown-editor", es: "editor-markdown", fr: "editeur-markdown", pt: "editor-markdown" },
    keywords: ["markdown", "md", "readme", "preview", "gfm", "github", "editor", "mermaid", "html"],
    sensitive: false,
    shareable: false,
    detects: ["markdown"],
    load: () => import("@/components/tools/markdown/markdown"),
  },
  {
    id: "mermaid",
    group: "text",
    icon: Workflow,
    slugs: { en: "mermaid-editor", es: "editor-mermaid", fr: "editeur-mermaid", pt: "editor-mermaid" },
    keywords: ["mermaid", "diagram", "flowchart", "sequence", "gantt", "chart", "uml", "er", "live editor"],
    sensitive: false,
    shareable: true,
    detects: ["mermaid"],
    load: () => import("@/components/tools/mermaid/mermaid-editor"),
  },
  // add-doc:off html-to-jsx start
  // {
  //   id: "html-to-jsx",
  //   group: "frontend",
  //   icon: CodeXml,
  //   slugs: { en: "html-to-jsx", es: "html-a-jsx", fr: "html-vers-jsx", pt: "html-para-jsx" },
  //   keywords: ["html", "jsx", "react", "tsx", "className", "convert", "svg", "component"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["html"],
  //   load: () => import("@/components/tools/html-to-jsx/html-to-jsx"),
  // },
  // add-doc:off html-to-jsx end
  // add-doc:off svg-to-react start
  // {
  //   id: "svg-to-react",
  //   group: "frontend",
  //   icon: Atom,
  //   slugs: { en: "svg-to-react", es: "svg-a-react", fr: "svg-vers-react", pt: "svg-para-react" },
  //   keywords: ["svg", "react", "jsx", "tsx", "component", "icon", "svgr", "currentColor"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: [],
  //   load: () => import("@/components/tools/svg-to-react/svg-to-react"),
  // },
  // add-doc:off svg-to-react end
  // add-doc:off playground start
  // {
  //   id: "playground",
  //   group: "frontend",
  //   icon: SquareCode,
  //   slugs: {
  //     en: "html-css-js-playground",
  //     es: "playground-html-css-js",
  //     fr: "playground-html-css-js",
  //     pt: "playground-html-css-js",
  //   },
  //   keywords: ["playground", "codepen", "jsfiddle", "html", "css", "javascript", "sandbox", "live", "console", "esm"],
  //   sensitive: false,
  //   shareable: true,
  //   detects: [],
  //   load: () => import("@/components/tools/playground/playground"),
  // },
  // add-doc:off playground end
  // add-doc:off keyboard start
  // {
  //   id: "keyboard",
  //   group: "frontend",
  //   icon: Keyboard,
  //   slugs: { en: "keyboard-event-tester", es: "probar-teclado", fr: "tester-clavier", pt: "testar-teclado" },
  //   keywords: ["keyboard", "keycode", "event.key", "event.code", "shortcut", "keydown", "hotkey", "teclado"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: [],
  //   load: () => import("@/components/tools/keyboard/keyboard"),
  // },
  // add-doc:off keyboard end
  // add-doc:off css-clamp start
  // {
  //   id: "css-clamp",
  //   group: "css",
  //   icon: Ruler,
  //   slugs: {
  //     en: "css-clamp-generator",
  //     es: "generador-clamp-css",
  //     fr: "generateur-clamp-css",
  //     pt: "gerador-clamp-css",
  //   },
  //   keywords: ["css", "clamp", "fluid", "typography", "responsive", "font-size", "rem", "vw"],
  //   sensitive: false,
  //   shareable: true,
  //   detects: [],
  //   load: () => import("@/components/tools/css-clamp/css-clamp"),
  // },
  // add-doc:off css-clamp end
  // add-doc:off type-scale start
  // {
  //   id: "type-scale",
  //   group: "css",
  //   icon: Type,
  //   slugs: {
  //     en: "fluid-type-scale",
  //     es: "escala-tipografica-fluida",
  //     fr: "echelle-typographique-fluide",
  //     pt: "escala-tipografica-fluida",
  //   },
  //   keywords: ["typography", "type scale", "fluid", "clamp", "modular scale", "font-size", "tailwind", "css variables"],
  //   sensitive: false,
  //   shareable: true,
  //   detects: [],
  //   load: () => import("@/components/tools/type-scale/type-scale"),
  // },
  // add-doc:off type-scale end
  // add-doc:off px-rem start
  // {
  //   id: "px-rem",
  //   group: "css",
  //   icon: Scaling,
  //   slugs: { en: "px-to-rem", es: "px-a-rem", fr: "px-vers-rem", pt: "px-para-rem" },
  //   keywords: ["px", "rem", "em", "convert", "css", "units", "font-size", "root"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["css-length"],
  //   load: () => import("@/components/tools/px-rem/px-rem"),
  // },
  // add-doc:off px-rem end
  // add-doc:off box-shadow start
  // {
  //   id: "box-shadow",
  //   group: "css",
  //   icon: Layers2,
  //   slugs: {
  //     en: "box-shadow-generator",
  //     es: "generador-box-shadow",
  //     fr: "generateur-box-shadow",
  //     pt: "gerador-box-shadow",
  //   },
  //   keywords: ["box-shadow", "shadow", "css", "generator", "elevation", "inset", "tailwind"],
  //   sensitive: false,
  //   shareable: true,
  //   detects: ["box-shadow"],
  //   load: () => import("@/components/tools/box-shadow/box-shadow"),
  // },
  // add-doc:off box-shadow end
  // add-doc:off cubic-bezier start
  // {
  //   id: "cubic-bezier",
  //   group: "css",
  //   icon: Spline,
  //   slugs: {
  //     en: "cubic-bezier-editor",
  //     es: "editor-cubic-bezier",
  //     fr: "editeur-cubic-bezier",
  //     pt: "editor-cubic-bezier",
  //   },
  //   keywords: ["cubic-bezier", "easing", "animation", "transition", "timing function", "css", "curve"],
  //   sensitive: false,
  //   shareable: true,
  //   detects: ["cubic-bezier"],
  //   load: () => import("@/components/tools/cubic-bezier/cubic-bezier"),
  // },
  // add-doc:off cubic-bezier end
  // add-doc:off color-converter start
  // {
  //   id: "color-converter",
  //   group: "css",
  //   icon: Pipette,
  //   slugs: { en: "color-converter", es: "conversor-colores", fr: "convertisseur-couleurs", pt: "conversor-de-cores" },
  //   keywords: ["color", "hex", "rgb", "hsl", "oklch", "convert", "picker", "css", "colour"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: ["color"],
  //   load: () => import("@/components/tools/color-converter/color-converter"),
  // },
  // add-doc:off color-converter end
  // add-doc:off color-scale start
  // {
  //   id: "color-scale",
  //   group: "css",
  //   icon: Palette,
  //   slugs: {
  //     en: "color-scale-generator",
  //     es: "generador-escala-colores",
  //     fr: "generateur-palette-couleurs",
  //     pt: "gerador-escala-de-cores",
  //   },
  //   keywords: ["palette", "color scale", "tailwind", "50-950", "shades", "design tokens", "oklch", "theme"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: [],
  //   load: () => import("@/components/tools/color-scale/color-scale"),
  // },
  // add-doc:off color-scale end
  // add-doc:off contrast start
  // {
  //   id: "contrast",
  //   group: "css",
  //   icon: Contrast,
  //   slugs: { en: "contrast-checker", es: "comprobar-contraste", fr: "verifier-contraste", pt: "verificar-contraste" },
  //   keywords: ["contrast", "wcag", "accessibility", "a11y", "aa", "aaa", "color", "text"],
  //   sensitive: false,
  //   shareable: false,
  //   detects: [],
  //   load: () => import("@/components/tools/contrast/contrast"),
  // },
  // add-doc:off contrast end
  // add-doc:off gradient start
  // {
  //   id: "gradient",
  //   group: "css",
  //   icon: Blend,
  //   slugs: {
  //     en: "css-gradient-generator",
  //     es: "generador-gradientes-css",
  //     fr: "generateur-degrade-css",
  //     pt: "gerador-gradiente-css",
  //   },
  //   keywords: ["gradient", "linear-gradient", "radial", "conic", "css", "background", "degradado"],
  //   sensitive: false,
  //   shareable: true,
  //   detects: ["gradient"],
  //   load: () => import("@/components/tools/gradient/gradient"),
  // },
  // add-doc:off gradient end
  {
    id: "svg-optimize",
    group: "images",
    icon: Shrink,
    slugs: { en: "svg-optimizer", es: "optimizar-svg", fr: "optimiser-svg", pt: "otimizar-svg" },
    keywords: ["svg", "optimize", "svgo", "minify", "compress", "icon", "clean"],
    sensitive: false,
    shareable: false,
    detects: ["svg"],
    load: () => import("@/components/tools/svg-optimize/svg-optimize"),
  },
  {
    id: "favicon",
    group: "images",
    icon: AppWindow,
    slugs: { en: "favicon-generator", es: "generador-favicon", fr: "generateur-favicon", pt: "gerador-favicon" },
    keywords: ["favicon", "ico", "apple-touch-icon", "pwa", "manifest", "icons", "maskable"],
    sensitive: false,
    shareable: false,
    detects: [],
    load: () => import("@/components/tools/favicon/favicon"),
  },
  {
    id: "webp",
    group: "images",
    icon: ImageDown,
    slugs: { en: "webp-converter", es: "convertir-a-webp", fr: "convertir-en-webp", pt: "converter-para-webp" },
    keywords: ["webp", "avif", "image", "convert", "compress", "jpeg", "png", "resize"],
    sensitive: false,
    shareable: false,
    detects: [],
    load: () => import("@/components/tools/webp/webp"),
  },
  {
    id: "qr",
    group: "images",
    icon: QrCode,
    slugs: { en: "qr-code-generator", es: "generador-codigo-qr", fr: "generateur-qr-code", pt: "gerador-qr-code" },
    keywords: ["qr", "qr code", "wifi", "vcard", "url", "barcode", "generator", "logo"],
    sensitive: false,
    shareable: false,
    detects: ["qr-payload"],
    load: () => import("@/components/tools/qr/qr"),
  },
  {
    id: "regex-tester",
    group: "other",
    icon: Regex,
    slugs: { en: "regex-tester", es: "probar-regex", fr: "tester-regex", pt: "testar-regex" },
    keywords: ["regex", "regular expression", "test", "tester", "match", "groups", "explain", "debug"],
    sensitive: false,
    shareable: true,
    detects: ["regex"],
    messages: ["regex"],
    load: () => import("@/components/tools/regex-tester/regex-tester"),
  },
  // add-doc:off regex-builder start
  // {
  //   id: "regex-builder",
  //   group: "other",
  //   icon: Blocks,
  //   slugs: { en: "regex-builder", es: "constructor-regex", fr: "constructeur-regex", pt: "construtor-regex" },
  //   keywords: ["regex", "regular expression", "builder", "visual", "drag and drop", "blocks", "generator", "pattern"],
  //   sensitive: false,
  //   shareable: true,
  //   detects: [],
  //   messages: ["regex"],
  //   load: () => import("@/components/tools/regex-builder/regex-builder"),
  // },
  // add-doc:off regex-builder end
  // add-doc:off regex-library start
  // {
  //   id: "regex-library",
  //   group: "other",
  //   icon: Library,
  //   slugs: { en: "common-regex-patterns", es: "regex-comunes", fr: "regex-courantes", pt: "regex-comuns" },
  //   keywords: [
  //     "regex",
  //     "email regex",
  //     "url regex",
  //     "dni",
  //     "nie",
  //     "iban",
  //     "phone",
  //     "postal code",
  //     "password",
  //     "patterns",
  //   ],
  //   sensitive: false,
  //   shareable: false,
  //   detects: [],
  //   messages: ["regex"],
  //   load: () => import("@/components/tools/regex-library/regex-library"),
  // },
  // add-doc:off regex-library end
];

const byId = new Map(tools.map((t) => [t.id, t]));

export function getTool(id: ToolId): ToolDefinition {
  const tool = byId.get(id);
  if (!tool) throw new Error(`Unknown tool: ${id}`);
  return tool;
}

export function isToolId(value: string): value is ToolId {
  return byId.has(value as ToolId);
}

export function findToolBySlug(locale: Locale, slug: string): ToolDefinition | undefined {
  return tools.find((t) => t.slugs[locale] === slug);
}

/** Tool that opens a given detected data kind, if any. */
export function toolForKind(kind: DataKind): ToolId | undefined {
  return tools.find((t) => t.detects.includes(kind))?.id;
}

/** Tools by menu section, in section and registry order. Sections with no released tool are left out. */
export function groupedTools(): { group: ToolGroup; tools: ToolDefinition[] }[] {
  return toolGroups
    .map((group) => ({ group, tools: tools.filter((t) => t.group === group) }))
    .filter((g) => g.tools.length > 0);
}
