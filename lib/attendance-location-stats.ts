type WorkLocationRecord = {
  status: string;
  workLocation?: string | null;
};

/** Count present / half-day rows by work location (default OFFICE). */
export function countWorkLocationStats(records: WorkLocationRecord[]) {
  let office = 0;
  let remote = 0;
  let hybrid = 0;

  for (const record of records) {
    if (record.status !== 'PRESENT' && record.status !== 'HALF_DAY') continue;
    const loc = (record.workLocation || 'OFFICE').toUpperCase();
    if (loc === 'REMOTE') remote++;
    else if (loc === 'HYBRID') hybrid++;
    else office++;
  }

  return { office, remote, hybrid };
}

export function formatWorkLocationLabel(value: string | null | undefined): string {
  const loc = (value || 'OFFICE').toUpperCase();
  if (loc === 'REMOTE') return 'Remote';
  if (loc === 'HYBRID') return 'Hybrid';
  return 'Office';
}
