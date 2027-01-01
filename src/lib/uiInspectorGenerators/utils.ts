export function shortClassName(className: string): string {
  const parts = className.split(".");
  return parts[parts.length - 1] || className || "View";
}

export function shortResourceId(resourceId: string): string {
  const idx = resourceId.indexOf(":id/");
  return idx >= 0 ? resourceId.slice(idx + 4) : resourceId;
}

export function escapeXPathValue(val: string): string {
  return val.replace(/"/g, '\\"');
}

export function escapeSingleQuote(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export function escapeDoubleQuote(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export function escapeMarkdownCell(val: string): string {
  return val.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

export function escapeGherkinText(val: string): string {
  return val.replace(/"/g, "'").replace(/\r?\n/g, " ").trim();
}

export function toSnakeCase(input: string, fallback: string): string {
  const cleaned = input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toLowerCase();
  const base = cleaned || fallback;
  return /^[0-9]/.test(base) ? `el_${base}` : base;
}

export function toCamelCase(snake: string): string {
  return snake.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

export function toPascalCase(input: string, fallback = "Screen"): string {
  const snake = toSnakeCase(input, fallback);
  const camel = toCamelCase(snake);
  return camel ? camel.charAt(0).toUpperCase() + camel.slice(1) : fallback;
}
