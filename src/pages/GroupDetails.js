import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import AddExpenseModal from '../components/AddExpenseModal';
import BalanceSummary from '../components/BalanceSummary';
import ExpenseDetailsModal from '../components/ExpenseDetailsModal';
import ExpenseCard from '../components/ExpenseCard';
import InviteMembersModal from '../components/InviteMembersModal';
import SettleUpModal from '../components/SettleUpModal';
import UserAvatar from '../components/UserAvatar';
import { db } from '../firebase/config';
import useMemberProfiles from '../hooks/useMemberProfiles';
import { applySettlements, calculateBalances, minimumTransactions } from '../utils/settlement';
import { calculateGroupBalances } from '../utils/expenseCalculations';
import '../expense-ui.css';

function formatMoney(cents, currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2 }).format(Number(cents || 0) / 100);
}

function GroupDetails() {
  const { user, authLoading, profile } = useOutletContext();
  const { groupId } = useParams();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [expenses, setExpenses] = useState([]);
  const [settlements, setSettlements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expensesLoading, setExpensesLoading] = useState(true);
  const [settlementsLoading, setSettlementsLoading] = useState(true);
  const [error, setError] = useState('');
  const [expensesError, setExpensesError] = useState('');
  const [settlementsError, setSettlementsError] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [selectedExpense, setSelectedExpense] = useState(null);
  const [settlementModalOpen, setSettlementModalOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') {
      console.debug('[SplitIQ] GroupDetails loading diagnostics', {
        routeGroupId: groupId,
        authUid: user?.uid || null,
        loading,
        groupLoaded: Boolean(group),
        groupMembers: group?.members || [],
        error: error || null,
        accessDenied,
      });
    }
  }, [accessDenied, error, group, groupId, loading, user?.uid]);

  useEffect(() => {
    setGroup(null);
    setLoading(true);
    setError('');
    setAccessDenied(false);
    const unsubscribe = onSnapshot(doc(db, 'groups', groupId), (snapshot) => {
      if (!snapshot.exists()) {
        if (process.env.NODE_ENV !== 'production') console.debug('[SplitIQ] Group snapshot does not exist', { routeGroupId: groupId, authUid: user.uid });
        setGroup(null);
        setError('This group could not be found.');
        setLoading(false);
        return;
      }
      const groupData = snapshot.data();
      if (process.env.NODE_ENV !== 'production') {
        console.debug('[SplitIQ] Selected group authorization diagnostics', {
          uid: user.uid,
          groupId,
          members: groupData.members || [],
        });
      }
      if (!groupData.members?.includes(user.uid)) {
        setGroup(null);
        setAccessDenied(true);
        setLoading(false);
        return;
      }
      setGroup({ id: snapshot.id, ...groupData });
      setLoading(false);
    }, (snapshotError) => {
      console.error('[SplitIQ] Failed to load group:', snapshotError);
      if (process.env.NODE_ENV !== 'production') console.debug('[SplitIQ] Group Firestore error', { routeGroupId: groupId, authUid: user.uid, code: snapshotError.code || null });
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
      console.error('[SplitIQ] Failed to load group expenses:', snapshotError);
      setExpensesError(snapshotError.code === 'permission-denied' ? 'You do not have access to this group’s expenses.' : 'We could not load the expense list.');
      setExpensesLoading(false);
    });
    return unsubscribe;
  }, [group, groupId]);

  useEffect(() => {
    if (!group) {
      setSettlements([]);
      setSettlementsLoading(false);
      return undefined;
    }
    setSettlementsLoading(true);
    setSettlementsError('');
    const settlementsQuery = query(collection(db, 'settlements'), where('groupId', '==', groupId));
    const unsubscribe = onSnapshot(settlementsQuery, (snapshot) => {
      const nextSettlements = snapshot.docs.map((settlementDocument) => ({ id: settlementDocument.id, ...settlementDocument.data() }));
      nextSettlements.sort((first, second) => (second.createdAt?.toMillis?.() || 0) - (first.createdAt?.toMillis?.() || 0));
      setSettlements(nextSettlements);
      setSettlementsLoading(false);
    }, (snapshotError) => {
      console.error('[SplitIQ] Failed to load group settlements:', snapshotError);
      setSettlementsError(snapshotError.code === 'permission-denied' ? 'You do not have access to this group’s settlements.' : 'We could not load settlement history.');
      setSettlementsLoading(false);
    });
    return unsubscribe;
  }, [group, groupId]);

  const memberIds = useMemo(() => group?.members || [], [group?.members]);
  const { profiles: memberProfiles, loading: memberProfilesLoading, error: memberProfilesError } = useMemberProfiles(memberIds);
  const members = useMemo(() => memberIds.map((uid) => ({
    uid,
    displayName: memberProfiles[uid]?.displayName || 'Group member',
    photoURL: memberProfiles[uid]?.photoURL || null,
  })), [memberIds, memberProfiles]);
  const currencies = useMemo(() => [...new Set([...expenses.map((expense) => expense.currency || 'SGD'), ...settlements.map((settlement) => settlement.currency || 'SGD')])], [expenses, settlements]);
  const totalByCurrency = expenses.reduce((totals, expense) => ({ ...totals, [expense.currency || 'SGD']: (totals[expense.currency || 'SGD'] || 0) + Number(expense.amountCents || 0) }), {});
  const balancesByCurrency = useMemo(() => calculateGroupBalances(expenses, memberIds), [expenses, memberIds]);
  const settlementData = useMemo(() => {
    const currencyList = currencies.length ? currencies : ['SGD'];
    try {
      const sections = currencyList.map((currency) => {
        const currencyExpenses = expenses.filter((expense) => (expense.currency || 'SGD') === currency);
        const currencySettlements = settlements.filter((settlement) => (settlement.currency || 'SGD') === currency);
        const balances = applySettlements(calculateBalances(currencyExpenses, memberIds), currencySettlements);
        const transactions = minimumTransactions(balances);
        return { groupId, currency, balances, transactions, totalOutstandingCents: Object.values(balances).filter((balance) => balance > 0).reduce((total, balance) => total + balance, 0) };
      });
      return { sections, error: '' };
    } catch (calculationError) {
      console.error('[SplitIQ] Could not calculate settlements:', calculationError);
      return { sections: [], error: 'We could not calculate the settlement plan because one of the stored amounts is invalid.' };
    }
  }, [currencies, expenses, groupId, memberIds, settlements]);
  const totalPayments = settlementData.sections.reduce((total, section) => total + section.transactions.length, 0);
  const showNotice = (message) => { setNotice(message); setTimeout(() => setNotice(''), 3500); };

  if (loading) return <div className="page-view"><div className="detail-loading"><div className="content-skeleton"></div><div className="content-skeleton"></div></div></div>;
  if (accessDenied) return <div className="page-view"><button className="back-link" type="button" onClick={() => navigate('/groups')}>← Back to groups</button><div className="empty-panel empty-panel--large"><span className="empty-panel__icon empty-panel__icon--lock">⌁</span><h2>Access denied</h2><p>You’re not a member of this group, so its private details are hidden.</p><button className="button button--secondary" type="button" onClick={() => navigate('/groups')}>Return to my groups</button></div></div>;
  if (error || !group) return <div className="page-view"><button className="back-link" type="button" onClick={() => navigate('/groups')}>← Back to groups</button><div className="empty-panel empty-panel--large"><span className="empty-panel__icon" aria-hidden="true">⌁</span><h2>Group not found</h2><p>{error || 'This group is not available or may have been removed.'}</p><button className="button button--secondary" type="button" onClick={() => navigate('/groups')}>Return to groups</button></div></div>;

  const summaryCurrency = currencies[0] || 'SGD';
  const summaryTotal = totalByCurrency[summaryCurrency] || 0;
  const openNewExpense = () => { setEditingExpense(null); setExpenseModalOpen(true); };
  const openEditExpense = (expense) => { setSelectedExpense(null); setEditingExpense(expense); setExpenseModalOpen(true); };
  const handleExpenseSaved = ({ action, description }) => showNotice(`${description} was ${action} successfully.`);
  return <div className="page-view"><button className="back-link" type="button" onClick={() => navigate('/groups')}>← Back to groups</button><div className="detail-header"><div className="detail-heading"><span className="detail-emoji" aria-hidden="true">{group.emoji || '◉'}</span><div><p className="page-kicker">GROUP WORKSPACE</p><h1>{group.name}</h1><p className="page-subtitle">{members.length} {members.length === 1 ? 'member' : 'members'} · Shared expenses</p></div></div><div className="page-header__actions"><button className="button button--secondary" type="button" onClick={() => setInviteModalOpen(true)}>＋ Invite members</button><button className="button button--secondary" type="button" onClick={openNewExpense}>＋ Add expense</button><button className="button button--primary" type="button" onClick={() => setSettlementModalOpen(true)}>Settle up{totalPayments > 0 ? ` · ${totalPayments}` : ''}</button></div></div>{notice && <div className="toast-message toast-message--info" role="status">{notice}</div>}{memberProfilesError && <div className="inline-error" role="status">Some member names are unavailable; affected members are shown with a safe fallback.</div>}<section className="detail-summary-grid"><article className="detail-summary-card"><small>Total spending</small><strong>{expensesLoading ? '—' : currencies.length > 1 ? 'Multiple' : formatMoney(summaryTotal, summaryCurrency)}</strong><span>{currencies.length > 1 ? 'Across multiple currencies' : 'Across all expenses'}</span></article><article className="detail-summary-card"><small>Settlement status</small><strong className={totalPayments ? 'settlement-status--open' : 'balance-positive'}>{settlementsLoading ? '—' : totalPayments ? `${totalPayments} payment${totalPayments === 1 ? '' : 's'}` : 'All settled'}</strong><span>{settlementsLoading ? 'Calculating balances' : totalPayments ? 'Ready to clear' : 'No outstanding balances'}</span></article></section><section className="details-content-grid"><div className="detail-panel"><div className="section-title-row"><div><p className="page-kicker">PEOPLE</p><h2>Members</h2></div><span className="member-count">{members.length}</span></div><ul className="member-list">{members.map((member) => <li key={member.uid}><UserAvatar profile={member} /><span><strong>{member.displayName}</strong><small>{member.uid === user.uid ? 'You · Account owner' : 'Group member'}</small></span></li>)}</ul></div><div className="detail-panel expense-panel"><div className="section-title-row"><div><p className="page-kicker">LEDGER</p><h2>Expenses</h2></div><span className="expense-count">{expenses.length}</span></div>{expensesError && <div className="inline-error" role="alert">{expensesError}</div>}{expensesLoading ? <div className="expense-list-skeleton"><div className="content-skeleton"></div><div className="content-skeleton"></div></div> : expenses.length === 0 ? <div className="small-empty"><span>✦</span><h3>No expenses yet</h3><p>Add your first shared expense when you’re ready.</p><button className="text-link-button" type="button" onClick={openNewExpense}>Add an expense →</button></div> : <div className="expense-list">{expenses.map((expense) => <ExpenseCard key={expense.id} expense={expense} members={members} onOpen={setSelectedExpense} />)}</div>}</div></section><section className="detail-panel balance-panel"><div className="section-title-row"><div><p className="page-kicker">BALANCES</p><h2>Who owes what</h2></div><span className="page-subtitle">Raw balances by currency</span></div>{expensesLoading ? <div className="expense-list-skeleton"><div className="content-skeleton"></div></div> : <BalanceSummary balancesByCurrency={balancesByCurrency} members={members} />}</section>{inviteModalOpen && <InviteMembersModal group={group} user={user} authLoading={authLoading} onClose={() => setInviteModalOpen(false)} />}{expenseModalOpen && <AddExpenseModal group={group} members={members} user={user} profile={profile} expense={editingExpense} onClose={() => { setExpenseModalOpen(false); setEditingExpense(null); }} onSaved={handleExpenseSaved} />}{selectedExpense && <ExpenseDetailsModal expense={selectedExpense} group={group} user={user} profile={profile} members={members} onClose={() => setSelectedExpense(null)} onEdit={openEditExpense} onDeleted={(description) => showNotice(`${description} was deleted successfully.`)} />}{settlementModalOpen && <SettleUpModal sections={settlementData.sections} history={settlements} groupOwnerId={group.createdBy} members={members} user={user} loading={settlementsLoading || expensesLoading || memberProfilesLoading} error={settlementsError || settlementData.error} onClose={() => setSettlementModalOpen(false)} />}</div>;
}

export default GroupDetails;
