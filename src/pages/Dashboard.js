import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import CreateGroupModal from '../components/CreateGroupModal';
import GroupCard from '../components/GroupCard';
import useUserGroups from '../hooks/useUserGroups';

function Dashboard() {
  const { user, authLoading, profile } = useOutletContext();
  const { groups, loading, error } = useUserGroups(user, authLoading);
  const [modalOpen, setModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [expenseMessage, setExpenseMessage] = useState('');
  const displayName = profile?.displayName || user?.displayName || 'there';

  const showExpenseMessage = () => {
    setExpenseMessage('Expense tracking is coming in the next step.');
    setTimeout(() => setExpenseMessage(''), 3500);
  };

  return <div className="page-view"><div className="page-header"><div><p className="page-kicker">OVERVIEW</p><h1>Good to see you, {displayName}.</h1><p className="page-subtitle">Here’s the latest on your shared spending.</p></div><div className="page-header__actions"><button className="button button--secondary" type="button" onClick={showExpenseMessage}>＋ Add expense</button><button className="button button--primary" type="button" onClick={() => setModalOpen(true)}>＋ Create group</button></div></div>{successMessage && <div className="toast-message" role="status">✓ {successMessage}</div>}{expenseMessage && <div className="toast-message toast-message--info" role="status">{expenseMessage}</div>}{error && <div className="inline-error" role="alert">{error}</div>}
    <section className="summary-grid" aria-label="Spending summary"><article className="summary-card"><div className="summary-card__label"><span className="summary-icon summary-icon--red">↘</span><span>Total you owe</span></div><strong>$0.00</strong><small>Across all groups</small></article><article className="summary-card"><div className="summary-card__label"><span className="summary-icon summary-icon--green">↗</span><span>Total owed to you</span></div><strong>$0.00</strong><small>Across all groups</small></article><article className="summary-card"><div className="summary-card__label"><span className="summary-icon summary-icon--indigo">◉</span><span>Active groups</span></div><strong>{loading ? '—' : groups.length}</strong><small>{groups.length === 1 ? 'One shared space' : 'Shared spaces'}</small></article></section>
    <section id="activity" className="content-section"><div className="section-title-row"><div><p className="page-kicker">YOUR GROUPS</p><h2>Recent activity</h2></div><Link className="view-all-link" to="/groups">View all groups →</Link></div>{loading ? <div className="dashboard-group-grid"><div className="content-skeleton"></div><div className="content-skeleton"></div></div> : groups.length === 0 ? <div className="empty-panel"><span className="empty-panel__icon">✦</span><h3>Your shared spaces will show up here.</h3><p>Create your first group to start tracking shared expenses together.</p><button className="button button--primary" type="button" onClick={() => setModalOpen(true)}>Create your first group</button></div> : <div className="dashboard-group-grid">{groups.slice(0, 3).map((group) => <GroupCard key={group.id} group={group} />)}</div>}</section>
    <section id="settings" className="account-note"><div><span className="account-note__icon">◎</span><div><h2>Keep your account in sync</h2><p>Your SplitIQ account is ready for your shared expenses.</p></div></div><span className="account-note__email">{profile?.displayName || 'Profile synced'}</span></section>
    {modalOpen && <CreateGroupModal user={user} onClose={() => setModalOpen(false)} onCreated={(name) => setSuccessMessage(`${name} was created successfully.`)} />}
  </div>;
}

export default Dashboard;
