import { useEffect, useMemo, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import CreateGroupModal from '../components/CreateGroupModal';
import GroupCard from '../components/GroupCard';
import useDashboardBalances from '../hooks/useDashboardBalances';
import useRecurringExpenses from '../hooks/useRecurringExpenses';
import useBalanceNotifications from '../hooks/useBalanceNotifications';
import useUserGroups from '../hooks/useUserGroups';
import { formatMoney } from '../utils/expenseCalculations';
import { todayDateKey } from '../utils/recurrence';

function Dashboard() {
  const { user, authLoading, profile } = useOutletContext();
  const { groups, loading: groupsLoading, error: groupsError } = useUserGroups(user, authLoading);
  const financial = useDashboardBalances({ user, groups, authLoading, groupsLoading });
  const recurringGroupIds = useMemo(() => groups.map((group) => group.id), [groups]);
  const recurring = useRecurringExpenses({ groupIds: recurringGroupIds, userId: user?.uid || '', enabled: !authLoading && !groupsLoading });
  useBalanceNotifications({ userId: user?.uid || '', groups, groupBalances: financial.groupBalances, loading: authLoading || groupsLoading || financial.loading, error: financial.error });
  const [modalOpen, setModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [expenseMessage, setExpenseMessage] = useState('');
  const [selectedCurrency, setSelectedCurrency] = useState('');
  const displayName = profile?.displayName || user?.displayName || 'there';
  const loading = authLoading || groupsLoading || financial.loading;
  const error = groupsError || financial.error;

  useEffect(() => {
    if (!financial.currencies.length) {
      setSelectedCurrency('');
      return;
    }
    if (!financial.currencies.includes(selectedCurrency)) setSelectedCurrency(financial.currencies[0]);
  }, [financial.currencies, selectedCurrency]);

  const balanceReady = !loading && !financial.error;
  const displayCurrency = selectedCurrency || financial.currencies[0] || '';
  const selectedTotals = balanceReady ? financial.byCurrency[displayCurrency] : null;
  const dashboardGroups = useMemo(() => groups.map((group) => ({
    ...group,
    balance: balanceReady && displayCurrency ? financial.groupBalances[group.id]?.[displayCurrency] ?? 0 : null,
    balanceCurrency: displayCurrency,
    balanceLoading: !balanceReady,
    balanceError: Boolean(financial.error),
  })), [balanceReady, displayCurrency, financial.error, financial.groupBalances, groups]);

  useEffect(() => {
    if (process.env.NODE_ENV !== 'production' && !loading) {
      console.debug('[SplitIQ] Dashboard balance diagnostics', {
        uid: user?.uid || null,
        groupIds: groups.map((group) => group.id),
        selectedCurrency: displayCurrency || null,
        perGroup: groups.map((group) => ({
          groupId: group.id,
          balanceMinor: displayCurrency ? financial.groupBalances[group.id]?.[displayCurrency] ?? 0 : null,
          expenses: financial.expensesByGroup?.[group.id]?.length || 0,
          settlements: financial.settlementsByGroup?.[group.id]?.length || 0,
        })),
      });
    }
  }, [displayCurrency, financial.expensesByGroup, financial.groupBalances, financial.settlementsByGroup, groups, loading, user?.uid]);

  const showExpenseMessage = () => {
    setExpenseMessage('Expense tracking is available inside each group.');
    setTimeout(() => setExpenseMessage(''), 3500);
  };

  const summaryValue = (value) => !balanceReady || !displayCurrency ? '—' : formatMoney(value, displayCurrency);
  const summaryDetail = !balanceReady ? 'Loading group balances…' : displayCurrency ? `Across your ${displayCurrency} groups` : 'No recorded balances yet';
  const upcomingTemplates = useMemo(() => groups.flatMap((group) => (recurring.templatesByGroup[group.id] || []).map((template) => ({ ...template, groupName: group.name }))).filter((template) => template.active && !template.stopped && template.nextOccurrenceDate && template.nextOccurrenceDate > todayDateKey()).sort((first, second) => first.nextOccurrenceDate.localeCompare(second.nextOccurrenceDate)).slice(0, 4), [groups, recurring.templatesByGroup]);

  return <div className="page-view"><div className="page-header"><div><p className="page-kicker">OVERVIEW</p><h1>Good to see you, {displayName}.</h1><p className="page-subtitle">Here’s the latest on your shared spending.</p></div><div className="page-header__actions"><button className="button button--secondary" type="button" onClick={showExpenseMessage}>＋ Add expense</button><button className="button button--primary" type="button" onClick={() => setModalOpen(true)}>＋ Create group</button></div></div>{successMessage && <div className="toast-message" role="status">✓ {successMessage}</div>}{expenseMessage && <div className="toast-message toast-message--info" role="status">{expenseMessage}</div>}{error && <div className="inline-error" role="alert">{error}</div>}{financial.currencies.length > 0 && <div className="dashboard-currency-filter"><label htmlFor="dashboard-currency">Currency</label>{financial.currencies.length === 1 ? <strong id="dashboard-currency">{financial.currencies[0]}</strong> : <select id="dashboard-currency" value={selectedCurrency} onChange={(event) => setSelectedCurrency(event.target.value)}>{financial.currencies.map((currency) => <option key={currency} value={currency}>{currency}</option>)}</select>}</div>}
    <section className="summary-grid" aria-label="Spending summary"><article className="summary-card"><div className="summary-card__label"><span className="summary-icon summary-icon--red">↘</span><span>Total you owe</span></div><strong>{summaryValue(selectedTotals?.youOwe || 0)}</strong><small>{summaryDetail}</small></article><article className="summary-card"><div className="summary-card__label"><span className="summary-icon summary-icon--green">↗</span><span>Total owed to you</span></div><strong>{summaryValue(selectedTotals?.owedToYou || 0)}</strong><small>{summaryDetail}</small></article><article className="summary-card"><div className="summary-card__label"><span className="summary-icon summary-icon--indigo">◉</span><span>Active groups</span></div><strong>{groupsLoading || authLoading ? '—' : groups.length}</strong><small>{groups.length === 1 ? 'One shared space' : 'Shared spaces'}</small></article></section>
    <section id="activity" className="content-section"><div className="section-title-row"><div><p className="page-kicker">YOUR GROUPS</p><h2>Recent activity</h2></div><Link className="view-all-link" to="/groups">View all groups →</Link></div>{groupsLoading || authLoading ? <div className="dashboard-group-grid"><div className="content-skeleton"></div><div className="content-skeleton"></div></div> : groups.length === 0 ? <div className="empty-panel"><span className="empty-panel__icon">✦</span><h3>Your shared spaces will show up here.</h3><p>Create your first group to start tracking shared expenses together.</p><button className="button button--primary" type="button" onClick={() => setModalOpen(true)}>Create your first group</button></div> : <div className="dashboard-group-grid">{dashboardGroups.slice(0, 3).map((group) => <GroupCard key={group.id} group={group} showBalanceState />)}</div>}</section>
    {recurring.error && <div className="inline-error" role="status">Recurring schedules: {recurring.error}</div>}{upcomingTemplates.length > 0 && <section className="upcoming-recurring-panel"><div className="section-title-row"><div><p className="page-kicker">UP NEXT</p><h2>Upcoming recurring expenses</h2></div><span className="page-subtitle">Templates only · not owed yet</span></div><div className="upcoming-recurring-list">{upcomingTemplates.map((template) => <Link className="upcoming-recurring-item" to={`/groups/${template.groupId}`} key={template.id}><span className="upcoming-recurring-item__icon">↻</span><span><strong>{template.description}</strong><small>{template.groupName} · Due {template.nextOccurrenceDate}</small></span><b>{formatMoney(template.amountMinor, template.currency)}</b></Link>)}</div></section>}
    <section id="settings" className="account-note"><div><span className="account-note__icon">◎</span><div><h2>Keep your account in sync</h2><p>Your SplitIQ account is ready for your shared expenses.</p></div></div><span className="account-note__email">{profile?.displayName || 'Profile synced'}</span></section>
    {modalOpen && <CreateGroupModal user={user} onClose={() => setModalOpen(false)} onCreated={(name) => setSuccessMessage(`${name} was created successfully.`)} />}
  </div>;
}

export default Dashboard;
