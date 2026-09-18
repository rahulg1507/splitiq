import { useState } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import useNotifications from '../hooks/useNotifications';
import { formatNotificationTime } from '../utils/notification';
import '../notifications.css';

function iconFor(type) {
  if (type === 'settlement_recorded') return '✓';
  if (type === 'member_joined') return '＋';
  if (type === 'recurring_due') return '↻';
  if (type === 'balance_attention') return '◎';
  return '↗';
}

function Notifications() {
  const { user } = useOutletContext();
  const navigate = useNavigate();
  const [filter, setFilter] = useState('all');
  const { notifications, unreadCount, loading, error, hasMore, loadMore, markRead, markAllRead } = useNotifications(user?.uid || '');
  const visibleNotifications = filter === 'unread' ? notifications.filter((notification) => !notification.read) : notifications;
  const openNotification = async (notification) => { await markRead(notification.id); if (notification.groupId) navigate(`/groups/${notification.groupId}`); };
  return <div className="page-view notifications-page"><div className="page-header"><div><p className="page-kicker">INBOX</p><h1>Notifications</h1><p className="page-subtitle">Personal updates from the groups you belong to.</p></div><Link className="button button--secondary" to="/dashboard">← Dashboard</Link></div><div className="notifications-toolbar"><div className="notification-tabs" role="tablist" aria-label="Notification filter"><button type="button" role="tab" aria-selected={filter === 'all'} className={filter === 'all' ? 'is-selected' : ''} onClick={() => setFilter('all')}>All <span>{notifications.length}</span></button><button type="button" role="tab" aria-selected={filter === 'unread'} className={filter === 'unread' ? 'is-selected' : ''} onClick={() => setFilter('unread')}>Unread <span>{unreadCount}</span></button></div><button className="button button--ghost" type="button" onClick={markAllRead} disabled={!unreadCount}>Mark all as read</button></div>{error && <div className="inline-error" role="alert">{error}</div>}{loading ? <div className="notifications-panel"><div className="notification-loading"><div className="content-skeleton"></div><div className="content-skeleton"></div><div className="content-skeleton"></div></div></div> : visibleNotifications.length === 0 ? <div className="empty-panel empty-panel--large"><span className="empty-panel__icon">✓</span><h2>{filter === 'unread' ? 'You’re all caught up.' : 'No notifications yet'}</h2><p>{filter === 'unread' ? 'There are no unread updates waiting for you.' : 'Meaningful updates from your groups will appear here.'}</p></div> : <section className="notifications-panel" aria-label="Notification history"><div className="notification-list notification-list--page">{visibleNotifications.map((notification) => <button className={`notification-item${notification.read ? '' : ' is-unread'}`} type="button" key={notification.id} onClick={() => openNotification(notification)}><span className="notification-item__icon" aria-hidden="true">{iconFor(notification.type)}</span><span className="notification-item__content"><strong>{notification.title}</strong><small>{notification.message}</small><time>{formatNotificationTime(notification.createdAt)}</time></span>{!notification.read && <span className="notification-item__unread" aria-label="Unread notification" />}</button>)}</div>{hasMore && <button className="button button--secondary notifications-load-more" type="button" onClick={loadMore}>Load more</button>}</section>}</div>;
}

export default Notifications;
