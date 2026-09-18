import {
  calculateEqualSplit,
  calculateExactSplit,
  calculateGroupBalances,
  calculatePercentageSplit,
  parseAmountToCents,
} from './expenseCalculations';

test('splits uneven cents deterministically and preserves the total', () => {
  expect(calculateEqualSplit(1000, ['a', 'b', 'c'])).toEqual({ a: 334, b: 333, c: 333 });
});

test('validates exact shares and preserves integer cents', () => {
  expect(calculateExactSplit(1000, { a: 500, b: 300, c: 200 })).toEqual({ a: 500, b: 300, c: 200 });
  expect(() => calculateExactSplit(1000, { a: 500, b: 300, c: 100 })).toThrow();
});

test('converts percentages to cents with deterministic remainder allocation', () => {
  const shares = calculatePercentageSplit(1000, { a: 5000, b: 3000, c: 2000 });
  expect(shares).toEqual({ a: 500, b: 300, c: 200 });
  expect(Object.values(shares).reduce((total, value) => total + value, 0)).toBe(1000);
});

test('calculates raw balances independently for each currency', () => {
  const balances = calculateGroupBalances([
    { currency: 'SGD', amountCents: 9000, paidBy: 'a', splits: { a: 3000, b: 3000, c: 3000 } },
    { currency: 'SGD', amountCents: 3000, paidBy: 'b', splits: { a: 1500, b: 1500 } },
    { currency: 'USD', amountCents: 1000, paidBy: 'c', splits: { a: 500, c: 500 } },
  ], ['a', 'b', 'c']);
  expect(balances.SGD).toEqual({ a: 4500, b: -1500, c: -3000 });
  expect(balances.USD).toEqual({ a: -500, b: 0, c: 500 });
});

test('supports zero balances and strict amount parsing', () => {
  expect(parseAmountToCents('12.50')).toBe(1250);
  expect(parseAmountToCents('12.345')).toBeNull();
  expect(calculateGroupBalances([{ amountCents: 100, paidBy: 'a', splits: { a: 100 } }], ['a'])).toEqual({ SGD: { a: 0 } });
});
