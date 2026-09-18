import { doc, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '../firebase/config';
import { getDateForTimestamp, getNextOccurrence, getOccurrenceId } from '../utils/recurrence';
import { buildRecurringDueNotification, createNotificationsForUsers } from './notificationService';

function nextScheduleState(template, occurrenceDate) {
  const nextOccurrenceDate = getNextOccurrence(occurrenceDate, template.frequency, template.startDate);
  const active = Boolean(nextOccurrenceDate && (!template.endDate || nextOccurrenceDate <= template.endDate));
  return { nextOccurrenceDate: active ? nextOccurrenceDate : null, active };
}

export async function materializeRecurringOccurrence(template, occurrenceDate, actorUid) {
  const templateRef = doc(db, 'groups', template.groupId, 'recurringExpenses', template.id);
  const expenseRef = doc(db, 'expenses', getOccurrenceId(template.id, occurrenceDate));
  const activityRef = doc(db, 'activities', `recurring_${getOccurrenceId(template.id, occurrenceDate)}`);
  const occurredAt = getDateForTimestamp(occurrenceDate);
  if (!occurredAt) throw new Error('The recurring occurrence date is invalid.');

  const result = await runTransaction(db, async (transaction) => {
    const templateSnapshot = await transaction.get(templateRef);
    const expenseSnapshot = await transaction.get(expenseRef);
    if (!templateSnapshot.exists()) return { created: false, reason: 'template-missing' };
    const currentTemplate = { id: templateSnapshot.id, ...templateSnapshot.data() };
    if (!currentTemplate.active || currentTemplate.nextOccurrenceDate !== occurrenceDate) return { created: false, reason: 'already-processed' };

    const scheduleState = nextScheduleState(currentTemplate, occurrenceDate);
    if (!expenseSnapshot.exists()) {
      transaction.set(expenseRef, {
        groupId: currentTemplate.groupId,
        description: currentTemplate.description,
        amountCents: currentTemplate.amountMinor,
        currency: currentTemplate.currency,
        paidBy: currentTemplate.paidBy,
        participants: currentTemplate.participants,
        splitType: currentTemplate.splitType,
        splits: currentTemplate.splits,
        percentages: currentTemplate.percentages || null,
        category: currentTemplate.category,
        occurredAt: Timestamp.fromDate(occurredAt),
        createdBy: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        recurringExpenseId: currentTemplate.id,
        occurrenceDate,
        isRecurring: true,
      });
      transaction.set(activityRef, {
        userId: actorUid,
        groupId: currentTemplate.groupId,
        expenseId: expenseRef.id,
        recurringExpenseId: currentTemplate.id,
        type: 'expense_created',
        eventType: 'expense_created',
        title: 'Recurring expense added',
        message: `${currentTemplate.description} was added for ${occurrenceDate}.`,
        createdAt: serverTimestamp(),
      });
    }
    transaction.update(templateRef, { ...scheduleState, updatedAt: serverTimestamp() });
    return { created: !expenseSnapshot.exists(), expenseId: expenseRef.id };
  });
  if (result.created) {
    try {
      await createNotificationsForUsers({
        ...buildRecurringDueNotification({ description: template.description, groupName: template.groupName || 'your group', occurrenceDate }),
        recipientUids: [actorUid],
        actorId: actorUid,
        groupId: template.groupId,
        relatedId: template.id,
        dedupeKey: `${template.id}_${occurrenceDate}`,
      });
    } catch (notificationError) {
      console.error('[SplitIQ] Recurring expense materialized, but notification could not be created:', notificationError);
    }
  }
  return result;
}
