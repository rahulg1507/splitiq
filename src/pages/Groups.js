import { useState } from 'react';
import { useOutletContext } from 'react-router-dom';
import CreateGroupModal from '../components/CreateGroupModal';
import GroupCard from '../components/GroupCard';
import useUserGroups from '../hooks/useUserGroups';

function Groups() {
  const { user, authLoading } = useOutletContext();
  const { groups, loading, error } = useUserGroups(user, authLoading);
  const [modalOpen, setModalOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  return <div className="page-view"><div className="page-header"><div><p className="page-kicker">WORKSPACES</p><h1>My groups</h1><p className="page-subtitle">All your shared plans, in one place.</p></div><button className="button button--primary" type="button" onClick={() => setModalOpen(true)}>＋ Create group</button></div>{successMessage && <div className="toast-message" role="status">✓ {successMessage}</div>}{error && <div className="inline-error" role="alert">{error}</div>}{loading ? <div className="groups-grid"><div className="content-skeleton"></div><div className="content-skeleton"></div><div className="content-skeleton"></div></div> : groups.length === 0 ? <div className="empty-panel empty-panel--large"><span className="empty-panel__icon">◉</span><h2>No groups yet</h2><p>Create a group for a trip, a home, or any plan you share with others.</p><button className="button button--primary" type="button" onClick={() => setModalOpen(true)}>Create your first group</button></div> : <div className="groups-grid">{groups.map((group) => <GroupCard key={group.id} group={group} />)}</div>}{modalOpen && <CreateGroupModal user={user} onClose={() => setModalOpen(false)} onCreated={(name) => setSuccessMessage(`${name} was created successfully.`)} />}</div>;
}

export default Groups;
