import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { Link, useOutletContext } from 'react-router-dom';
import { db } from '../firebase/config';
import useMemberProfiles from '../hooks/useMemberProfiles';
import '../dashboard.css';

function activityDate(item) {
  const timestamp = item.createdAt || item.occurredAt;
  if (!timestamp?.toDate) return 'Recently';
  return timestamp.toDate().toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function activityError(error) {
  if (error?.code === 'permission-denied') return 'Firestore denied access to activity. Add the authenticated-user activity rule before using this page.';
  if (error?.code === 'unavailable') return 'Activity is temporarily unavailable. Check your connection and try again.';
  return `We could not load activity${error?.message ? `: ${error.message}` : '. Check your connection and try again.'}`;
}

function Activity() {
  const { user, authLoading, profile } = useOutletContext();
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const userUid = user?.uid || '';
  const activityUserIds = activities.map((item) => item.userId || userUid);
  const { profiles } = useMemberProfiles(activityUserIds);

  function activityMessage(item) {
    const actorName = profiles[item.userId]?.displayName || profile?.displayName || 'Group member';
    if (item.type === 'member_joined') return `${actorName} joined the group.`;
    if (item.type === 'expense_created') return `${actorName} added an expense.`;
    if (item.type === 'settlement_created' || item.type === 'settlement_recorded') return `${actorName} recorded a settlement.`;
    return item.message || item.description || item.detail || item.groupName || 'A new update was recorded.';
  }

  useEffect(() => {
    let active = true;
    let unsubscribe = () => {};
    if (authLoading) {
      setLoading(true);
      return () => { active = false; };
    }
    if (!userUid) {
      setActivities([]);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    setError('');
    try {
      const activitiesQuery = query(collection(db, 'activities'), where('userId', '==', userUid));
      unsubscribe = onSnapshot(activitiesQuery, (snapshot) => {
        if (!active) return;
        const nextActivities = snapshot.docs.map((activityDocument) => ({ id: activityDocument.id, ...activityDocument.data() }));
        nextActivities.sort((first, second) => (second.createdAt?.toMillis?.() || 0) - (first.createdAt?.toMillis?.() || 0));
        setActivities(nextActivities);
        setLoading(false);
      }, (snapshotError) => {
        console.error('[SplitIQ] Failed to load activity from Firestore:', snapshotError);
        if (!active) return;
        setActivities([]);
        setError(activityError(snapshotError));
        setLoading(false);
      });
    } catch (queryError) {
      console.error('[SplitIQ] Could not start the activity Firestore listener:', queryError);
      setError(activityError(queryError));
      setLoading(false);
    }
    return () => {
      active = false;
      unsubscribe();
    };
  }, [authLoading, userUid]);

  return <div className="page-view"><div className="page-header"><div><p className="page-kicker">TIMELINE</p><h1>Recent activity</h1><p className="page-subtitle">A clear record of changes across your SplitIQ account.</p></div><Link className="button button--secondary" to="/dashboard">← Dashboard</Link></div>{error && <div className="inline-error" role="alert">{error}</div>}{loading ? <div className="activity-list-skeleton"><div className="content-skeleton"></div><div className="content-skeleton"></div></div> : activities.length === 0 ? <div className="empty-panel empty-panel--large"><span className="empty-panel__icon">↗</span><h2>No activity yet</h2><p>Activity will appear here when your account starts recording group changes and expense updates.</p><Link className="button button--primary" to="/groups">Explore my groups</Link></div> : <section className="activity-panel" aria-label="Recent activity"><ul className="activity-list">{activities.map((item) => <li className="activity-item" key={item.id}><span className="activity-item__icon" aria-hidden="true">✦</span><div><strong>{item.title || item.description || item.type || 'Account activity'}</strong><p>{activityMessage(item)}</p></div><time>{activityDate(item)}</time></li>)}</ul></section>}</div>;
}

export default Activity;
