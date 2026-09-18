import { useEffect, useState } from 'react';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import UserAvatar from './UserAvatar';
import { formatMoney } from '../utils/expenseCalculations';
import '../expense.css';

function formatDate(timestamp) {
  if (!timestamp?.toDate) return 'Recently';
  return timestamp.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function ExpenseDetailsModal({ expense, group, user, profile, members, onClose, onEdit, onDeleted }) {
  const [deleting, setDeleting] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState('');
  const canManage = expense.createdBy === user.uid || group.createdBy === user.uid;
  const memberById = (uid) => members.find((member) => member.uid === uid) || { uid, displayName: 'Group member' };
  const splitLabel = expense.splitType === 'equal' ? 'Equal split' : expense.splitType === 'percentage' ? 'Percentage split' : 'Exact amounts';

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !deleting) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [deleting, onClose]);

  const handleDelete = async () => {
    setDeleting(true);
    setError('');
    try {
      const actorName = profile?.displayName || user.displayName || 'A group member';
      const activityRef = doc(collection(db, 'activities'));
      const batch = writeBatch(db);
      batch.delete(doc(db, 'expenses', expense.id));
      batch.set(activityRef, {
        userId: user.uid,
        groupId: group.id,
        expenseId: expense.id,
        type: 'expense_deleted',
        eventType: 'expense_deleted',
        title: 'Expense deleted',
        message: `${actorName} deleted ${expense.description}.`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      onDeleted(expense.description);
      onClose();
    } catch (deleteError) {
      console.error('[SplitIQ] Failed to delete expense:', deleteError);
      if (deleteError.code === 'permission-denied') setError('Firestore denied deletion. Only the expense creator or group owner can remove it.');
      else setError('We could not delete this expense. Check your connection and try again.');
    } finally {
      setDeleting(false);
    }
  };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !deleting) onClose(); }}><section className="create-modal expense-details-modal" role="dialog" aria-modal="true" aria-labelledby="expense-details-title"><div className="modal-heading"><div><p className="eyebrow eyebrow--dark">EXPENSE DETAILS</p><h2 id="expense-details-title">{expense.description}</h2><p>{formatDate(expense.occurredAt)} · {splitLabel}</p></div><button className="modal-close" type="button" aria-label="Close expense details" onClick={onClose} disabled={deleting}>×</button></div><div className="expense-detail-hero"><strong>{formatMoney(expense.amountCents, expense.currency || 'SGD')}</strong><span>{expense.currency || 'SGD'} · {expense.category || 'Other'}</span></div><dl className="expense-detail-list"><div><dt>Paid by</dt><dd><UserAvatar profile={memberById(expense.paidBy)} className="participant-avatar" alt="" />{memberById(expense.paidBy).displayName}</dd></div><div><dt>Created by</dt><dd>{memberById(expense.createdBy).displayName}</dd></div><div><dt>Participants</dt><dd>{(expense.participants || Object.keys(expense.splits || {})).length}</dd></div></dl><div className="expense-details-shares"><p className="page-kicker">SHARES</p>{Object.entries(expense.splits || {}).map(([uid, cents]) => { const member = memberById(uid); return <div className="split-preview__item" key={uid}><UserAvatar profile={member} className="participant-avatar" alt="" /><span>{member.displayName}</span><strong>{formatMoney(cents, expense.currency || 'SGD')}</strong></div>; })}</div>{error && <div className="auth-message auth-message--error" role="alert">{error}</div>}{confirming ? <div className="delete-confirmation" role="alertdialog" aria-label="Confirm expense deletion"><strong>Delete this expense?</strong><p>This removes it from the group balances and cannot be undone.</p><div className="modal-actions"><button className="button button--ghost" type="button" onClick={() => setConfirming(false)} disabled={deleting}>Keep expense</button><button className="button button--danger" type="button" onClick={handleDelete} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete expense'}</button></div></div> : <div className="modal-actions"><button className="button button--ghost" type="button" onClick={onClose} disabled={deleting}>Close</button>{canManage && <><button className="button button--secondary" type="button" onClick={() => onEdit(expense)} disabled={deleting}>Edit</button><button className="button button--danger" type="button" onClick={() => setConfirming(true)} disabled={deleting}>Delete</button></>}</div>}</section></div>;
}

export default ExpenseDetailsModal;
