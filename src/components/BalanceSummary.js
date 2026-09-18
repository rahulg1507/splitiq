import UserAvatar from './UserAvatar';
import { formatMoney } from '../utils/expenseCalculations';

function BalanceSummary({ balancesByCurrency, members }) {
  const currencies = Object.keys(balancesByCurrency);
  if (!currencies.length) return <div className="small-empty balance-empty"><span>◎</span><h3>No balances yet</h3><p>Add an expense to see what each member owes.</p></div>;
  return <div className="balance-sections">{currencies.map((currency) => <section className="balance-section" key={currency}><div className="balance-section__heading"><div><p className="page-kicker">{currency}</p><h3>Final group balances</h3></div><span>Expenses and settlements</span></div><div className="balance-list">{members.map((member) => { const balance = balancesByCurrency[currency][member.uid] || 0; const status = balance > 0 ? 'You are owed' : balance < 0 ? 'You owe' : 'Settled'; return <div className="balance-row" key={member.uid}><UserAvatar profile={member} className="participant-avatar" alt="" /><span><strong>{member.displayName}</strong><small>{status} · {currency}</small></span><strong className={balance > 0 ? 'balance-positive' : balance < 0 ? 'balance-negative' : 'balance-zero'}>{balance > 0 ? `+${formatMoney(balance, currency)}` : balance < 0 ? `−${formatMoney(Math.abs(balance), currency)}` : formatMoney(0, currency)}</strong></div>; })}</div></section>)}</div>;
}

export default BalanceSummary;
