import { useEffect, useMemo, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { Link, useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { db } from '../firebase/config';
import ExpenseDetailsModal from '../components/ExpenseDetailsModal';
import UserAvatar from '../components/UserAvatar';
import useGroupExpenses from '../hooks/useGroupExpenses';
import useMemberProfiles from '../hooks/useMemberProfiles';
import { formatMoney } from '../utils/expenseCalculations';
import { getCategoryMeta } from '../utils/categories';
import { calculateAnalytics, getAvailableCurrencies } from '../utils/analytics';
import '../analytics.css';

const RANGE_OPTIONS = [
  ['this-month', 'This month'],
  ['last-month', 'Last month'],
  ['last-3-months', 'Last 3 months'],
  ['this-year', 'This year'],
  ['all', 'All time'],
  ['custom', 'Custom range'],
];

function groupErrorMessage(error) {
  if (error?.code === 'permission-denied') return 'Firestore denied access to this group. Only group members can view its analytics.';
  if (error?.code === 'unavailable') return 'This group is temporarily unavailable. Check your connection and try again.';
  return `We could not load this group${error?.message ? `: ${error.message}` : '.'}`;
}

function expenseDate(expense) {
  const timestamp = expense?.occurredAt || expense?.createdAt;
  return timestamp?.toDate ? timestamp.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'Recently';
}

function AnalyticsSummaryCard({ label, value, detail, accent }) {
  return <article className={`analytics-summary-card analytics-summary-card--${accent}`}><p>{label}</p><strong>{value}</strong><span>{detail}</span></article>;
}

function Breakdown({ analytics }) {
  let offset = 0;
  const stops = analytics.categoryBreakdown.map((item, index) => {
    const color = ['#6366f1', '#22d3ee', '#22c55e', '#f59e0b', '#ec4899', '#8b5cf6', '#14b8a6'][index % 7];
    const start = offset;
    offset += item.percentage;
    return `${color} ${start}% ${offset}%`;
  });
  return <section className="analytics-card analytics-breakdown"><div className="analytics-card__heading"><div><p className="page-kicker">WHERE IT GOES</p><h2>Category breakdown</h2></div><span>{analytics.expenseCount} expenses</span></div><div className="analytics-breakdown__body"><div className="analytics-donut" style={{ background: stops.length ? `conic-gradient(${stops.join(', ')})` : 'var(--surface-raised)' }} role="img" aria-label="Spending by category"><div><strong>{formatMoney(analytics.totalCents, analytics.currency)}</strong><span>Total</span></div></div><ul className="analytics-legend">{analytics.categoryBreakdown.map((item, index) => { const meta = getCategoryMeta(item.label); return <li key={item.label}><span className={`analytics-legend__dot analytics-legend__dot--${index % 7}`} aria-hidden="true">{meta.icon}</span><span><strong>{item.label}</strong><small>{item.count} {item.count === 1 ? 'expense' : 'expenses'} · {item.percentage}%</small></span><b>{formatMoney(item.amountCents, analytics.currency)}</b></li>; })}</ul></div></section>;
}

function MemberTotals({ analytics, members }) {
  return <section className="analytics-card"><div className="analytics-card__heading"><div><p className="page-kicker">MONEY FLOW</p><h2>Paid vs. share</h2></div><span>Current filter</span></div><div className="analytics-member-table"><div className="analytics-member-table__head"><span>Member</span><span>Paid</span><span>Share</span></div>{members.map((member) => <div className="analytics-member-row" key={member.uid}><span><UserAvatar profile={member} className="participant-avatar" alt="" /><strong>{member.displayName}</strong></span><b>{formatMoney(analytics.paidBy[member.uid] || 0, analytics.currency)}</b><b>{formatMoney(analytics.shareByMember[member.uid] || 0, analytics.currency)}</b></div>)}</div></section>;
}

function Timeline({ analytics }) {
  const points = analytics.timeline.slice(-12);
  const maximum = Math.max(...points.map((point) => point.amountCents), 1);
  return <section className="analytics-card"><div className="analytics-card__heading"><div><p className="page-kicker">TREND</p><h2>Spending over time</h2></div><span>Grouped by {analytics.timelineGranularity}</span></div><figure className="analytics-timeline"><svg viewBox="0 0 720 250" role="img" aria-labelledby="timeline-title timeline-description"><title id="timeline-title">Spending over time</title><desc id="timeline-description">A bar chart showing spending for the selected period.</desc>{points.map((point, index) => { const width = 42; const gap = 14; const x = 24 + index * ((672 - gap * Math.max(points.length - 1, 0)) / Math.max(points.length, 1)); const height = Math.max(5, (point.amountCents / maximum) * 165); return <g key={point.key}><rect className="analytics-bar" x={x} y={195 - height} width={width} height={height} rx="8"><title>{point.label}: {formatMoney(point.amountCents, analytics.currency)}</title></rect><text x={x + width / 2} y="220" textAnchor="middle">{point.label}</text></g>; })}</svg><figcaption>{points.length ? `Showing ${points.length} ${analytics.timelineGranularity} periods. ${analytics.dateRange.label}.` : 'No spending in this period.'}</figcaption><div className="analytics-timeline-summary">{analytics.timeline.map((point) => <span key={point.key}>{point.label}: <strong>{formatMoney(point.amountCents, analytics.currency)}</strong></span>)}</div></figure></section>;
}

function ExpenseList({ title, eyebrow, expenses, currency, members, onOpen }) {
  const memberById = (uid) => members.find((member) => member.uid === uid) || { uid, displayName: 'Group member' };
  return <section className="analytics-card analytics-expense-list"><div className="analytics-card__heading"><div><p className="page-kicker">{eyebrow}</p><h2>{title}</h2></div><span>Top {expenses.length}</span></div><div className="analytics-expense-rows">{expenses.map((expense) => <button className="analytics-expense-row" type="button" key={expense.id} onClick={() => onOpen(expense)}><span className="analytics-expense-row__icon" aria-hidden="true">{getCategoryMeta(expense.category).icon}</span><span><strong>{expense.description || 'Untitled expense'}</strong><small>{expenseDate(expense)} · Paid by {memberById(expense.paidBy).displayName}</small></span><b>{formatMoney(expense.amountCents, currency)} <span aria-hidden="true">→</span></b></button>)}</div></section>;
}

function GroupAnalytics() {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { user, authLoading, profile } = useOutletContext();
  const [group, setGroup] = useState(null);
  const [groupLoading, setGroupLoading] = useState(true);
  const [groupError, setGroupError] = useState('');
  const [accessDenied, setAccessDenied] = useState(false);
  const [range, setRange] = useState('this-month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [selectedCurrency, setSelectedCurrency] = useState('');
  const [selectedExpense, setSelectedExpense] = useState(null);

  useEffect(() => {
    let active = true;
    if (authLoading || !user?.uid || !groupId) return () => { active = false; };
    setGroupLoading(true);
    setGroupError('');
    setAccessDenied(false);
    const unsubscribe = onSnapshot(doc(db, 'groups', groupId), (snapshot) => {
      if (!active) return;
      if (!snapshot.exists()) {
        setGroup(null);
        setGroupError('This group could not be found.');
      } else {
        const data = snapshot.data();
        if (process.env.NODE_ENV !== 'production') console.debug('[SplitIQ] Analytics group diagnostics', { groupId, members: data.members || [], uid: user.uid });
        if (!Array.isArray(data.members) || !data.members.includes(user.uid)) {
          setGroup(null);
          setAccessDenied(true);
        } else setGroup({ id: snapshot.id, ...data });
      }
      setGroupLoading(false);
    }, (error) => {
      console.error('[SplitIQ] Failed to load analytics group:', error);
      if (!active) return;
      setGroup(null);
      setGroupError(groupErrorMessage(error));
      setGroupLoading(false);
    });
    return () => { active = false; unsubscribe(); };
  }, [authLoading, groupId, user]);

  const { expenses, loading: expensesLoading, error: expensesError } = useGroupExpenses(groupId, Boolean(group));
  const memberIds = useMemo(() => group?.members || [], [group?.members]);
  const { profiles } = useMemberProfiles(memberIds);
  const members = useMemo(() => memberIds.map((uid) => ({ uid, displayName: profiles[uid]?.displayName || 'Group member', photoURL: profiles[uid]?.photoURL || null })), [memberIds, profiles]);
  const currencies = useMemo(() => getAvailableCurrencies(expenses), [expenses]);
  useEffect(() => {
    if (!currencies.length) setSelectedCurrency('');
    else if (!currencies.includes(selectedCurrency)) setSelectedCurrency(currencies[0]);
  }, [currencies, selectedCurrency]);
  const analytics = useMemo(() => calculateAnalytics(expenses, memberIds, { range, startDate: customStart, endDate: customEnd, currency: selectedCurrency || currencies[0] || 'SGD' }), [customEnd, customStart, currencies, expenses, memberIds, range, selectedCurrency]);
  const customRangeInvalid = range === 'custom' && (!customStart || !customEnd || customStart > customEnd);

  if (groupLoading) return <div className="page-view"><div className="analytics-loading"><div className="content-skeleton"></div><div className="content-skeleton"></div><div className="content-skeleton"></div></div></div>;
  if (accessDenied) return <div className="page-view"><Link className="back-link" to={`/groups/${groupId}`}>← Back to group</Link><div className="empty-panel empty-panel--large"><span className="empty-panel__icon">⌁</span><h2>Access denied</h2><p>You’re not a member of this group, so its private analytics are hidden.</p><Link className="button button--secondary" to="/groups">Return to my groups</Link></div></div>;
  if (groupError || !group) return <div className="page-view"><Link className="back-link" to="/groups">← Back to groups</Link><div className="empty-panel empty-panel--large"><h2>Analytics unavailable</h2><p>{groupError || 'This group is not available.'}</p><Link className="button button--secondary" to="/groups">Return to groups</Link></div></div>;

  const openExpense = (expense) => setSelectedExpense(expense);
  const closeDetails = () => setSelectedExpense(null);
  const openGroup = () => navigate(`/groups/${groupId}`);
  return <div className="page-view analytics-page"><div className="page-header"><div><Link className="back-link" to={`/groups/${groupId}`}>← {group.name}</Link><p className="page-kicker">INSIGHTS</p><h1>Spending analytics</h1><p className="page-subtitle">A clear view of where {group.name} spending is going.</p></div><button className="button button--secondary" type="button" onClick={openGroup}>Open group</button></div><section className="analytics-filters" aria-label="Analytics filters"><label><span>Time period</span><select value={range} onChange={(event) => setRange(event.target.value)}>{RANGE_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>{range === 'custom' && <><label><span>Start date</span><input type="date" value={customStart} onChange={(event) => setCustomStart(event.target.value)} /></label><label><span>End date</span><input type="date" value={customEnd} onChange={(event) => setCustomEnd(event.target.value)} /></label></>}{currencies.length > 0 && <label><span>Currency</span><select value={selectedCurrency} onChange={(event) => setSelectedCurrency(event.target.value)}>{currencies.map((currency) => <option key={currency} value={currency}>{currency}</option>)}</select></label>}<p>Uses expense date, with a safe created-date fallback for legacy records. Currencies are shown separately.</p></section>{expensesError && <div className="inline-error" role="alert">{expensesError}</div>}{customRangeInvalid ? <div className="empty-panel analytics-empty"><h2>Choose a valid date range</h2><p>Select both dates, with the start date on or before the end date.</p></div> : expensesLoading ? <div className="analytics-loading"><div className="content-skeleton"></div><div className="content-skeleton"></div></div> : !analytics.expenses.length ? <div className="empty-panel analytics-empty"><span className="empty-panel__icon">◌</span><h2>No spending in this view</h2><p>Try another time period or add an expense to this group.</p><button className="button button--primary" type="button" onClick={openGroup}>Go to group expenses</button></div> : <><section className="analytics-summary-grid"><AnalyticsSummaryCard label="Total spending" value={formatMoney(analytics.totalCents, analytics.currency)} detail={analytics.dateRange.label} accent="indigo" /><AnalyticsSummaryCard label="Average expense" value={formatMoney(analytics.averageCents, analytics.currency)} detail="Per recorded expense" accent="cyan" /><AnalyticsSummaryCard label="Expenses" value={analytics.expenseCount} detail={`In ${analytics.currency}`} accent="green" /><AnalyticsSummaryCard label="Largest expense" value={formatMoney(analytics.largestExpense?.amountCents || 0, analytics.currency)} detail={analytics.largestExpense?.description || 'None recorded'} accent="orange" /></section><Breakdown analytics={analytics} /><div className="analytics-two-column"><MemberTotals analytics={analytics} members={members} /><Timeline analytics={analytics} /></div><div className="analytics-two-column"><ExpenseList title="Recent expenses" eyebrow="LEDGER" expenses={analytics.recentExpenses} currency={analytics.currency} members={members} onOpen={openExpense} /><ExpenseList title="Largest expenses" eyebrow="TOP SPEND" expenses={analytics.largestExpenses} currency={analytics.currency} members={members} onOpen={openExpense} /></div></>}{selectedExpense && <ExpenseDetailsModal expense={selectedExpense} group={group} user={user} profile={profile} members={members} onClose={closeDetails} onEdit={() => { closeDetails(); openGroup(); }} onDeleted={closeDetails} />}</div>;
}

export default GroupAnalytics;
