import { collection, doc, getDoc, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import { formatMoney } from '../utils/expenseCalculations';

export const DEFAULT_NOTIFICATION_PREFERENCES = {
  expenseUpdates: true,
  settlementUpdates: true,
  memberUpdates: true,
  recurringReminders: true,
  balanceReminders: true,
};

export const NOTIFICATION_CATEGORIES = [
  ['expenseUpdates', 'Expense updates', 'When group members add or update shared expenses.'],
  ['settlementUpdates', 'Settlement updates', 'When a payment is recorded in SplitIQ.'],
  ['memberUpdates', 'Member and group updates', 'When someone joins one of your groups.'],
  ['recurringReminders', 'Recurring expense reminders', 'When a recurring expense is due.'],
  ['balanceReminders', 'Balance reminders', 'When an outstanding balance needs your attention.'],
];

function categoryForType(type) {
  if (type === 'expense_created' || type === 'expense_updated') return 'expenseUpdates';
  if (type === 'settlement_recorded') return 'settlementUpdates';
  if (type === 'member_joined') return 'memberUpdates';
  if (type === 'recurring_due') return 'recurringReminders';
  if (type === 'balance_attention') return 'balanceReminders';
  return null;
}

function safePart(value) {
  return String(value || 'item').replace(/[^a-zA-Z0-9_-]/g, '_');
}

export function getNotificationId(type, relatedId, recipientUid, dedupeKey = '') {
  return `${safePart(type)}_${safePart(dedupeKey || relatedId || 'general')}_${safePart(recipientUid)}`;
}

export function notificationCategory(type) {
  return categoryForType(type);
}

export function buildExpenseNotification({ type = 'expense_created', actorName, description, amountCents, currency, groupName }) {
  const verb = type === 'expense_updated' ? 'updated' : 'added';
  return {
    type,
    title: `${actorName} ${verb} ${description}`,
    message: `${formatMoney(amountCents, currency)} in ${groupName}.`,
  };
}

export function buildSettlementNotification({ actorName, amountCents, currency, fromName, toName }) {
  return {
    type: 'settlement_recorded',
    title: `${actorName} recorded a payment`,
    message: `${fromName} recorded ${formatMoney(amountCents, currency)} to ${toName}. No money was transferred by SplitIQ.`,
  };
}

export function buildMemberJoinedNotification({ actorName, groupName }) {
  return { type: 'member_joined', title: `${actorName} joined ${groupName}`, message: 'A new member is now part of this group.' };
}

export function buildRecurringDueNotification({ description, groupName, occurrenceDate }) {
  return { type: 'recurring_due', title: `${description} is due today`, message: `${groupName} · occurrence ${occurrenceDate}.` };
}

export function buildBalanceAttentionNotification({ groupName, currency, balanceCents }) {
  const direction = balanceCents < 0 ? 'You owe money' : 'You are owed money';
  return { type: 'balance_attention', title: `${direction} in ${groupName}`, message: `${formatMoney(Math.abs(balanceCents), currency)} outstanding in ${currency}.` };
}

export function shouldCreateBalanceAttention(previousBalance, nextBalance) {
  return Number(nextBalance) !== 0 && Number(previousBalance || 0) !== Number(nextBalance);
}

function notificationRef(recipientUid, id) {
  return doc(db, 'users', recipientUid, 'notifications', id);
}

export async function getNotificationPreferences(uid) {
  if (!uid) return { ...DEFAULT_NOTIFICATION_PREFERENCES };
  const snapshot = await getDoc(doc(db, 'users', uid, 'preferences', 'notifications'));
  return { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(snapshot.exists() ? snapshot.data() : {}) };
}

export async function saveNotificationPreferences(uid, preferences) {
  if (!uid) throw new Error('A signed-in user is required to save notification preferences.');
  const safePreferences = Object.fromEntries(Object.keys(DEFAULT_NOTIFICATION_PREFERENCES).map((key) => [key, preferences[key] !== false]));
  await setDoc(doc(db, 'users', uid, 'preferences', 'notifications'), { ...safePreferences, updatedAt: serverTimestamp() }, { merge: true });
}

export async function createNotification({ recipientUid, actorId, type, title, message, groupId = null, relatedId = null, dedupeKey = null }) {
  const currentUser = auth.currentUser;
  if (!currentUser?.uid || currentUser.uid !== actorId) throw new Error('A matching authenticated session is required to create a notification.');
  const id = getNotificationId(type, relatedId, recipientUid, dedupeKey);
  const reference = notificationRef(recipientUid, id);
  // The deterministic document ID makes retries idempotent. The rules allow
  // creation but not overwriting another user's existing notification.
  await setDoc(reference, { type, title, message, groupId, relatedId, actorId, createdAt: serverTimestamp(), read: false });
  return true;
}

export async function createNotificationsForUsers({ recipientUids = [], actorId, excludeActor = true, ...notification }) {
  const uniqueRecipients = [...new Set(recipientUids.filter(Boolean))].filter((uid) => !excludeActor || uid !== actorId);
  return Promise.all(uniqueRecipients.map((recipientUid) => createNotification({ ...notification, recipientUid, actorId })));
}

export async function markNotificationRead(uid, notificationId) {
  if (!uid || !notificationId || auth.currentUser?.uid !== uid) return;
  await setDoc(notificationRef(uid, notificationId), { read: true }, { merge: true });
}

export async function markAllNotificationsRead(uid, notifications = []) {
  if (!uid || auth.currentUser?.uid !== uid) return;
  const unread = notifications.filter((notification) => !notification.read);
  for (let index = 0; index < unread.length; index += 400) {
    const batch = writeBatch(db);
    unread.slice(index, index + 400).forEach((notification) => batch.update(notificationRef(uid, notification.id), { read: true }));
    if (unread.length) await batch.commit();
  }
}

export function subscribeToNotifications(uid, pageSize, onNext, onError) {
  if (!uid) return () => {};
  const notificationsQuery = query(collection(db, 'users', uid, 'notifications'), orderBy('createdAt', 'desc'), limit(pageSize));
  return onSnapshot(notificationsQuery, (snapshot) => onNext(snapshot.docs.map((notificationDocument) => ({ id: notificationDocument.id, ...notificationDocument.data() }))), onError);
}
