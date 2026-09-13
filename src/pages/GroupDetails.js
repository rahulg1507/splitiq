import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { db } from '../firebase/config';

function formatCurrency(value) {
  return `$${Number(value || 0).toFixed(2)}`;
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
  const [accessDenied, setAccessDenied] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    setAccessDenied(false);
    const unsubscribe = onSnapshot(doc(db, 'groups', groupId), (snapshot) => {
      if (!snapshot.exists()) {
        setError('This group could not be found.');
        setLoading(false);
        return;
      }
      const groupData = snapshot.data();
      if (!groupData.members?.includes(user.uid)) {
        setAccessDenied(true);
        setGroup(null);
        setLoading(false);
        return;
      }
      setGroup({ id: snapshot.id, ...groupData });
      setAccessDenied(false);
      setLoading(false);
    }, (snapshotError) => {
      setLoading(false);
      if (snapshotError.code === 'permission-denied') setAccessDenied(true);
      else setError('We could not load this group. Check your connection and try again.');
    });
    return unsubscribe;
  }, [groupId, user.uid]);

  useEffect(() => {
    if (!group) return undefined;
    setExpensesLoading(true);
    const unsubscribe = onSnapshot(collection(db, 'groups', groupId, 'expenses'), (snapshot) => {
      setExpenses(snapshot.docs.map((expenseDocument) => ({ id: expenseDocument.id, ...expenseDocument.data() })));
      setExpensesLoading(false);
    }, () => {
      setExpenses([]);
      setExpensesLoading(false);
    });
    return unsubscribe;
  }, [group, groupId]);

  if (loading) return <div className="page-view"><div className="detail-loading"><div className="content-skeleton"></div><div className="content-skeleton"></div></div></div>;
  if (accessDenied) return <div className="page-view"><button className="back-link" type="button" onClick={() => navigate('/groups')}>← Back to groups</button><div className="empty-panel empty-panel--large"><span className="empty-panel__icon empty-panel__icon--lock">⌁</span><h2>Access denied</h2><p>You’re not a member of this group, so its private details are hidden.</p><button className="button button--secondary" type="button" onClick={() => navigate('/groups')}>Return to my groups</button></div></div>;
  if (error || !group) return <div className="page-view"><button className="back-link" type="button" onClick={() => navigate('/groups')}>← Back to groups</button><div className="inline-error" role="alert">{error || 'This group is not available.'}</div></div>;

  const totalSpending = expenses.reduce((total, expense) => total + Number(expense.amount || 0), 0);
  const members = group.memberEmails || [];
  const showTemporaryNotice = (message) => { setNotice(message); setTimeout(() => setNotice(''), 3500); };

  return <div className="page-view"><button className="back-link" type="button" onClick={() => navigate('/groups')}>← Back to groups</button><div className="detail-header"><div className="detail-heading"><span className="detail-emoji" aria-hidden="true">{group.emoji || '◉'}</span><div><p className="page-kicker">GROUP WORKSPACE</p><h1>{group.name}</h1><p className="page-subtitle">{members.length} {members.length === 1 ? 'member' : 'members'} · Shared expenses</p></div></div><div className="page-header__actions"><button className="button button--secondary" type="button" onClick={() => showTemporaryNotice('Expense tracking is coming in the next step.')}>＋ Add expense</button><button className="button button--primary" type="button" onClick={() => showTemporaryNotice('Settlement tools are coming in the next step.')}>Settle up</button></div></div>{notice && <div className="toast-message toast-message--info" role="status">{notice}</div>}<section className="detail-summary-grid"><article className="detail-summary-card"><small>Total spending</small><strong>{expensesLoading ? '—' : formatCurrency(totalSpending)}</strong><span>Across all expenses</span></article><article className="detail-summary-card"><small>Your balance</small><strong className="balance-neutral">$0.00</strong><span>No unsettled expenses</span></article></section><section className="details-content-grid"><div className="detail-panel"><div className="section-title-row"><div><p className="page-kicker">PEOPLE</p><h2>Members</h2></div><span className="member-count">{members.length}</span></div><ul className="member-list">{members.map((memberEmail, index) => <li key={`${memberEmail}-${index}`}><span className={`user-avatar user-avatar--${index % 3}`}>{(memberEmail || '?').slice(0, 1).toUpperCase()}</span><span><strong>{memberEmail === user.email ? 'You' : memberEmail || 'Member'}</strong><small>{memberEmail === user.email ? 'Account owner' : 'Group member'}</small></span></li>)}</ul></div><div className="detail-panel expense-panel"><div className="section-title-row"><div><p className="page-kicker">LEDGER</p><h2>Expenses</h2></div></div>{expenses.length === 0 ? <div className="small-empty"><span>✦</span><h3>No expenses yet</h3><p>Add your first shared expense when you’re ready.</p><button className="text-link-button" type="button" onClick={() => showTemporaryNotice('Expense tracking is coming in the next step.')}>Add an expense →</button></div> : <ul>{expenses.map((expense) => <li key={expense.id}>{expense.description || 'Shared expense'} <strong>{formatCurrency(expense.amount)}</strong></li>)}</ul>}</div></section></div>;
}

export default GroupDetails;
