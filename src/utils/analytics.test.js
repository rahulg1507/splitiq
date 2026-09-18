import { calculateAnalytics, filterExpensesByDateRange, getAvailableCurrencies } from './analytics';

function timestamp(date) {
  return { toDate: () => new Date(date) };
}

const members = ['rahul', 'aayan', 'john'];
const expenses = [
  { id: 'dinner', description: 'Dinner', amountCents: 9000, currency: 'SGD', category: 'Food', paidBy: 'rahul', splits: { rahul: 3000, aayan: 3000, john: 3000 }, occurredAt: timestamp('2026-09-01T12:00:00') },
  { id: 'taxi', description: 'Taxi', amountCents: 3000, currency: 'SGD', category: 'Transport', paidBy: 'aayan', splits: { rahul: 1500, aayan: 1500 }, occurredAt: timestamp('2026-09-10T12:00:00') },
  { id: 'movie', description: 'Movie', amountCents: 6000, currency: 'SGD', category: 'Entertainment', paidBy: 'john', splits: { rahul: 2000, aayan: 2000, john: 2000 }, occurredAt: timestamp('2026-09-18T12:00:00') },
  { id: 'usd', description: 'USD lunch', amountCents: 5000, currency: 'USD', category: 'Food & Dining', paidBy: 'rahul', splits: { rahul: 2500, aayan: 2500 }, occurredAt: timestamp('2026-09-18T12:00:00') },
];

test('returns safe zero analytics for no expenses', () => {
  const result = calculateAnalytics([], members, { range: 'all', currency: 'SGD' });
  expect(result.totalCents).toBe(0);
  expect(result.expenseCount).toBe(0);
  expect(result.categoryBreakdown).toEqual([]);
  expect(result.paidBy).toEqual({ rahul: 0, aayan: 0, john: 0 });
});

test('groups category, payer, and share totals using integer cents', () => {
  const result = calculateAnalytics(expenses, members, { range: 'all', currency: 'SGD' });
  expect(result.totalCents).toBe(18000);
  expect(result.categoryBreakdown.map((item) => [item.label, item.amountCents])).toEqual([
    ['Food & Dining', 9000], ['Entertainment', 6000], ['Transport', 3000],
  ]);
  expect(result.paidBy).toEqual({ rahul: 9000, aayan: 3000, john: 6000 });
  expect(result.shareByMember).toEqual({ rahul: 6500, aayan: 6500, john: 5000 });
});

test('keeps currency analytics separate and normalizes unknown categories to Other', () => {
  const result = calculateAnalytics([...expenses, { ...expenses[0], id: 'unknown', currency: 'SGD', category: 'Unrecognized' }], members, { range: 'all', currency: 'SGD' });
  expect(getAvailableCurrencies(expenses)).toEqual(['SGD', 'USD']);
  expect(calculateAnalytics(expenses, members, { range: 'all', currency: 'USD' }).totalCents).toBe(5000);
  expect(result.categoryBreakdown.find((item) => item.label === 'Other').amountCents).toBe(9000);
});

test('filters inclusive local calendar dates and returns largest expenses', () => {
  const filtered = filterExpensesByDateRange(expenses, { range: 'custom', startDate: '2026-09-10', endDate: '2026-09-18' });
  expect(filtered.map((expense) => expense.id)).toEqual(['taxi', 'movie', 'usd']);
  const result = calculateAnalytics(expenses, members, { range: 'custom', startDate: '2026-09-10', endDate: '2026-09-18', currency: 'SGD' });
  expect(result.largestExpenses.map((expense) => expense.id)).toEqual(['movie', 'taxi']);
  expect(result.categoryBreakdown.reduce((total, item) => total + item.percentage, 0)).toBeCloseTo(100, 2);
});

test('does not include deleted expenses that are absent from the live list', () => {
  const result = calculateAnalytics(expenses.filter((expense) => expense.id !== 'movie'), members, { range: 'all', currency: 'SGD' });
  expect(result.totalCents).toBe(12000);
  expect(result.recentExpenses.some((expense) => expense.id === 'movie')).toBe(false);
});
