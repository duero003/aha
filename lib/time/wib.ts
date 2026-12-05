const WIB_OFFSET_MS = 7 * 60 * 60 * 1000; // Asia/Jakarta, no DST

/** "YYYY-MM-DD" of the given instant in WIB. */
export function wibDate(d: Date): string {
  return new Date(d.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** [start, end) of the WIB day containing d, as UTC instants. */
export function wibDayBounds(d: Date): { start: Date; end: Date } {
  const day = wibDate(d);
  const start = new Date(Date.parse(`${day}T00:00:00.000Z`) - WIB_OFFSET_MS);
  return { start, end: new Date(start.getTime() + 24 * 3600 * 1000) };
}

/** [start, end) of the Monday-Sunday WIB week containing d. */
export function wibWeekBounds(d: Date): { start: Date; end: Date } {
  const { start: dayStart } = wibDayBounds(d);
  const shifted = new Date(dayStart.getTime() + WIB_OFFSET_MS);
  const dow = shifted.getUTCDay(); // 0 = Sunday
  const sinceMonday = (dow + 6) % 7;
  const start = new Date(dayStart.getTime() - sinceMonday * 24 * 3600 * 1000);
  return { start, end: new Date(start.getTime() + 7 * 24 * 3600 * 1000) };
}
