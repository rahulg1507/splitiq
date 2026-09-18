import { calculateAnalytics } from './analytics';
import { normalizeCategory } from './categories';
import { calculateBalancesByCurrency, minimumTransactions } from './settlement';
import { rowsToCsv } from './csv';

export const EXPENSE_HEADERS = ['Date', 'Description', 'Category', 'Currency', 'Amount', 'Paid by', 'Split method', 'Participants', 'Created by', 'Recurring', 'Recurring frequency', 'Created date'];
export const SETTLEMENT_HEADERS = ['Date', 'Payer', 'Recipient', 'Currency', 'Amount', 'Recorded by', 'Note'];
export const BALANCE_HEADERS = ['Member', 'Currency', 'Balance', 'Status'];

function formatAmount(cents) {
  return (Number(cents || 0) / 100).toFixed(2);
}

function asDate(value) {
  if (value?.toDate) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'string' && value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

export function formatReportDate(value, includeTime = false) {
  const date = asDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat(undefined, includeTime
    ? { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }
    : { year: 'numeric', month: 'short', day: 'numeric' }).format(date);
}

export function formatReportDateTime(value) {
  return formatReportDate(value, true);
}

function memberName(memberById, uid) {
  return memberById[uid]?.displayName || 'Group member';
}

function splitLabel(splitType) {
  if (splitType === 'percentage') return 'Percentage';
  if (splitType === 'exact') return 'Exact amounts';
  return 'Equal';
}

function expenseDate(expense) {
  return expense?.occurredAt || expense?.createdAt;
}

export function buildExpenseExportRows(expenses = [], members = [], recurringTemplates = []) {
  const memberById = Object.fromEntries(members.map((member) => [member.uid, member]));
  const recurringById = Object.fromEntries(recurringTemplates.map((template) => [template.id, template]));
  const rows = [...expenses]
    .sort((first, second) => (asDate(expenseDate(second))?.getTime() || 0) - (asDate(expenseDate(first))?.getTime() || 0))
    .map((expense) => {
      const participantIds = expense.participants || Object.keys(expense.splits || {});
      return [
        formatReportDate(expenseDate(expense)),
        expense.description || 'Untitled expense',
        normalizeCategory(expense.category),
        expense.currency || 'SGD',
        formatAmount(expense.amountCents),
        memberName(memberById, expense.paidBy),
        splitLabel(expense.splitType),
        participantIds.map((uid) => memberName(memberById, uid)).join(' | '),
        memberName(memberById, expense.createdBy),
        expense.isRecurring ? 'Yes' : 'No',
        expense.recurringFrequency || recurringById[expense.recurringExpenseId]?.frequency || '',
        formatReportDate(expense.createdAt),
      ];
    });
  return { headers: EXPENSE_HEADERS, rows };
}

export function buildSettlementExportRows(settlements = [], members = []) {
  const memberById = Object.fromEntries(members.map((member) => [member.uid, member]));
  const rows = [...settlements]
    .sort((first, second) => (asDate(second.createdAt)?.getTime() || 0) - (asDate(first.createdAt)?.getTime() || 0))
    .map((settlement) => [
      formatReportDate(settlement.createdAt),
      memberName(memberById, settlement.from),
      memberName(memberById, settlement.to),
      settlement.currency || 'SGD',
      formatAmount(settlement.amountMinor ?? settlement.amountCents),
      memberName(memberById, settlement.createdBy),
      settlement.note || '',
    ]);
  return { headers: SETTLEMENT_HEADERS, rows };
}

export function buildBalanceExportRows(expenses = [], settlements = [], members = []) {
  const memberIds = members.map((member) => member.uid);
  const balanceMaps = calculateBalancesByCurrency(expenses, settlements, memberIds);
  const memberById = Object.fromEntries(members.map((member) => [member.uid, member]));
  const rows = Object.keys(balanceMaps).sort().flatMap((currency) => members.map((member) => {
    const balance = Number(balanceMaps[currency]?.[member.uid] || 0);
    return [
      memberName(memberById, member.uid),
      currency,
      formatAmount(Math.abs(balance)),
      balance > 0 ? 'You are owed' : balance < 0 ? 'You owe' : 'Settled',
    ];
  }));
  return { headers: BALANCE_HEADERS, rows };
}

export function buildGroupReportData({ group, expenses = [], settlements = [], members = [], generatedAt = new Date() }) {
  const memberIds = members.map((member) => member.uid);
  const balanceMaps = calculateBalancesByCurrency(expenses, settlements, memberIds);
  const currencies = [...new Set([...Object.keys(balanceMaps), ...expenses.map((expense) => expense.currency || 'SGD'), ...settlements.map((settlement) => settlement.currency || 'SGD')])].sort();
  const currencySections = currencies.map((currency) => {
    const analytics = calculateAnalytics(expenses, memberIds, { range: 'all', currency });
    const balances = balanceMaps[currency] || Object.fromEntries(memberIds.map((uid) => [uid, 0]));
    return {
      currency,
      totalCents: analytics.totalCents,
      categoryBreakdown: analytics.categoryBreakdown,
      balances,
      suggestions: minimumTransactions(balances),
    };
  });
  return {
    group,
    members,
    expenses: [...expenses].sort((first, second) => (asDate(expenseDate(second))?.getTime() || 0) - (asDate(expenseDate(first))?.getTime() || 0)),
    settlements: [...settlements].sort((first, second) => (asDate(second.createdAt)?.getTime() || 0) - (asDate(first.createdAt)?.getTime() || 0)),
    currencySections,
    generatedAt,
  };
}

export function buildCsvFile({ headers, rows }) {
  return rowsToCsv(headers, rows);
}

export function reportMemberName(members, uid) {
  return memberName(Object.fromEntries(members.map((member) => [member.uid, member])), uid);
}

export function reportExpenseDate(expense) {
  return formatReportDate(expenseDate(expense));
}

export function reportExpenseDateTime(expense) {
  return formatReportDateTime(expenseDate(expense));
}
