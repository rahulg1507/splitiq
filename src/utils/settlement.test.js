import { applySettlements, calculateBalances, calculateSettlementsByCurrency, minimumTransactions } from './settlement';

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

test('matches the expected simplified payments and keeps ordering deterministic', () => {
  expect(minimumTransactions({ rahul: 4500, aayan: -1500, john: -3000 })).toEqual([
    { from: 'aayan', to: 'rahul', amountCents: 1500 },
    { from: 'john', to: 'rahul', amountCents: 3000 },
  ]);
  expect(minimumTransactions({ john: -3000, rahul: 4500, aayan: -1500 })).toEqual([
    { from: 'aayan', to: 'rahul', amountCents: 1500 },
    { from: 'john', to: 'rahul', amountCents: 3000 },
  ]);
});

test('separates currencies and never creates cross-currency transfers', () => {
  expect(calculateSettlementsByCurrency({ SGD: { a: 1000, b: -1000 }, USD: { a: -500, b: 500 } })).toEqual([
    { currency: 'SGD', from: 'b', to: 'a', amountCents: 1000 },
    { currency: 'USD', from: 'a', to: 'b', amountCents: 500 },
  ]);
});

test('adjusts balances after partial and full recorded payments', () => {
  const balances = { a: 3000, b: -3000 };
  expect(applySettlements(balances, [{ from: 'b', to: 'a', amountMinor: 1000 }])).toEqual({ a: 2000, b: -2000 });
  expect(applySettlements(balances, [{ from: 'b', to: 'a', amountMinor: 3000 }])).toEqual({ a: 0, b: 0 });
  expect(minimumTransactions(applySettlements(balances, [{ from: 'b', to: 'a', amountMinor: 3000 }]))).toEqual([]);
});

test('rejects unbalanced input instead of producing incorrect payments', () => {
  expect(() => minimumTransactions({ a: 1000, b: -900 })).toThrow('Balances must add up to zero.');
});
