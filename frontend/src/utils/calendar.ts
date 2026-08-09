export function isoKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/**
 * Builds a Monday-first month grid as a flat array of 7*N cells, where N
 * is however many weeks the month spans. Leading/trailing days outside
 * the month are `null` so the caller can render empty cells for them.
 */
export function buildMonthGrid(monthDate: Date): (Date | null)[] {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const startWeekday = (firstDay.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (Date | null)[] = [];
  for (let i = 0; i < startWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}
