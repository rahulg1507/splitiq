import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { db } from '../firebase/config';
import useGroupExpenses from '../hooks/useGroupExpenses';
import useMemberProfiles from '../hooks/useMemberProfiles';
import { formatMoney } from '../utils/expenseCalculations';
import { getCategoryMeta } from '../utils/categories';
import { buildGroupReportData, formatReportDate, reportExpenseDate, reportMemberName } from '../utils/report';
import '../report.css';

function GroupReport() {
  const { groupId } = useParams();
  const { user, authLoading } = useOutletContext();
  const navigate = useNavigate();
  const [group, setGroup] = useState(null);
  const [groupLoading, setGroupLoading] = useState(true);
  const [groupError, setGroupError] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);
  const [settlements, setSettlements] = useState([]);
  const [settlementsLoading, setSettlementsLoading] = useState(true);
  const [settlementsError, setSettlementsError] = useState('');

  useEffect(() => {
    if (authLoading || !user?.uid || !groupId) return undefined;
    setGroupLoading(true);
    setGroupError('');
    setAccessDenied(false);
    const unsubscribe = onSnapshot(doc(db, 'groups', groupId), (snapshot) => {
      if (!snapshot.exists()) {
        setGroup(null);
        setGroupError('This group could not be found.');
      } else {
        const data = snapshot.data();
        if (!Array.isArray(data.members) || !data.members.includes(user.uid)) {
          setGroup(null);
          setAccessDenied(true);
        } else setGroup({ id: snapshot.id, ...data });
      }
      setGroupLoading(false);
    }, (error) => {
      console.error('[SplitIQ] Failed to load report group:', error);
      setGroup(null);
      setAccessDenied(error.code === 'permission-denied');
      setGroupError(error.code === 'permission-denied' ? 'You do not have access to this group’s report.' : 'We could not load this group report.');
      setGroupLoading(false);
    });
    return unsubscribe;
  }, [authLoading, groupId, user?.uid]);

  const { expenses, loading: expensesLoading, error: expensesError } = useGroupExpenses(groupId, Boolean(group));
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
      setSettlements(snapshot.docs.map((settlementDocument) => ({ id: settlementDocument.id, ...settlementDocument.data() })));
      setSettlementsLoading(false);
    }, (error) => {
      console.error('[SplitIQ] Failed to load report settlements:', error);
      setSettlementsError(error.code === 'permission-denied' ? 'You do not have access to this group’s settlement history.' : 'We could not load settlement history.');
      setSettlementsLoading(false);
    });
    return unsubscribe;
  }, [group, groupId]);

  const memberIds = useMemo(() => group?.members || [], [group?.members]);
  const { profiles, loading: profilesLoading } = useMemberProfiles(memberIds);
  const members = useMemo(() => memberIds.map((uid) => ({ uid, displayName: profiles[uid]?.displayName || 'Group member', photoURL: profiles[uid]?.photoURL || null })), [memberIds, profiles]);
  const report = useMemo(() => (group ? buildGroupReportData({ group, expenses, settlements, members }) : null), [expenses, group, members, settlements]);
  const loading = groupLoading || expensesLoading || settlementsLoading || profilesLoading;

  if (groupLoading) return <div className="page-view"><div className="report-loading"><div className="content-skeleton"></div><div className="content-skeleton"></div></div></div>;
  if (accessDenied || groupError || !group) return <div className="page-view"><Link className="back-link" to={`/groups/${groupId}`}>← Back to group</Link><div className="empty-panel empty-panel--large"><h2>{accessDenied ? 'Access denied' : 'Report unavailable'}</h2><p>{groupError || 'This group report is not available.'}</p><Link className="button button--secondary" to="/groups">Return to groups</Link></div></div>;
  if (loading || !report) return <div className="page-view"><div className="report-loading"><div className="content-skeleton"></div><div className="content-skeleton"></div></div></div>;

  const memberName = (uid) => reportMemberName(members, uid);
  return <div className="page-view report-page"><div className="report-toolbar no-print"><Link className="back-link" to={`/groups/${groupId}`}>← Back to {group.name}</Link><div><button className="button button--secondary" type="button" onClick={() => navigate(`/groups/${groupId}`)}>Back to group</button><button className="button button--primary" type="button" onClick={() => window.print()}>Print / Save PDF</button></div></div>{(expensesError || settlementsError) && <div className="inline-error no-print" role="alert">{expensesError || settlementsError}</div>}<article className="print-report"><header className="report-header"><div><p className="report-brand"><span aria-hidden="true">ϟ</span> SplitIQ</p><p className="page-kicker">GROUP REPORT</p><h1>{group.name}</h1><p>Report generated {formatReportDate(report.generatedAt, true)}</p></div><span className="report-emoji" aria-hidden="true">{group.emoji || '◉'}</span></header><section className="report-section"><div className="report-section__heading"><div><p className="page-kicker">GROUP SUMMARY</p><h2>At a glance</h2></div></div><div className="report-stat-grid"><div><span>Members</span><strong>{members.length}</strong></div><div><span>Expenses</span><strong>{expenses.length}</strong></div><div><span>Recorded settlements</span><strong>{settlements.length}</strong></div></div><div className="report-currency-grid">{report.currencySections.length ? report.currencySections.map((section) => <div className="report-total" key={section.currency}><span>{section.currency} total spending</span><strong>{formatMoney(section.totalCents, section.currency)}</strong></div>) : <p className="report-muted">No expenses recorded yet.</p>}</div></section><section className="report-section"><div className="report-section__heading"><div><p className="page-kicker">BALANCES</p><h2>Current balances</h2></div><span>After recorded settlements</span></div>{report.currencySections.length ? report.currencySections.map((section) => <div className="report-currency-block" key={section.currency}><h3>{section.currency}</h3><div className="report-table-wrap"><table><thead><tr><th>Member</th><th>Balance</th><th>Status</th></tr></thead><tbody>{members.map((member) => { const balance = section.balances[member.uid] || 0; return <tr key={member.uid}><td>{memberName(member.uid)}</td><td className={balance > 0 ? 'report-positive' : balance < 0 ? 'report-negative' : ''}>{balance > 0 ? '+' : balance < 0 ? '−' : ''}{formatMoney(Math.abs(balance), section.currency)}</td><td>{balance > 0 ? 'You are owed' : balance < 0 ? 'You owe' : 'Settled'}</td></tr>; })}</tbody></table></div></div>) : <p className="report-muted">No balances to show yet.</p>}</section><section className="report-section"><div className="report-section__heading"><div><p className="page-kicker">SETTLEMENT SUMMARY</p><h2>Suggested payments</h2></div><span>Suggestions are not recorded payments</span></div>{report.currencySections.some((section) => section.suggestions.length) ? report.currencySections.map((section) => section.suggestions.length ? <div className="report-suggestion-list" key={section.currency}><h3>{section.currency}</h3>{section.suggestions.map((suggestion) => <p key={`${suggestion.from}-${suggestion.to}-${suggestion.amountCents}`}>{memberName(suggestion.from)} pays {memberName(suggestion.to)} <strong>{formatMoney(suggestion.amountCents, section.currency)}</strong></p>)}</div> : null) : <p className="report-muted">All settled up.</p>}</section><section className="report-section"><div className="report-section__heading"><div><p className="page-kicker">SPENDING BY CATEGORY</p><h2>Category totals</h2></div></div>{report.currencySections.length ? report.currencySections.map((section) => <div className="report-category-block" key={section.currency}><h3>{section.currency}</h3>{section.categoryBreakdown.length ? <div className="report-category-list">{section.categoryBreakdown.map((category) => <div key={category.label}><span><b>{getCategoryMeta(category.label).icon}</b>{category.label}</span><strong>{formatMoney(category.amountCents, section.currency)}</strong></div>)}</div> : <p className="report-muted">No category spending recorded.</p>}</div>) : <p className="report-muted">No expenses recorded yet.</p>}</section><section className="report-section"><div className="report-section__heading"><div><p className="page-kicker">RECENT EXPENSES</p><h2>Expense record</h2></div><span>{report.expenses.length} total</span></div>{report.expenses.length ? <div className="report-table-wrap"><table><thead><tr><th>Date</th><th>Description</th><th>Paid by</th><th>Amount</th><th>Category</th></tr></thead><tbody>{report.expenses.map((expense) => <tr key={expense.id}><td>{reportExpenseDate(expense) || 'Date unavailable'}</td><td>{expense.description || 'Untitled expense'}{expense.isRecurring && <small className="report-subline">Recurring {expense.recurringFrequency || 'schedule'}</small>}</td><td>{memberName(expense.paidBy)}</td><td>{formatMoney(Number(expense.amountCents || 0), expense.currency || 'SGD')}</td><td>{normalizeReportCategory(expense.category)}</td></tr>)}</tbody></table></div> : <p className="report-muted">No expenses recorded yet.</p>}</section><section className="report-section"><div className="report-section__heading"><div><p className="page-kicker">SETTLEMENT HISTORY</p><h2>Recorded payments</h2></div></div>{report.settlements.length ? <div className="report-table-wrap"><table><thead><tr><th>Date</th><th>From</th><th>To</th><th>Amount</th><th>Note</th></tr></thead><tbody>{report.settlements.map((settlement) => <tr key={settlement.id}><td>{formatReportDate(settlement.createdAt) || 'Date unavailable'}</td><td>{memberName(settlement.from)}</td><td>{memberName(settlement.to)}</td><td>{formatMoney(Number(settlement.amountMinor ?? settlement.amountCents ?? 0), settlement.currency || 'SGD')}</td><td>{settlement.note || '—'}</td></tr>)}</tbody></table></div> : <p className="report-muted">No settlement payments recorded.</p>}</section><footer className="report-footer">This report is generated from SplitIQ group records. Suggested payments do not indicate that a payment occurred.</footer></article></div>;
}

function normalizeReportCategory(category) {
  return getCategoryMeta(category).label;
}

export default GroupReport;
