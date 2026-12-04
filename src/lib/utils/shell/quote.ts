/**
 * Quotes a shell argument for bash only when it needs it. Single quotes keep the
 * text as it is; double quotes are used when the text has a single quote and
 * nothing bash would change inside them, or when `expand` asks for $VAR to work.
 */
export function shellQuote(value: string, { expand = false } = {}): string {
  if (/^[\w@%+=:,./-]+$/.test(value)) return value;
  if ((expand && value.includes("$")) || (value.includes("'") && !/[$`"\\!]/.test(value)))
    return `"${value.replace(/(["\\`])/g, "\\$1")}"`;
  return `'${value.replace(/'/g, `'\\''`)}'`;
}
