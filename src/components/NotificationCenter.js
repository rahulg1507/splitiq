import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import useNotifications from '../hooks/useNotifications';
import { formatNotificationTime } from '../utils/notification';
import '../notifications.css';

function notificationIcon(type) {
  if (type === 'expense_created' || type === 'expense_updated') return '↗';
  if (type === 'settlement_recorded') return '✓';
  if (type === 'member_joined') return '＋';
  if (type === 'recurring_due') return '↻';
  if (type === 'balance_attention') return '◎';
  return '•';
}

function NotificationItem({ notification, onOpen }) {
  return <button className={`notification-item${notification.read ? '' : ' is-unread'}`} type="button" onClick={() => onOpen(notification)}><span className="notification-item__icon" aria-hidden="true">{notificationIcon(notification.type)}</span><span className="notification-item__content"><strong>{notification.title}</strong><small>{notification.message}</small><time>{formatNotificationTime(notification.createdAt)}</time></span>{!notification.read && <span className="notification-item__unread" aria-label="Unread notification" />}</button>;
}

function NotificationCenter({ user }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const { notifications, unreadCount, loading, error, markRead, markAllRead } = useNotifications(user?.uid || '');
  const openNotification = async (notification) => {
    await markRead(notification.id);
    setOpen(false);
    if (notification.groupId) navigate(`/groups/${notification.groupId}`);
  };

  return <div className="notification-center"><button className={`notification-bell${open ? ' is-open' : ''}`} type="button" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={open} onClick={() => setOpen((current) => !current)}><span aria-hidden="true">🔔</span>{unreadCount > 0 && <b>{unreadCount > 99 ? '99+' : unreadCount}</b>}</button>{open && <section className="notification-popover" role="dialog" aria-label="Notifications"><div className="notification-popover__heading"><div><p className="page-kicker">INBOX</p><h2>Notifications</h2></div><button type="button" className="notification-mark-all" onClick={markAllRead} disabled={!unreadCount}>Mark all as read</button></div>{error && <div className="inline-error" role="alert">{error}</div>}{loading ? <div className="notification-loading"><div className="content-skeleton"></div><div className="content-skeleton"></div></div> : notifications.length === 0 ? <div className="notification-empty"><span aria-hidden="true">✓</span><strong>No notifications yet</strong><p>You’re all caught up.</p></div> : <div className="notification-list">{notifications.slice(0, 6).map((notification) => <NotificationItem key={notification.id} notification={notification} onOpen={openNotification} />)}</div>}<button className="notification-view-all" type="button" onClick={() => { setOpen(false); navigate('/notifications'); }}>View all notifications <span aria-hidden="true">→</span></button></section>}</div>;
}

export default NotificationCenter;
