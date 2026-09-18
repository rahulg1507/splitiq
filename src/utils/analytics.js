import { normalizeCategory } from './categories';

function pad(value) {
  return String(value).padStart(2, '0');
}

export function dateKeyFromDate(date) {
  return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
}

export function expenseDateKey(expense) {
  const timestamp = expense?.occurredAt || expense?.createdAt;
  if (!timestamp?.toDate) return '';
  return dateKeyFromDate(timestamp.toDate());
}

function parseDateKey(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function lastDayOfMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0);
}

export function getDateRange(range = 'this-month', now = new Date(), customStart = '', customEnd = '') {
  if (range === 'all') return { start: '', end: '', label: 'All time' };
  if (range === 'custom') return { start: customStart || customEnd, end: customEnd || customStart, label: 'Custom range' };
  if (range === 'last-month') {
    const month = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return { start: dateKeyFromDate(month), end: dateKeyFromDate(lastDayOfMonth(month.getFullYear(), month.getMonth())), label: 'Last month' };
  }
  if (range === 'last-3-months') {
    const start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    return { start: dateKeyFromDate(start), end: dateKeyFromDate(now), label: 'Last 3 months' };
  }
  if (range === 'this-year') return { start: now.getFullYear() + '-01-01', end: dateKeyFromDate(now), label: 'This year' };
  return { start: dateKeyFromDate(new Date(now.getFullYear(), now.getMonth(), 1)), end: dateKeyFromDate(now), label: 'This month' };
}

export function filterExpensesByDateRange(expenses = [], rangeOptions = {}) {
  const { range = 'all', now = new Date(), startDate = '', endDate = '' } = rangeOptions;
  const bounds = getDateRange(range, now, startDate, endDate);
  return (expenses || []).filter((expense) => {
    const dateKey = expenseDateKey(expense);
    if (!dateKey) return false;
    return (!bounds.start || dateKey >= bounds.start) && (!bounds.end || dateKey <= bounds.end);
  });
}

export function getAvailableCurrencies(expenses = []) {
  return [...new Set((expenses || []).map((expense) => expense.currency).filter(Boolean))];
}

function validAmount(expense) {
  return Number.isInteger(Number(expense?.amountCents)) && Number(expense.amountCents) > 0;
}

function percentage(amount, total) {
  return total ? Math.round((amount / total) * 10000) / 100 : 0;
}

function compareNewest(first, second) {
  const firstDate = expenseDateKey(first);
  const secondDate = expenseDateKey(second);
  if (firstDate !== secondDate) return secondDate.localeCompare(firstDate);
  return String(second.id || '').localeCompare(String(first.id || ''));
}

function compareLargest(first, second) {
  if (Number(second.amountCents) !== Number(first.amountCents)) return Number(second.amountCents) - Number(first.amountCents);
  return String(first.id || '').localeCompare(String(second.id || ''));
}

function startOfWeek(date) {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = result.getDay();
  result.setDate(result.getDate() - (day === 0 ? 6 : day - 1));
  return result;
}

function timelineBucket(dateKey, granularity) {
  const date = parseDateKey(dateKey);
  if (!date) return { key: dateKey, label: dateKey };
  if (granularity === 'month') {
    return { key: dateKey.slice(0, 7), label: date.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }) };
  }
  if (granularity === 'week') {
    const week = startOfWeek(date);
    return { key: dateKeyFromDate(week), label: week.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) };
  }
  return { key: dateKey, label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) };
}

function chooseGranularity(filteredExpenses, bounds) {
  const dateKeys = filteredExpenses.map(expenseDateKey).filter(Boolean).sort();
  const start = parseDateKey(bounds.start) || parseDateKey(dateKeys[0]);
  const end = parseDateKey(bounds.end) || parseDateKey(dateKeys[dateKeys.length - 1]);
  if (!start || !end) return 'day';
  const days = Math.max(1, Math.round((end - start) / 86400000));
  return days <= 45 ? 'day' : days <= 180 ? 'week' : 'month';
}

export function calculateAnalytics(expenses = [], memberIds = [], options = {}) {
  const currency = options.currency || getAvailableCurrencies(expenses)[0] || 'SGD';
  const dateRange = getDateRange(options.range || 'this-month', options.now || new Date(), options.startDate, options.endDate);
  const filteredExpenses = filterExpensesByDateRange(expenses, options).filter((expense) => expense.currency === currency && validAmount(expense));
  const totalCents = filteredExpenses.reduce((total, expense) => total + Number(expense.amountCents), 0);
  const categories = {};
  const paidBy = Object.fromEntries(memberIds.map((userId) => [userId, 0]));
  const shareByMember = Object.fromEntries(memberIds.map((userId) => [userId, 0]));

  filteredExpenses.forEach((expense) => {
    const category = normalizeCategory(expense.category);
    if (!categories[category]) categories[category] = { label: category, amountCents: 0, count: 0, percentage: 0 };
    categories[category].amountCents += Number(expense.amountCents);
    categories[category].count += 1;
    if (expense.paidBy) paidBy[expense.paidBy] = (paidBy[expense.paidBy] || 0) + Number(expense.amountCents);
    Object.entries(expense.splits || {}).forEach(([userId, amountCents]) => {
      if (Number.isInteger(Number(amountCents)) && Number(amountCents) >= 0) shareByMember[userId] = (shareByMember[userId] || 0) + Number(amountCents);
    });
  });

  const categoryBreakdown = Object.values(categories).map((category) => ({ ...category, percentage: percentage(category.amountCents, totalCents) })).sort((first, second) => second.amountCents - first.amountCents || first.label.localeCompare(second.label));
  const timelineGranularity = chooseGranularity(filteredExpenses, dateRange);
  const timelineMap = {};
  filteredExpenses.forEach((expense) => {
    const bucket = timelineBucket(expenseDateKey(expense), timelineGranularity);
    if (!timelineMap[bucket.key]) timelineMap[bucket.key] = { ...bucket, amountCents: 0, count: 0 };
    timelineMap[bucket.key].amountCents += Number(expense.amountCents);
    timelineMap[bucket.key].count += 1;
  });
  const timeline = Object.values(timelineMap).sort((first, second) => first.key.localeCompare(second.key));
  const recentExpenses = [...filteredExpenses].sort(compareNewest).slice(0, 10);
  const largestExpenses = [...filteredExpenses].sort(compareLargest).slice(0, 5);

  return {
    currency,
    dateRange,
    expenses: filteredExpenses,
    totalCents,
    averageCents: filteredExpenses.length ? Math.round(totalCents / filteredExpenses.length) : 0,
    expenseCount: filteredExpenses.length,
    largestExpense: largestExpenses[0] || null,
    categoryBreakdown,
    paidBy,
    shareByMember,
    timeline,
    timelineGranularity,
    recentExpenses,
    largestExpenses,
  };
}
