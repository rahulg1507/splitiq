export const SUPPORTED_CURRENCIES = ['SGD', 'USD', 'EUR', 'GBP', 'INR'];

export function parseAmountToCents(value) {
  const normalized = String(value ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const cents = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  return Number.isSafeInteger(cents) ? cents : null;
}

export function formatMoney(cents, currency = 'SGD') {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(cents || 0) / 100);
}

export function calculateEqualSplit(amountCents, participantIds) {
  if (!Number.isInteger(amountCents) || amountCents < 0) throw new Error('The expense amount must be a non-negative integer number of cents.');
  if (!Array.isArray(participantIds) || participantIds.length === 0) throw new Error('At least one participant is required.');
  const base = Math.floor(amountCents / participantIds.length);
  const remainder = amountCents % participantIds.length;
  return participantIds.reduce((shares, userId, index) => ({
    ...shares,
    [userId]: base + (index < remainder ? 1 : 0),
  }), {});
}

export function calculateExactSplit(amountCents, shares) {
  const normalizedShares = Object.fromEntries(Object.entries(shares || {}).map(([userId, value]) => [userId, Number(value)]));
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error('The expense amount must be greater than zero.');
  if (!Object.keys(normalizedShares).length || Object.values(normalizedShares).some((value) => !Number.isInteger(value) || value < 0)) {
    throw new Error('Exact shares must be non-negative integer cents.');
  }
  if (Object.values(normalizedShares).reduce((total, value) => total + value, 0) !== amountCents) {
    throw new Error('Exact shares must add up to the expense amount.');
  }
  return normalizedShares;
}

export function parsePercentageToBasisPoints(value) {
  const normalized = String(value ?? '').trim();
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ''] = normalized.split('.');
  const basisPoints = Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
  return Number.isSafeInteger(basisPoints) ? basisPoints : null;
}

export function calculatePercentageSplit(amountCents, percentages) {
  const entries = Object.entries(percentages || {}).map(([userId, basisPoints]) => [userId, Number(basisPoints)]);
  if (!Number.isInteger(amountCents) || amountCents <= 0) throw new Error('The expense amount must be greater than zero.');
  if (!entries.length || entries.some(([, value]) => !Number.isInteger(value) || value < 0)) throw new Error('Percentages must be non-negative values.');
  if (entries.reduce((total, [, value]) => total + value, 0) !== 10000) throw new Error('Percentages must add up to exactly 100%.');

  const exactValues = entries.map(([userId, basisPoints]) => {
    const numerator = amountCents * basisPoints;
    return { userId, cents: Math.floor(numerator / 10000), remainder: numerator % 10000 };
  });
  let remaining = amountCents - exactValues.reduce((total, item) => total + item.cents, 0);
  exactValues.sort((first, second) => second.remainder - first.remainder);
  exactValues.forEach((item) => {
    if (remaining > 0) {
      item.cents += 1;
      remaining -= 1;
    }
  });
  return Object.fromEntries(exactValues.map(({ userId, cents }) => [userId, cents]));
}

export function calculateGroupBalances(expenses = [], memberIds = []) {
  return (expenses || []).reduce((currencyBalances, expense) => {
    const currency = expense.currency || 'SGD';
    const balances = currencyBalances[currency] || Object.fromEntries(memberIds.map((userId) => [userId, 0]));
    if (expense.paidBy) balances[expense.paidBy] = (balances[expense.paidBy] || 0) + Number(expense.amountCents || 0);
    Object.entries(expense.splits || {}).forEach(([userId, shareCents]) => {
      balances[userId] = (balances[userId] || 0) - Number(shareCents || 0);
    });
    return { ...currencyBalances, [currency]: balances };
  }, {});
}
