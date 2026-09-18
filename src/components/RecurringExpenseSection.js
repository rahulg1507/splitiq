import { useState } from 'react';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import RecurringExpenseCard from './RecurringExpenseCard';
import RecurringExpenseModal from './RecurringExpenseModal';
import { getNextOccurrence, todayDateKey } from '../utils/recurrence';
import '../recurring.css';

function RecurringExpenseSection({ group, user, members, templates, loading, error, onNotice }) {
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [confirmingStop, setConfirmingStop] = useState(null);
  const [actionLoading, setActionLoading] = useState('');

  const writeScheduleAction = async (template, action) => {
    const key = `${template.id}-${action}`;
    if (actionLoading) return;
    setActionLoading(key);
    try {
      const actionLabel = action === 'stop' ? 'stopped' : action === 'pause' ? 'paused' : 'resumed';
      const update = action === 'pause'
        ? { active: false, updatedAt: serverTimestamp() }
        : action === 'stop'
          ? { active: false, stopped: true, nextOccurrenceDate: null, updatedAt: serverTimestamp() }
          : { active: true, stopped: false, nextOccurrenceDate: template.nextOccurrenceDate && template.nextOccurrenceDate >= todayDateKey() ? template.nextOccurrenceDate : getNextOccurrence(todayDateKey(), template.frequency, template.startDate), updatedAt: serverTimestamp() };
      const batch = writeBatch(db);
      batch.update(doc(db, 'groups', group.id, 'recurringExpenses', template.id), update);
      const activityRef = doc(collection(db, 'activities'));
      batch.set(activityRef, { userId: user.uid, groupId: group.id, recurringExpenseId: template.id, type: `recurring_expense_${actionLabel}`, eventType: `recurring_expense_${actionLabel}`, title: `Recurring expense ${actionLabel}`, message: `${template.description} was ${actionLabel}.`, createdAt: serverTimestamp() });
      await batch.commit();
      onNotice(`${template.description} was ${actionLabel}.`);
      setConfirmingStop(null);
    } catch (actionError) {
      console.error('[SplitIQ] Failed to update recurring expense status:', actionError);
      onNotice(actionError.code === 'permission-denied' ? 'Only the template creator or group owner can change this schedule.' : 'We could not update this recurring expense.');
    } finally {
      setActionLoading('');
    }
  };

  return <section className="detail-panel recurring-panel"><div className="section-title-row"><div><p className="page-kicker">AUTOMATIONS</p><h2>Recurring expenses</h2><p className="recurring-panel__note">Schedules materialize when an authenticated member opens SplitIQ.</p></div><span className="expense-count">{templates.length}</span></div>{error && <div className="inline-error" role="alert">{error}</div>}{loading ? <div className="recurring-loading"><div className="content-skeleton"></div></div> : templates.length === 0 ? <div className="small-empty"><span>↻</span><h3>No recurring expenses</h3><p>Set up rent, utilities, or subscriptions from Add expense.</p></div> : <div className="recurring-list">{templates.map((template) => <RecurringExpenseCard key={template.id} template={template} members={members} canManage={template.createdBy === user.uid || group.createdBy === user.uid} onEdit={setEditingTemplate} onPause={(item) => writeScheduleAction(item, 'pause')} onResume={(item) => writeScheduleAction(item, 'resume')} onStop={(item) => setConfirmingStop(item)} />)}</div>}{confirmingStop && <div className="recurring-confirm" role="alertdialog" aria-label="Confirm stopping recurring expense"><strong>Stop {confirmingStop.description}?</strong><p>Future occurrences will stop. Existing expenses will remain.</p><div className="modal-actions"><button className="button button--ghost" type="button" onClick={() => setConfirmingStop(null)} disabled={Boolean(actionLoading)}>Keep schedule</button><button className="button button--danger" type="button" onClick={() => writeScheduleAction(confirmingStop, 'stop')} disabled={Boolean(actionLoading)}>{actionLoading ? 'Stopping…' : 'Stop recurring expense'}</button></div></div>}{editingTemplate && <RecurringExpenseModal template={editingTemplate} group={group} user={user} members={members} onClose={() => setEditingTemplate(null)} onSaved={onNotice} />}</section>;
}

export default RecurringExpenseSection;
