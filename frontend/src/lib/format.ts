/** Format a salary range into a compact, human-readable string. */
export function formatSalary(
  min: number | null,
  max: number | null,
  currency = "USD",
): string | null {
  if (min == null && max == null) return null;

  const symbol = currencySymbol(currency);
  const short = (value: number) =>
    value >= 1000 ? `${Math.round(value / 1000)}k` : `${value}`;

  if (min != null && max != null) return `${symbol}${short(min)} – ${symbol}${short(max)}`;
  if (min != null) return `${symbol}${short(min)}+`;
  return `up to ${symbol}${short(max as number)}`;
}

function currencySymbol(currency: string): string {
  switch (currency) {
    case "USD":
      return "$";
    case "EUR":
      return "€";
    case "GBP":
      return "£";
    default:
      return `${currency} `;
  }
}

/** ISO date -> short locale date (e.g. "12 Mar 2026"). */
export function formatDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** "Jane Doe" -> "JD" for avatars. */
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/** Title-cases a lowercase enum value ("full-time" -> "Full-time"). */
export function humanize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
