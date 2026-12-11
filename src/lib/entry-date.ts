export function todayLocal(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// server: "YYYY-MM-DD" -> Date (noon UTC so timezones never shift the day)
export function parseEntryDate(value?: string): Date {
  if (!value) return new Date();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error("Invalid date");
  const d = new Date(`${value}T12:00:00.000Z`);
  if (isNaN(d.getTime())) throw new Error("Invalid date");
  const latest = new Date(Date.now() + 14 * 3600 * 1000).toISOString().slice(0, 10);
  if (value > latest) throw new Error("Date cannot be in the future");
  return d;
}