function assertIntegerCents(value, label) {
  if (!Number.isInteger(value)) throw new Error(`${label} must be an integer number of cents.`);
}

function settlementAmount(settlement) {
  return Number(settlement.amountMinor ?? settlement.amountCents ?? 0);
}

export function calculateBalances(expenses = [], memberIds = []) {
  const balances = Object.fromEntries(memberIds.map((userId) => [userId, 0]));
  (expenses || []).forEach((expense) => {
    const amountCents = Number(expense.amountCents || 0);
    assertIntegerCents(amountCents, 'Expense amount');
    if (amountCents < 0) throw new Error('Expense amount cannot be negative.');
    if (expense.paidBy && balances[expense.paidBy] === undefined) balances[expense.paidBy] = 0;
    if (expense.paidBy) balances[expense.paidBy] += amountCents;
    Object.entries(expense.splits || {}).forEach(([userId, shareCents]) => {
      const share = Number(shareCents);
      assertIntegerCents(share, 'Expense split');
      if (share < 0) throw new Error('Expense splits cannot be negative.');
      if (balances[userId] === undefined) balances[userId] = 0;
      balances[userId] -= share;
    });
  });
  return balances;
}

export function applySettlements(balances, settlements) {
  const adjustedBalances = { ...balances };
  (settlements || []).forEach((settlement) => {
    const amountCents = settlementAmount(settlement);
    assertIntegerCents(amountCents, 'Settlement amount');
    if (amountCents <= 0 || settlement.from === settlement.to) return;
    if (adjustedBalances[settlement.from] === undefined) adjustedBalances[settlement.from] = 0;
    if (adjustedBalances[settlement.to] === undefined) adjustedBalances[settlement.to] = 0;
    adjustedBalances[settlement.from] += amountCents;
    adjustedBalances[settlement.to] -= amountCents;
  });
  return adjustedBalances;
}

export function calculateBalancesByCurrency(expenses = [], settlements = [], memberIds = []) {
  const currencies = [...new Set([
    ...(expenses || []).map((expense) => expense.currency || 'SGD'),
    ...(settlements || []).map((settlement) => settlement.currency || 'SGD'),
  ])].sort();

  return Object.fromEntries(currencies.map((currency) => {
    const currencyExpenses = (expenses || []).filter((expense) => (expense.currency || 'SGD') === currency);
    const currencySettlements = (settlements || []).filter((settlement) => (settlement.currency || 'SGD') === currency);
    return [currency, applySettlements(calculateBalances(currencyExpenses, memberIds), currencySettlements)];
  }));
}

export function minimumTransactions(balanceMap) {
  const users = Object.keys(balanceMap || {}).sort((firstUser, secondUser) => firstUser.localeCompare(secondUser));
  const initialBalances = users.map((userId) => {
    const balance = Number(balanceMap[userId] || 0);
    assertIntegerCents(balance, `Balance for ${userId}`);
    return balance;
  });
  if (initialBalances.reduce((total, balance) => total + balance, 0) !== 0) throw new Error('Balances must add up to zero.');

  const nonZeroCount = initialBalances.filter(Boolean).length;
  if (nonZeroCount === 0) return [];

  let bestTransactions = null;
  const search = (balances, currentTransactions) => {
    const firstIndex = balances.findIndex((balance) => balance !== 0);
    if (firstIndex === -1) {
      if (!bestTransactions || currentTransactions.length < bestTransactions.length) bestTransactions = currentTransactions;
      return;
    }
    if (bestTransactions && currentTransactions.length >= bestTransactions.length) return;

    const firstBalance = balances[firstIndex];
    const triedBalances = new Set();
    for (let index = firstIndex + 1; index < balances.length; index += 1) {
      const counterpartBalance = balances[index];
      if (firstBalance * counterpartBalance >= 0 || triedBalances.has(counterpartBalance)) continue;
      triedBalances.add(counterpartBalance);

      const amountCents = Math.min(Math.abs(firstBalance), Math.abs(counterpartBalance));
      const nextBalances = balances.slice();
      nextBalances[firstIndex] += firstBalance < 0 ? amountCents : -amountCents;
      nextBalances[index] += firstBalance < 0 ? -amountCents : amountCents;
      const transaction = firstBalance < 0
        ? { from: users[firstIndex], to: users[index], amountCents }
        : { from: users[index], to: users[firstIndex], amountCents };

      search(nextBalances, [...currentTransactions, transaction]);
      if (Math.abs(firstBalance) === Math.abs(counterpartBalance)) break;
    }
  };

  search(initialBalances, []);
  return bestTransactions || [];
}

export function calculateSettlementsByCurrency(balanceMaps) {
  return Object.keys(balanceMaps || {}).sort().flatMap((currency) => minimumTransactions(balanceMaps[currency]).map((transaction) => ({
    currency,
    ...transaction,
  })));
}

export function calculateMinimumTransactions(expenses, settlements = [], memberIds = []) {
  const balances = calculateBalances(expenses, memberIds);
  return minimumTransactions(applySettlements(balances, settlements));
}
