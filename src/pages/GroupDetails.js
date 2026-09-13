import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import AddExpenseModal from '../components/AddExpenseModal';
import ExpenseCard from '../components/ExpenseCard';
import { db } from '../firebase/config';

function formatMoney(cents, currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2 }).format(Number(cents || 0) / 100);
}

function GroupDetails() {
  const { user } = useOutletContext();
  const { groupId } = useParams();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expensesLoading, setExpensesLoading] = useState(true);
  const [error, setError] = useState('');
  const [expensesError, setExpensesError] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    setAccessDenied(false);
    const unsubscribe = onSnapshot(doc(db, 'groups', groupId), (snapshot) => {
      if (!snapshot.exists()) {
        setGroup(null);
        setError('This group could not be found.');
        setLoading(false);
        return;
      }
      const groupData = snapshot.data();
      if (!groupData.members?.includes(user.uid)) {
        setGroup(null);
        setAccessDenied(true);
        setLoading(false);
        return;
      }
      setGroup({ id: snapshot.id, ...groupData });
      setLoading(false);
    }, (snapshotError) => {
      setLoading(false);
      if (snapshotError.code === 'permission-denied') setAccessDenied(true);
      else setError('We could not load this group. Check your connection and try again.');
    });
    return unsubscribe;
  }, [groupId, user.uid]);

  useEffect(() => {
    if (!group) {
      setExpenses([]);
      setExpensesLoading(false);
      return undefined;
    }
    setExpensesLoading(true);
    setExpensesError('');
    const expensesQuery = query(collection(db, 'expenses'), where('groupId', '==', groupId));
    const unsubscribe = onSnapshot(expensesQuery, (snapshot) => {
      const nextExpenses = snapshot.docs.map((expenseDocument) => ({ id: expenseDocument.id, ...expenseDocument.data() }));
      nextExpenses.sort((first, second) => (second.occurredAt?.toMillis?.() || 0) - (first.occurredAt?.toMillis?.() || 0));
      setExpenses(nextExpenses);
      setExpensesLoading(false);
    }, (snapshotError) => {
      setExpensesError(snapshotError.code === 'permission-denied' ? 'You do not have access to this group’s expenses.' : 'We could not load the expense list.');
      setExpensesLoading(false);
    });
    return unsubscribe;
  }, [group, groupId]);

  const members = useMemo(() => group ? group.members.map((uid, index) => ({ uid, email: group.memberEmails?.[index] || uid })) : [], [group]);
  const totalByCurrency = expenses.reduce((totals, expense) => ({ ...totals, [expense.currency || 'SGD']: (totals[expense.currency || 'SGD'] || 0) + Number(expense.amountCents || 0) }), {});
  const currencies = Object.keys(totalByCurrency);
  const totalLabel = currencies.length > 1 ? 'Multiple' : formatMoney(totalByCurrency[currencies[0] || 'SGD'], currencies[0] || 'SGD');
  const showNotice = (message) => { setNotice(message); setTimeout(() => setNotice(''), 3500); };

  if (loading) return <div className="page-view"><div className="detail-loading"><div className="content-skeleton"></div><div className="content-skeleton"></div></div></div>;
  if (accessDenied) return <div className="page-view"><button className="back-link" type="button" onClick={() => navigate('/groups')}>← Back to groups</button><div className="empty-panel empty-panel--large"><span className="empty-panel__icon empty-panel__icon--lock">⌁</span><h2>Access denied</h2><p>You’re not a member of this group, so its private details are hidden.</p><button className="button button--secondary" type="button" onClick={() => navigate('/groups')}>Return to my groups</button></div></div>;
  if (error || !group) return <div className="page-view"><button className="back-link" type="button" onClick={() => navigate('/groups')}>← Back to groups</button><div className="inline-error" role="alert">{error || 'This group is not available.'}</div></div>;

  return <div className="page-view"><button className="back-link" type="button" onClick={() => navigate('/groups')}>← Back to groups</button><div className="detail-header"><div className="detail-heading"><span className="detail-emoji" aria-hidden="true">{group.emoji || '◉'}</span><div><p className="page-kicker">GROUP WORKSPACE</p><h1>{group.name}</h1><p className="page-subtitle">{members.length} {members.length === 1 ? 'member' : 'members'} · Shared expenses</p></div></div><div className="page-header__actions"><button className="button button--secondary" type="button" onClick={() => setModalOpen(true)}>＋ Add expense</button><button className="button button--primary" type="button" onClick={() => showNotice('Settlement tools are coming in the next step.')}>Settle up</button></div></div>{notice && <div className="toast-message toast-message--info" role="status">{notice}</div>}<section className="detail-summary-grid"><article className="detail-summary-card"><small>Total spending</small><strong>{expensesLoading ? '—' : totalLabel}</strong><span>{currencies.length > 1 ? 'Across multiple currencies' : 'Across all expenses'}</span></article><article className="detail-summary-card"><small>Your balance</small><strong className="balance-neutral">$0.00</strong><span>Settlement calculations coming next</span></article></section><section className="details-content-grid"><div className="detail-panel"><div className="section-title-row"><div><p className="page-kicker">PEOPLE</p><h2>Members</h2></div><span className="member-count">{members.length}</span></div><ul className="member-list">{members.map((member, index) => <li key={member.uid}><span className={`user-avatar user-avatar--${index % 3}`}>{(member.email || '?').slice(0, 1).toUpperCase()}</span><span><strong>{member.uid === user.uid ? 'You' : member.email}</strong><small>{member.uid === user.uid ? 'Account owner' : 'Group member'}</small></span></li>)}</ul></div><div className="detail-panel expense-panel"><div className="section-title-row"><div><p className="page-kicker">LEDGER</p><h2>Expenses</h2></div><span className="expense-count">{expenses.length}</span></div>{expensesError && <div className="inline-error" role="alert">{expensesError}</div>}{expensesLoading ? <div className="expense-list-skeleton"><div className="content-skeleton"></div><div className="content-skeleton"></div></div> : expenses.length === 0 ? <div className="small-empty"><span>✦</span><h3>No expenses yet</h3><p>Add your first shared expense when you’re ready.</p><button className="text-link-button" type="button" onClick={() => setModalOpen(true)}>Add an expense →</button></div> : <div className="expense-list">{expenses.map((expense) => <ExpenseCard key={expense.id} expense={expense} members={members} />)}</div>}</div></section>{modalOpen && <AddExpenseModal group={group} user={user} onClose={() => setModalOpen(false)} onAdded={(description) => showNotice(`${description} was added successfully.`)} />}</div>;
}

export default GroupDetails;
