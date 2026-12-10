const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const MONTH_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function parseLocalDate(dateISO: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(y || 2026, (m || 1) - 1, d || 1);
}

export function formatCardDate(dateISO: string): string {
  const dt = parseLocalDate(dateISO);
  return `${WEEKDAY_SHORT[dt.getDay()]}, ${MONTH_SHORT[dt.getMonth()]} ${dt.getDate()}`;
}

export function formatLongDate(dateISO: string): string {
  const dt = parseLocalDate(dateISO);
  return `${WEEKDAY_SHORT[dt.getDay()]}, ${MONTH_FULL[dt.getMonth()]} ${dt.getDate()}, ${dt.getFullYear()}`;
}

export function getMonthLabel(year: number, monthIndex: number): string {
  return `${MONTH_FULL[monthIndex]} ${year}`;
}
