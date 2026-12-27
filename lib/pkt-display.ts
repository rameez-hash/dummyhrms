export const PKT_TZ = 'America/New_York';

/** Calendar date YYYY-MM-DD in America/New_York, not the browser timezone. */
export function todayDatePKT(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: PKT_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatTimePKT(dateString?: string | null, withSeconds = true): string {
  if (!dateString) return withSeconds ? '--:--:--' : '--:--';
  return new Date(dateString).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    ...(withSeconds ? { second: '2-digit' as const } : {}),
    hour12: true,
    timeZone: PKT_TZ,
  });
}

export function pktHour(date: Date): number {
  const hour = new Intl.DateTimeFormat('en-US', {
    hour: 'numeric',
    hourCycle: 'h23',
    timeZone: PKT_TZ,
  }).format(date);
  return parseInt(hour, 10);
}
