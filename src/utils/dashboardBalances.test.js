import { calculateDashboardBalances } from './dashboardBalances';

const groups = [
  { id: 'group-a', members: ['user', 'other'] },
];

function calculate(groupList, expensesByGroup, settlementsByGroup) {
  return calculateDashboardBalances(groupList, expensesByGroup, settlementsByGroup, 'user');
}

test('aggregates a positive balance as owed to the user', () => {
  const result = calculate(groups, { 'group-a': [{ currency: 'SGD', amountCents: 9000, paidBy: 'user', splits: { user: 4500, other: 4500 } }] }, {});
  expect(result.byCurrency.SGD).toEqual({ owedToYou: 4500, youOwe: 0, net: 4500 });
});

test('aggregates a negative balance as money the user owes', () => {
  const result = calculate(groups, { 'group-a': [{ currency: 'SGD', amountCents: 6000, paidBy: 'other', splits: { user: 3000, other: 3000 } }] }, {});
  expect(result.byCurrency.SGD).toEqual({ owedToYou: 0, youOwe: 3000, net: -3000 });
});

test('adds positive and negative balances across groups in one currency', () => {
  const result = calculate([
    ...groups,
    { id: 'group-b', members: ['user', 'other'] },
  ], {
    'group-a': [{ currency: 'SGD', amountCents: 9000, paidBy: 'user', splits: { user: 4500, other: 4500 } }],
    'group-b': [{ currency: 'SGD', amountCents: 3000, paidBy: 'other', splits: { user: 1500, other: 1500 } }],
  }, {});
  expect(result.byCurrency.SGD).toEqual({ owedToYou: 4500, youOwe: 1500, net: 3000 });
});

test('keeps currencies separate', () => {
  const result = calculate([
    ...groups,
    { id: 'group-b', members: ['user', 'other'] },
  ], {
    'group-a': [{ currency: 'SGD', amountCents: 9000, paidBy: 'user', splits: { user: 4500, other: 4500 } }],
    'group-b': [{ currency: 'USD', amountCents: 4000, paidBy: 'other', splits: { user: 2000, other: 2000 } }],
  }, {});
  expect(result.byCurrency.SGD).toEqual({ owedToYou: 4500, youOwe: 0, net: 4500 });
  expect(result.byCurrency.USD).toEqual({ owedToYou: 0, youOwe: 2000, net: -2000 });
});

test('includes recorded settlements in the final balance', () => {
  const result = calculate(groups, { 'group-a': [{ currency: 'SGD', amountCents: 6000, paidBy: 'user', splits: { user: 3000, other: 3000 } }] }, { 'group-a': [{ currency: 'SGD', from: 'other', to: 'user', amountMinor: 1000 }] });
  expect(result.byCurrency.SGD).toEqual({ owedToYou: 2000, youOwe: 0, net: 2000 });
});

test('returns zero after a full settlement', () => {
  const result = calculate(groups, { 'group-a': [{ currency: 'SGD', amountCents: 6000, paidBy: 'user', splits: { user: 3000, other: 3000 } }] }, { 'group-a': [{ currency: 'SGD', from: 'other', to: 'user', amountCents: 3000 }] });
  expect(result.byCurrency.SGD).toEqual({ owedToYou: 0, youOwe: 0, net: 0 });
});

test('ignores groups where the user is not a member', () => {
  const result = calculate([...groups, { id: 'private', members: ['other'] }], {
    private: [{ currency: 'SGD', amountCents: 9000, paidBy: 'other', splits: { other: 9000 } }],
  }, {});
  expect(result.byCurrency).toEqual({});
});
