import { buildBalanceAttentionNotification, buildExpenseNotification, buildMemberJoinedNotification, buildSettlementNotification, getNotificationId, shouldCreateBalanceAttention } from './notificationService';

describe('notification service utilities', () => {
  test('notification IDs are deterministic and recipient-specific', () => {
    expect(getNotificationId('expense_created', 'expense-1', 'user-a')).toBe(getNotificationId('expense_created', 'expense-1', 'user-a'));
    expect(getNotificationId('expense_created', 'expense-1', 'user-a')).not.toBe(getNotificationId('expense_created', 'expense-1', 'user-b'));
  });

  test('builds useful display-name notification content', () => {
    expect(buildExpenseNotification({ actorName: 'Rahul Ganesh', description: 'Dinner', amountCents: 9000, currency: 'SGD', groupName: 'Weekend Trip' }).message).toContain('90.00');
    expect(buildSettlementNotification({ actorName: 'Aayan Pandey', amountCents: 1500, currency: 'SGD', fromName: 'Aayan Pandey', toName: 'Rahul Ganesh' }).message).toContain('No money was transferred');
    expect(buildMemberJoinedNotification({ actorName: 'John Tan', groupName: 'Weekend Trip' }).title).toBe('John Tan joined Weekend Trip');
    expect(buildBalanceAttentionNotification({ groupName: 'Weekend Trip', currency: 'SGD', balanceCents: -1500 }).title).toContain('You owe money');
  });

  test('only creates balance attention for a meaningful state change', () => {
    expect(shouldCreateBalanceAttention(0, -1500)).toBe(true);
    expect(shouldCreateBalanceAttention(-1500, -1500)).toBe(false);
    expect(shouldCreateBalanceAttention(-1500, 0)).toBe(false);
  });
});
