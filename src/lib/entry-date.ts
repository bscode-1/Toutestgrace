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

export function ensureNotBefore(when: Date, since: Date, what: string) {
  const sinceDay = since.toISOString().slice(0, 10);
  if (when.toISOString().slice(0, 10) < sinceDay) {
    throw new Error(`Date can't be before the ${what} (${sinceDay})`);
  }
}

/** The timestamp to record: the picked day, or "now" when no day was picked. */
export function resolveWhen(entryDate?: string, since?: Date, what = "transfer date"): Date {
  let when = parseEntryDate(entryDate);
  if (when.getTime() > Date.now()) when = new Date(); // picked "today": keep the real time
  if (since) ensureNotBefore(when, since, what);
  return when;
}

type TellerLedgerDb = {
  tellerLedgerEntry: { updateMany: (args: any) => Promise<unknown> };
};

/** Gives the teller ledger row that was just written the picked date. */
export async function backdateTellerEntry(
  db: TellerLedgerDb,
  where: { tellerId: string; type: string; refType: string; refId: string },
  when: Date
) {
  await db.tellerLedgerEntry.updateMany({ where, data: { createdAt: when } });
}