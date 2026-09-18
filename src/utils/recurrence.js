function pad(value) {
  return String(value).padStart(2, '0');
}

export function dateKeyFromDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? date : null;
}

export function todayDateKey(now = new Date()) {
  return dateKeyFromDate(now);
}

export function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

export function getNextOccurrence(dateKey, frequency, startDate = dateKey) {
  const current = parseDateKey(dateKey);
  const anchor = parseDateKey(startDate) || current;
  if (!current || !anchor) return null;
  if (frequency === 'weekly') {
    const next = new Date(current.getFullYear(), current.getMonth(), current.getDate() + 7);
    return dateKeyFromDate(next);
  }
  if (frequency === 'monthly') {
    const nextMonth = current.getMonth() + 1;
    const year = current.getFullYear() + Math.floor(nextMonth / 12);
    const month = nextMonth % 12;
    return `${year}-${pad(month + 1)}-${pad(Math.min(anchor.getDate(), daysInMonth(year, month)))}`;
  }
  if (frequency === 'yearly') {
    const year = current.getFullYear() + 1;
    return `${year}-${pad(anchor.getMonth() + 1)}-${pad(Math.min(anchor.getDate(), daysInMonth(year, anchor.getMonth())))}`;
  }
  return null;
}

export function isRecurringExpenseDue(template, dateKey = todayDateKey()) {
  return Boolean(template?.active && template.nextOccurrenceDate && template.nextOccurrenceDate <= dateKey && (!template.endDate || template.nextOccurrenceDate <= template.endDate));
}

export function getDueOccurrences(template, dateKey = todayDateKey(), maximum = 24) {
  if (!template?.active || !template.nextOccurrenceDate || !template.frequency) return [];
  const occurrences = [];
  let next = template.nextOccurrenceDate;
  while (next && next <= dateKey && occurrences.length < maximum) {
    if (template.endDate && next > template.endDate) break;
    occurrences.push(next);
    next = getNextOccurrence(next, template.frequency, template.startDate);
  }
  return occurrences;
}

export function getOccurrenceId(recurringId, occurrenceDate) {
  return `${recurringId}_${occurrenceDate}`;
}

export function getDateForTimestamp(dateKey) {
  const date = parseDateKey(dateKey);
  if (!date) return null;
  date.setHours(12, 0, 0, 0);
  return date;
}
