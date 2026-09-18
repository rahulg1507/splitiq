const categoryIcons = { Food: '♨', Transport: '↗', Shopping: '◇', Entertainment: '✦', Accommodation: '⌂', Other: '◌' };

function formatMoney(cents, currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2 }).format(Number(cents || 0) / 100);
}

function formatDate(timestamp) {
  if (!timestamp?.toDate) return 'Just now';
  return timestamp.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function ExpenseCard({ expense, members }) {
  const memberName = (uid) => {
    const member = members.find((item) => item.uid === uid);
    return member?.displayName || 'Group member';
  };

  const memberProfile = (uid) => members.find((member) => member.uid === uid) || { displayName: 'Group member' };

  return <article className="expense-card"><div className="expense-card__header"><span className="expense-category-icon">{categoryIcons[expense.category] || categoryIcons.Other}</span><div className="expense-card__title"><h3>{expense.description}</h3><p>{expense.category} · {formatDate(expense.occurredAt)}</p></div><strong className="expense-card__amount">{formatMoney(expense.amountCents, expense.currency || 'SGD')}</strong></div><div className="expense-card__meta"><span>Paid by <strong>{memberName(expense.paidBy)}</strong></span><span className="split-badge">{expense.splitType === 'equal' ? 'Equal split' : 'Custom amounts'}</span></div><div className="expense-card__shares"><p>Each member’s share</p><div className="expense-share-grid">{Object.entries(expense.splits || {}).map(([uid, cents]) => { const member = memberProfile(uid); const displayName = member.displayName || 'Group member'; return <div className="expense-share" key={uid}><span className="mini-avatar">{displayName.slice(0, 1).toUpperCase()}</span><span>{displayName}</span><strong>{formatMoney(cents, expense.currency || 'SGD')}</strong></div>; })}</div></div></article>;
}

export default ExpenseCard;
