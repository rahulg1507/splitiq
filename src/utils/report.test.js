import { buildBalanceExportRows, buildExpenseExportRows, buildGroupReportData, buildSettlementExportRows } from './report';

const members = [
  { uid: 'rahul', displayName: 'Rahul Ganesh' },
  { uid: 'aayan', displayName: 'Aayan Pandey' },
];

const expenses = [
  { id: 'dinner', description: 'Dinner, SG', category: 'Food', currency: 'SGD', amountCents: 9000, paidBy: 'rahul', participants: ['rahul', 'aayan'], splits: { rahul: 4500, aayan: 4500 }, splitType: 'equal', createdBy: 'rahul', isRecurring: false, occurredAt: { toDate: () => new Date('2026-09-18T12:00:00Z') } },
  { id: 'rent', description: 'Monthly rent', category: 'Accommodation', currency: 'USD', amountCents: 5000, paidBy: 'aayan', participants: ['rahul', 'aayan'], splits: { rahul: 2500, aayan: 2500 }, splitType: 'exact', createdBy: 'aayan', isRecurring: true, recurringFrequency: 'monthly', occurredAt: { toDate: () => new Date('2026-09-01T12:00:00Z') } },
];

describe('report transformations', () => {
  test('uses names, money formatting, recurring labels, and no UIDs', () => {
    const { headers, rows } = buildExpenseExportRows(expenses, members);
    expect(headers).toContain('Recurring frequency');
    expect(rows[0]).toContain('Rahul Ganesh');
    expect(rows[0]).toContain('90.00');
    expect(rows[1]).toContain('Yes');
    expect(rows.flat().join(',')).not.toContain('rahul');
  });

  test('builds settlement and balance rows per currency', () => {
    const settlements = [{ from: 'aayan', to: 'rahul', amountCents: 1000, amountMinor: 1000, currency: 'SGD', createdBy: 'aayan', note: 'PayNow' }];
    const settlementRows = buildSettlementExportRows(settlements, members).rows;
    const balanceRows = buildBalanceExportRows(expenses, settlements, members).rows;
    expect(settlementRows[0]).toEqual(['', 'Aayan Pandey', 'Rahul Ganesh', 'SGD', '10.00', 'Aayan Pandey', 'PayNow']);
    expect(balanceRows.map((row) => row[1])).toEqual(['SGD', 'SGD', 'USD', 'USD']);
  });

  test('builds multi-currency report sections and suggestions', () => {
    const report = buildGroupReportData({ group: { name: 'Weekend' }, expenses, settlements: [], members });
    expect(report.currencySections.map((section) => section.currency)).toEqual(['SGD', 'USD']);
    expect(report.currencySections.find((section) => section.currency === 'SGD').totalCents).toBe(9000);
    expect(report.currencySections.find((section) => section.currency === 'SGD').suggestions).toHaveLength(1);
  });
});
