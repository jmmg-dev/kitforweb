import { z } from "zod";
import { decodeEntities, encodeEntities } from "@/lib/utils/encoding/entities";
import { compressText, decompressBase64 } from "@/lib/utils/encoding/gzip";
import { convertLines } from "@/lib/utils/encoding/punycode";
import { bytesToText, formatInteger, parseInteger, textToBytes } from "@/lib/utils/encoding/radix";
import { analyzeText } from "@/lib/utils/encoding/unicode";
import { analyzeCron } from "@/lib/utils/time/cron";
import { dateDifference, shiftDate, toLocalInput } from "@/lib/utils/time/diff";
import { formatTime, parseTimeInput } from "@/lib/utils/time/timestamp";
import { isTimeZone, timeInZones, zonedTimeToUtc } from "@/lib/utils/time/zones";
import { defineTool, flag, text } from "../define";

const MAX_CHARS = 200;

export const htmlEntities = defineTool({
  description: "Encode text as HTML entities, or decode them.",
  input: {
    mode: z.enum(["encode", "decode"]).describe("What to do with the input."),
    input: text("The text or the HTML."),
    style: z.enum(["named", "decimal", "hex"]).optional().describe("Only to encode (default named)."),
    non_ascii: flag("Only to encode: also the characters outside ASCII."),
  },
  run({ mode, input, style = "named", non_ascii: nonAscii = false }) {
    const link = { main: input, direction: mode === "decode" ? "1" : "0", style, nonAscii };
    const output = mode === "decode" ? decodeEntities(input) : encodeEntities(input, { style, nonAscii });
    return { code: [{ lang: "html", text: output }], link };
  },
});

export const unicode = defineTool({
  description:
    "Inspect the characters of a text: code point, category and UTF-8 bytes. Finds invisible characters and look-alikes.",
  input: { text: text("The text to inspect.") },
  run({ text: main }, { t }) {
    const chars = analyzeText(main, MAX_CHARS);
    const invisible = chars.filter((c) => c.invisible).length;
    return {
      lines: [t("invisible", { count: invisible, total: chars.length })],
      code: [
        {
          lang: "text",
          text: chars
            .map((c) => `${c.invisible ? t("invisibleChar") : c.char}  ${c.label}  ${c.name ?? c.category}  ${c.utf8}`)
            .join("\n"),
        },
      ],
      link: { main },
    };
  },
});

export const punycode = defineTool({
  description: "Convert internationalized domains between Unicode and ASCII (xn--) in both directions.",
  input: {
    to: z.enum(["ascii", "unicode"]).describe('Target: "ascii" gives the xn-- form.'),
    domains: text("One domain per line."),
  },
  run({ to, domains }, { page }) {
    const { output, errors } = convertLines(domains, to === "ascii");
    return {
      valid: errors.length === 0,
      lines: errors.length ? [page("lineErrors", { lines: errors.join(", ") })] : [],
      code: [{ lang: "text", text: output }],
      link: { main: domains, direction: to === "ascii" ? "0" : "1" },
    };
  },
});

const RADIX = { "2": 2, "8": 8, "10": 10, "16": 16 } as const;

export const numberBase = defineTool({
  description:
    "Convert an integer between binary, octal, decimal and hexadecimal, or a text to its UTF-8 bytes and back.",
  input: {
    action: z.enum(["number", "text_to_bytes", "bytes_to_text"]).describe("What to convert."),
    input: text("The number, the text or the bytes."),
    radix: z.enum(["2", "8", "10", "16"]).optional().describe("Base of the number (default 10)."),
    byte_format: z.enum(["hex", "binary", "decimal"]).optional().describe("Format of the bytes (default hex)."),
  },
  run({ action, input, radix: r = "10", byte_format: format = "hex" }, { t, page }) {
    if (action === "number") {
      const radix = RADIX[r];
      const link = { mode: "number", source: { radix, text: input } };
      const n = parseInteger(input, radix);
      if (!n.ok) return { valid: false, lines: [page("invalidDigits", { base: radix })], link };
      const lines = Object.values(RADIX).map((base) => t("base", { base, value: formatInteger(n.value, base) }));
      return { valid: true, lines, link };
    }
    const toText = action === "bytes_to_text";
    const link = { mode: "text", main: input, direction: toText ? "toText" : "toBytes", format };
    if (!toText) return { valid: true, code: [{ lang: "text", text: textToBytes(input, format) }], link };
    const decoded = bytesToText(input, format);
    if (!decoded.ok) return { valid: false, lines: [page(`errors.${decoded.error}`)], link };
    return { valid: true, code: [{ lang: "text", text: decoded.text }], link };
  },
});

export const gzip = defineTool({
  description: "Compress text with gzip or deflate into Base64, or decompress it.",
  input: {
    mode: z.enum(["compress", "decompress"]).describe("What to do with the input."),
    input: text("The text, or the compressed data in Base64."),
    format: z.enum(["gzip", "deflate", "deflate-raw"]).optional().describe("Default: gzip; detected when reading."),
  },
  async run({ mode, input, format }, { t, page }) {
    if (mode === "compress") {
      const r = await compressText(input, format ?? "gzip");
      const link = { main: input, direction: "0", format: format ?? "gzip" };
      return { lines: [`${r.inputBytes} → ${r.outputBytes} bytes`], code: [{ lang: "text", text: r.base64 }], link };
    }
    const link = { main: input, direction: "1", format: format ?? "auto" };
    const r = await decompressBase64(input, format ?? "auto");
    if (!r.ok) return { valid: false, lines: [page(`errors.${r.error}`)], link };
    return { valid: true, lines: [t("format", { format: r.format })], code: [{ lang: "text", text: r.text }], link };
  },
});

export const timestamp = defineTool({
  description: "Convert a Unix timestamp or a date into every usual format.",
  input: {
    input: text("The timestamp or the date."),
    unit: z.enum(["auto", "s", "ms", "us", "ns"]).optional().describe("Unit of the timestamp (default auto)."),
  },
  run({ input, unit = "auto" }, { locale, page }) {
    const link = { main: input, unit };
    const r = parseTimeInput(input, unit);
    if (!r.ok) return { valid: false, lines: [page(`errors.${r.error}`)], link };
    const { seconds, milliseconds, iso, utc, relative, dayOfWeek, week } = formatTime(
      r.date,
      locale,
      new Date(),
      "UTC",
    );
    const data = { seconds, milliseconds, iso, utc, relative, dayOfWeek, week };
    return { valid: true, code: [{ lang: "json", text: JSON.stringify(data, null, 2) }], link };
  },
});

export const timezones = defineTool({
  description: "Convert a date and time from one time zone to others.",
  input: {
    local: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Expected YYYY-MM-DDTHH:mm")
      .describe("Date and time in the source zone, as YYYY-MM-DDTHH:mm."),
    from: z.string().max(60).describe("Source IANA zone, such as Europe/Madrid."),
    to: z.array(z.string().max(60)).min(1).max(20).describe("Target IANA zones."),
  },
  run({ local, from: reference, to }, { locale, t }) {
    const unknown = [reference, ...to].filter((zone) => !isTimeZone(zone));
    if (unknown.length) return { valid: false, lines: [t("unknownZones", { list: unknown.join(", ") })] };
    const zones = [...new Set([reference, ...to])];
    const link = { zones: JSON.stringify(zones), reference, local };
    const date = zonedTimeToUtc(local, reference);
    if (!date) return { valid: false, lines: [t("invalidDate")] };
    const lines = timeInZones(date, zones, locale, reference).map(
      (z) => `${z.zone}: ${z.date} ${z.time} (${z.offset})`,
    );
    return { valid: true, lines, link };
  },
});

const localDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/, "Expected YYYY-MM-DD or YYYY-MM-DDTHH:mm")
  .describe("YYYY-MM-DD or YYYY-MM-DDTHH:mm.");
const withTime = (date: string) => (date.includes("T") ? date : `${date}T00:00`);
const amount = z.number().int().min(0).max(100_000).optional();

export const dateDiff = defineTool({
  description: "Calculate the time between two dates, or add time to a date or subtract it.",
  input: {
    action: z.enum(["difference", "add", "subtract"]).describe("What to calculate."),
    start: localDate,
    end: localDate.optional().describe("Only for difference: YYYY-MM-DD or YYYY-MM-DDTHH:mm."),
    years: amount,
    months: amount,
    weeks: amount,
    days: amount,
    hours: amount,
    minutes: amount,
  },
  run({ action, start: from, end: to, ...amounts }, { locale, t }) {
    const start = withTime(from);
    if (action === "difference") {
      if (!to) return { valid: false, lines: [t("required", { name: "end" })] };
      const end = withTime(to);
      const { parts, totalDays, businessDays } = dateDifference(new Date(start), new Date(end));
      const detail = Object.entries(parts).map(([units, n]) =>
        // "years" → "year", the name Intl gives the unit.
        new Intl.NumberFormat(locale, { style: "unit", unit: units.slice(0, -1), unitDisplay: "long" }).format(n),
      );
      return {
        lines: [detail.join(", "), t("workingDays", { days: totalDays, working: businessDays })],
        link: { start, end },
      };
    }
    const result = shiftDate(new Date(start), amounts, action === "subtract");
    const units = ["years", "months", "weeks", "days", "hours", "minutes"] as const;
    const texts = Object.fromEntries(units.map((u) => [u, String(amounts[u] ?? 0)]));
    return { lines: [toLocalInput(result)], link: { base: start, op: action, amounts: texts } };
  },
});

export const cron = defineTool({
  description: "Validate a cron expression, describe it in words and list its next runs.",
  input: {
    expression: z.string().min(1).max(200).describe("5 or 6 fields, or a macro such as @daily."),
  },
  run({ expression }, { locale, t }) {
    const link = { main: expression, zone: "UTC" };
    const r = analyzeCron(expression, locale, { count: 5, tz: "UTC" });
    if (!r.ok) return { valid: false, lines: [r.error], link };
    return { valid: true, lines: [r.description, ...r.next.map((d) => t("nextRun", { date: d.toISOString() }))], link };
  },
});
