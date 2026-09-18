import { Link } from 'react-router-dom';
import { formatMoney } from '../utils/expenseCalculations';

function formatUpdatedAt(timestamp) {
  if (!timestamp?.toDate) return 'Just now';
  return timestamp.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function GroupCard({ group, showBalanceState = false }) {
  const balanceReady = !showBalanceState || (group.balance !== null && group.balance !== undefined);
  const balanceError = showBalanceState && group.balanceError;
  const balance = Number(group.balance || 0);
  const balanceLabel = !balanceReady || balanceError ? '—' : balance > 0 ? `+${formatMoney(balance, group.balanceCurrency || 'SGD')}` : balance < 0 ? `−${formatMoney(Math.abs(balance), group.balanceCurrency || 'SGD')}` : formatMoney(0, group.balanceCurrency || 'SGD');
  const balanceStatus = !balanceReady ? 'Loading balance…' : balanceError ? 'Balance unavailable' : balance > 0 ? 'You are owed' : balance < 0 ? 'You owe' : 'Settled';
  const balanceClass = balance > 0 ? 'balance-positive' : balance < 0 ? 'balance-negative' : 'balance-neutral';

  return <Link className="group-card" to={`/groups/${group.id}`}><div className="group-card__top"><span className="group-emoji" aria-hidden="true">{group.emoji || '◉'}</span><span className="group-card__arrow" aria-hidden="true">↗</span></div><h3>{group.name}</h3><p className="group-card__meta">{group.members?.length || 0} {(group.members?.length || 0) === 1 ? 'member' : 'members'}</p><div className="group-card__bottom"><div><small>{showBalanceState ? balanceStatus : 'Your balance'}</small><strong className={balanceClass}>{balanceLabel}</strong></div><small className="group-card__updated">Updated {formatUpdatedAt(group.updatedAt || group.createdAt)}</small></div></Link>;
}

export default GroupCard;
