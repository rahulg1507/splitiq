import { applySettlements, calculateBalances, minimumTransactions } from './settlement';

function settledBalances(balances, transactions) {
  const result = { ...balances };
  transactions.forEach(({ from, to, amountCents }) => {
    result[from] += amountCents;
    result[to] -= amountCents;
  });
  return result;
}

test('settles a two-person debt', () => {
  const balances = calculateBalances([{ amountCents: 1000, paidBy: 'alex', splits: { alex: 0, jamie: 1000 } }], ['alex', 'jamie']);
  expect(minimumTransactions(balances)).toEqual([{ from: 'jamie', to: 'alex', amountCents: 1000 }]);
});

test('recognizes a three-person cycle as already settled', () => {
  const expenses = [
    { amountCents: 300, paidBy: 'a', splits: { a: 100, b: 100, c: 100 } },
    { amountCents: 300, paidBy: 'b', splits: { a: 100, b: 100, c: 100 } },
    { amountCents: 300, paidBy: 'c', splits: { a: 100, b: 100, c: 100 } },
  ];
  expect(minimumTransactions(calculateBalances(expenses, ['a', 'b', 'c']))).toEqual([]);
});

test('settles multiple creditors and debtors exactly', () => {
  const balances = { a: 500, b: 300, c: -400, d: -400 };
  const transactions = minimumTransactions(balances);
  expect(transactions).toHaveLength(3);
  expect(settledBalances(balances, transactions)).toEqual({ a: 0, b: 0, c: 0, d: 0 });
});

test('finds fewer transactions than a greedy first-match strategy', () => {
  const balances = { a: -500, b: -300, c: 200, d: 100, e: 300, f: 200 };
  const transactions = minimumTransactions(balances);
  expect(transactions).toHaveLength(4);
  expect(settledBalances(balances, transactions)).toEqual({ a: 0, b: 0, c: 0, d: 0, e: 0, f: 0 });
});

test('returns no transactions when everyone is settled', () => {
  expect(minimumTransactions({ alex: 0, jamie: 0 })).toEqual([]);
});

test('keeps rounding in integer cents', () => {
  const balances = calculateBalances([{ amountCents: 100, paidBy: 'alex', splits: { alex: 34, jamie: 33, sam: 33 } }], ['alex', 'jamie', 'sam']);
  expect(balances).toEqual({ alex: 66, jamie: -33, sam: -33 });
  const transactions = minimumTransactions(balances);
  expect(settledBalances(balances, transactions)).toEqual({ alex: 0, jamie: 0, sam: 0 });
  expect(transactions.every((transaction) => Number.isInteger(transaction.amountCents))).toBe(true);
});

test('never creates self-payments and applies existing settlements', () => {
  const balances = { alex: 1000, jamie: -1000 };
  const adjusted = applySettlements(balances, [{ from: 'jamie', to: 'alex', amountCents: 400 }]);
  const transactions = minimumTransactions(adjusted);
  expect(transactions.every(({ from, to }) => from !== to)).toBe(true);
  expect(transactions).toEqual([{ from: 'jamie', to: 'alex', amountCents: 600 }]);
});

test('preserves the total and clears every resulting balance', () => {
  const balances = { a: 750, b: -250, c: -500 };
  const transactions = minimumTransactions(balances);
  expect(transactions.reduce((total, transaction) => total + transaction.amountCents, 0)).toBe(750);
  expect(settledBalances(balances, transactions)).toEqual({ a: 0, b: 0, c: 0 });
});
