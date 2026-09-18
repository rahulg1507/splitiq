import UserAvatar from './UserAvatar';
import { formatMoney } from '../utils/expenseCalculations';
import { getCategoryMeta, normalizeCategory } from '../utils/categories';

function formatDate(timestamp) {
  if (!timestamp?.toDate) return 'Just now';
  return timestamp.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function ExpenseCard({ expense, members, onOpen }) {
  const memberProfile = (uid) => members.find((member) => member.uid === uid) || { uid, displayName: 'Group member' };
  const payer = memberProfile(expense.paidBy);
  const category = getCategoryMeta(expense.category);
  const splitLabel = expense.splitType === 'equal' ? 'Equal split' : expense.splitType === 'percentage' ? 'Percentage split' : 'Exact amounts';
  const participantCount = (expense.participants || Object.keys(expense.splits || {})).length;
  const handleKeyDown = (event) => {
    if ((event.key === 'Enter' || event.key === ' ') && onOpen) {
      event.preventDefault();
      onOpen(expense);
    }
  };

  return <article className="expense-card" role={onOpen ? 'button' : undefined} tabIndex={onOpen ? 0 : undefined} onClick={() => onOpen?.(expense)} onKeyDown={handleKeyDown}><div className="expense-card__header"><span className="expense-category-icon" aria-hidden="true">{category.icon}</span><div className="expense-card__title"><h3>{expense.description}</h3><p>{expense.isRecurring && <span className="expense-recurring-label">Recurring · </span>}{normalizeCategory(expense.category)} · {formatDate(expense.occurredAt)}</p></div><strong className="expense-card__amount">{formatMoney(expense.amountCents, expense.currency || 'SGD')}</strong></div><div className="expense-card__meta"><span className="expense-card__payer"><UserAvatar profile={payer} className="participant-avatar" alt="" />Paid by <strong>{payer.displayName}</strong></span><span className="split-badge">{splitLabel} · {participantCount} {participantCount === 1 ? 'person' : 'people'}</span></div><div className="expense-card__shares"><p>Each participant’s share</p><div className="expense-share-grid">{Object.entries(expense.splits || {}).map(([uid, cents]) => { const member = memberProfile(uid); return <div className="expense-share" key={uid}><UserAvatar profile={member} className="participant-avatar" alt="" /><span>{member.displayName}</span><strong>{formatMoney(cents, expense.currency || 'SGD')}</strong></div>; })}</div></div><span className="expense-card__open-hint">View details →</span></article>;
}

export default ExpenseCard;
