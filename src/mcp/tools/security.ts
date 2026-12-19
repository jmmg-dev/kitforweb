import { z } from "zod";
import { generateUuids, inspectUuid } from "@/lib/utils/crypto/uuid";
import { decodeBase64, encodeBase64 } from "@/lib/utils/encoding/base64";
import { jwtAlgorithms } from "@/lib/utils/jwt/sign";
import { defineTool, flag, onPage, text } from "../define";

// The tools that handle secrets only return their page, with its options set: the secret is
// written there and never reaches this server.

export const jwtDecoder = defineTool({
  description:
    "Get the page where the user decodes a JWT and checks its signature. It does not take the token: the user pastes it in their browser.",
  input: {},
  run: () => onPage("The user pastes the token on the page."),
});

export const jwtGenerator = defineTool({
  description:
    "Get the page where the user creates a signed JWT, with the algorithm and the expiry already set. It does not take the payload or the key: the user writes them in their browser.",
  input: {
    algorithm: z.enum(jwtAlgorithms).optional().describe("Signature algorithm (default HS256)."),
    expires_in_minutes: z.number().int().min(1).max(5_256_000).optional().describe("Default: 60."),
    include_iat: flag("Add the iat claim (default true)."),
    key_id: z.string().max(200).optional().describe("The kid header."),
  },
  run: ({ algorithm: alg = "HS256", expires_in_minutes: minutes = 60, include_iat: iat = true, key_id: kid = "" }) =>
    onPage("The user writes the payload and the key on the page.", { alg, iat, expMinutes: String(minutes), kid }),
});

export const base64 = defineTool({
  description:
    "Encode text as Base64 or decode Base64 into text (UTF-8, standard or URL-safe alphabet, with or without the data: prefix). Files and images are opened on the page.",
  input: {
    mode: z.enum(["encode", "decode"]).describe("What to do with the input."),
    input: text("The text to encode or the Base64 to decode. Never a token or a password."),
    url_safe: flag("Only to encode: URL-safe alphabet without padding."),
  },
  run({ mode, input, url_safe: urlSafe = false }) {
    const link = { main: input, mode, urlSafe };
    if (mode === "encode") return { valid: true, code: [{ lang: "text", text: encodeBase64(input, urlSafe) }], link };
    const r = decodeBase64(input);
    if (!r.ok) {
      const error = r.error === "alphabet" ? "It has characters that are not Base64." : "Its length is not valid.";
      return { valid: false, lines: [error], link };
    }
    if (r.text !== null) return { valid: true, code: [{ lang: "text", text: r.text }], link };
    const size = `${r.bytes.length} bytes`;
    return { valid: true, lines: [`Binary content (${r.mime ?? "unknown type"}, ${size}): the page opens it.`], link };
  },
});

export const hash = defineTool({
  description:
    "Get the page where the user calculates the MD5 and SHA hashes of a text or a file, or compares one. It does not take the content.",
  input: {},
  run: () => onPage("The user writes the text or opens the file on the page."),
});

export const hmac = defineTool({
  description:
    "Get the page where the user calculates an HMAC, with its options set. It does not take the message or the key.",
  input: {
    algorithm: z.enum(["SHA-1", "SHA-256", "SHA-384", "SHA-512"]).optional().describe("Default: SHA-256."),
    key_encoding: z.enum(["utf8", "hex", "base64"]).optional().describe("Default: utf8."),
  },
  run: ({ algorithm = "SHA-256", key_encoding: encoding = "utf8" }) =>
    onPage("The user writes the message and the key on the page.", { algorithm, encoding }),
});

export const bcrypt = defineTool({
  description:
    "Get the page where the user hashes a password with bcrypt or checks one, with the cost already set. It does not take the password.",
  input: { cost: z.number().int().min(4).max(15).optional().describe("Cost factor (default 10).") },
  run: ({ cost = 10 }) => onPage("The user writes the password on the page.", { cost }),
});

export const passwordGenerator = defineTool({
  description:
    "Get the page that generates passwords or secret keys, with its options already set. The values are generated in the user's browser, so they never appear in this conversation.",
  input: {
    mode: z.enum(["password", "secret"]).optional().describe("Passwords (default), or a random key for a .env file."),
    length: z.number().int().min(8).max(128).optional().describe("Password length (default 20)."),
    lowercase: flag("Default: true."),
    uppercase: flag("Default: true."),
    digits: flag("Default: true."),
    symbols: flag("Default: true."),
    exclude_ambiguous: flag("Leave out the characters that look alike (l, 1, O, 0)."),
    count: z.number().int().min(1).max(50).optional().describe("How many passwords (default 5)."),
    secret_bytes: z.number().int().min(8).max(1024).optional().describe("Size of the secret key (default 32)."),
    secret_format: z.enum(["hex", "base64", "base64url"]).optional().describe("Default: hex."),
    env_name: z.string().min(1).max(100).optional().describe("Variable of the secret key (default SECRET_KEY)."),
  },
  run: (args) =>
    onPage("The page generates the values.", {
      mode: args.mode ?? "password",
      length: args.length ?? 20,
      sets: {
        lower: args.lowercase ?? true,
        upper: args.uppercase ?? true,
        digits: args.digits ?? true,
        symbols: args.symbols ?? true,
      },
      excludeAmbiguous: args.exclude_ambiguous ?? false,
      count: String(args.count ?? 5),
      bytes: String(args.secret_bytes ?? 32),
      format: args.secret_format ?? "hex",
      envName: args.env_name ?? "SECRET_KEY",
    }),
});

export const uuid = defineTool({
  description: "Generate UUIDs (version 4 or 7), or validate one and read its version, variant and date.",
  input: {
    check: z.string().max(100).optional().describe("A UUID to validate. Leave it out to generate new ones."),
    version: z.enum(["4", "7"]).optional().describe("4, random (default), or 7, sortable by time."),
    count: z.number().int().min(1).max(100).optional().describe("Default: 5."),
    uppercase: flag("In upper case."),
    hyphens: flag("With hyphens (default true)."),
    braces: flag("Between braces."),
  },
  run({ check = "", version: v = "4", count = 5, uppercase = false, hyphens = true, braces = false }) {
    const version = v === "7" ? 7 : 4;
    const link = { version, count: String(count), uppercase, hyphens, braces, check };
    if (!check) {
      const ids = generateUuids(version, count, { uppercase, hyphens, braces });
      return { code: [{ lang: "text", text: ids.join("\n") }], link };
    }
    const info = inspectUuid(check);
    if (!info) return { valid: false, lines: ["It is not a UUID."], link };
    const date = info.timestamp ? `, created ${info.timestamp.toISOString()}` : "";
    return { valid: true, lines: [`${info.canonical}: version ${info.version}, variant ${info.variant}${date}`], link };
  },
});

export const keypair = defineTool({
  description:
    "Get the page that generates RSA, EC or Ed25519 key pairs, or converts keys between PEM and JWK, with its options set. It does not take or return keys.",
  input: {
    mode: z.enum(["generate", "convert"]).optional().describe("Default: generate."),
    type: z.enum(["RSA", "EC", "Ed25519"]).optional().describe("Default: EC."),
    rsa_size: z.enum(["2048", "3072", "4096"]).optional().describe("Only for RSA (default 2048)."),
    curve: z.enum(["P-256", "P-384", "P-521"]).optional().describe("Only for EC (default P-256)."),
  },
  run: ({ mode = "generate", type = "EC", rsa_size: size = "2048", curve = "P-256" }) =>
    onPage("The keys are generated or pasted on the page.", { mode, type, rsaSize: Number(size), curve }),
});

export const x509 = defineTool({
  description:
    "Get the page where the user reads an X.509 certificate: subject, issuer, validity and domains. It does not take the certificate.",
  input: {},
  run: () => onPage("The user pastes the certificate on the page."),
});
