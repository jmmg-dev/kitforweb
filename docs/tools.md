# Tools: release plan

Which tools the site publishes. The `add-doc` skill reads this file: a checked
tool (`- [x]`) is enabled, an unchecked one (`- [ ]`) is commented out of the
registry together with its tests, and the skill makes sure nothing in the SEO
(sitemap, llms.txt, links, Open Graph images, structured data) points to it.

Edit the checkboxes, then run `/add-doc`. Keep one line per tool and do not
rename the ids in backticks: they are the registry ids.

**Released: 35 of 68.**

## JSON

- [x] `json-format` JSON Formatter (/en/json-formatter)
- [x] `json-diff` JSON Diff (/en/json-diff)
- [x] `json-schema` JSON Schema Validator (/en/json-schema-validator)
- [x] `json-to-ts` JSON to TypeScript (/en/json-to-typescript)
- [ ] `json-to-zod` JSON to Zod (/en/json-to-zod)
- [x] `json-mock` JSON Mock Generator (/en/json-mock-data-generator)

## Data formats

- [x] `json-yaml` JSON ↔ YAML (/en/json-to-yaml)
- [x] `json-csv` JSON ↔ CSV (/en/json-to-csv)
- [x] `xml-json` XML ↔ JSON (/en/xml-to-json)
- [x] `xml-format` XML Formatter (/en/xml-formatter)
- [ ] `env-json` .env ↔ JSON (/en/env-to-json)

## Encoding

- [x] `base64` Base64 (/en/base64-encode-decode)
- [x] `url-encode` URL Encode (/en/url-encode-decode)
- [x] `url-params` URL Parameters (/en/url-parser)
- [ ] `html-entities` HTML Entities (/en/html-entities)
- [ ] `unicode` Unicode (/en/unicode-inspector)
- [ ] `punycode` Punycode (/en/punycode-converter)
- [ ] `number-base` Hex ↔ Binary (/en/hex-binary-converter)
- [ ] `gzip` Gzip (/en/gzip-compress-decompress)

## Security and tokens

- [x] `jwt-decoder` JWT Decoder (/en/jwt-decoder)
- [x] `jwt-generator` JWT Generator (/en/jwt-generator)
- [x] `hash` Hash (/en/hash-generator)
- [ ] `hmac` HMAC (/en/hmac-generator)
- [x] `bcrypt` Bcrypt (/en/bcrypt-generator)
- [x] `password-generator` Password generator (/en/password-generator)
- [x] `uuid` UUID (/en/uuid-generator)
- [ ] `keypair` RSA/EC keys (/en/rsa-ec-key-generator)
- [ ] `x509` X.509 certificates (/en/x509-certificate-decoder)

## Regex

- [x] `regex-tester` Regex Tester (/en/regex-tester)
- [ ] `regex-builder` Regex Builder (/en/regex-builder)
- [ ] `regex-library` Common Regex (/en/common-regex-patterns)

## Date and time

- [ ] `timestamp` Timestamp (/en/unix-timestamp-converter)
- [ ] `timezones` Time zones (/en/time-zone-converter)
- [ ] `date-diff` Date difference (/en/date-difference-calculator)
- [ ] `cron` Cron (/en/cron-expression)

## Web and HTTP

- [x] `curl-to-fetch` cURL → fetch (/en/curl-to-fetch)
- [x] `http-status` HTTP status codes (/en/http-status-codes)
- [x] `http-headers` HTTP headers (/en/http-headers-analyzer)
- [x] `user-agent` User-Agent (/en/user-agent-parser)
- [x] `meta-tags` Meta tags (/en/meta-tags-generator)
- [ ] `openapi-viewer` OpenAPI Viewer (/en/openapi-viewer)

## Back-end and DevOps

- [x] `sql-formatter` SQL Formatter (/en/sql-formatter)
- [x] `sql-er` SQL → ER diagram (/en/sql-to-er-diagram)
- [x] `docker-compose` docker run → Compose (/en/docker-run-to-compose)
- [ ] `cidr` CIDR Calculator (/en/cidr-calculator)
- [ ] `chmod` chmod Calculator (/en/chmod-calculator)
- [ ] `semver` Semver (/en/semver-checker)

## Text and docs

- [x] `text-diff` Text Diff (/en/text-diff)
- [x] `case-converter` Case Converter (/en/case-converter)
- [x] `markdown` Markdown Editor (/en/markdown-editor)
- [x] `mermaid` Mermaid Editor (/en/mermaid-editor)

## Front-end

- [ ] `html-to-jsx` HTML → JSX (/en/html-to-jsx)
- [ ] `svg-to-react` SVG → React (/en/svg-to-react)
- [ ] `playground` HTML/CSS/JS Playground (/en/html-css-js-playground)
- [ ] `keyboard` Keyboard Event Tester (/en/keyboard-event-tester)

## CSS

- [ ] `css-clamp` CSS clamp() Generator (/en/css-clamp-generator)
- [ ] `type-scale` Fluid Type Scale (/en/fluid-type-scale)
- [ ] `px-rem` px ↔ rem (/en/px-to-rem)
- [ ] `box-shadow` Box-shadow Generator (/en/box-shadow-generator)
- [ ] `cubic-bezier` cubic-bezier Editor (/en/cubic-bezier-editor)

## Colors

- [ ] `color-converter` Color Converter (/en/color-converter)
- [ ] `color-scale` Color Scale Generator (/en/color-scale-generator)
- [ ] `contrast` Contrast Checker (/en/contrast-checker)
- [ ] `gradient` CSS Gradient Generator (/en/css-gradient-generator)

## Images

- [x] `svg-optimize` SVG Optimizer (/en/svg-optimizer)
- [x] `favicon` Favicon Generator (/en/favicon-generator)
- [x] `webp` WebP Converter (/en/webp-converter)
- [x] `qr` QR Code Generator (/en/qr-code-generator)
