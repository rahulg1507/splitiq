import { calculateBalancesByCurrency } from './settlement';

function addCurrencyBalance(target, currency, balance) {
  if (!target[currency]) target[currency] = { owedToYou: 0, youOwe: 0, net: 0 };
  if (balance > 0) target[currency].owedToYou += balance;
  if (balance < 0) target[currency].youOwe += Math.abs(balance);
  target[currency].net += balance;
}

export function calculateDashboardBalances(groups = [], expensesByGroup = {}, settlementsByGroup = {}, userId = '') {
  const byCurrency = {};
  const groupBalances = {};

  (groups || []).forEach((group) => {
    if (!group?.id || !Array.isArray(group.members) || !group.members.includes(userId)) return;
    const balancesByCurrency = calculateBalancesByCurrency(expensesByGroup[group.id] || [], settlementsByGroup[group.id] || [], group.members);
    groupBalances[group.id] = {};
    Object.entries(balancesByCurrency).forEach(([currency, balances]) => {
      const balance = Number(balances[userId] || 0);
      groupBalances[group.id][currency] = balance;
      addCurrencyBalance(byCurrency, currency, balance);
    });
  });

  return { byCurrency, groupBalances };
}

export function getDashboardCurrencies(balanceData = {}) {
  return Object.keys(balanceData.byCurrency || {}).sort();
}
