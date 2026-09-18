import { useEffect, useState } from 'react';
import { markAllNotificationsRead, markNotificationRead, subscribeToNotifications } from '../services/notificationService';

function notificationError(error) {
  if (error?.code === 'permission-denied') return 'Firestore denied access to your notifications.';
  if (error?.code === 'failed-precondition') return 'Firestore needs an index to load notifications. Check the browser console for the index link.';
  if (error?.code === 'unavailable') return 'Notifications are temporarily unavailable. Check your connection and try again.';
  return `We could not load notifications${error?.message ? `: ${error.message}` : '.'}`;
}

function useNotifications(userId) {
  const [notifications, setNotifications] = useState([]);
  const [pageSize, setPageSize] = useState(30);
  const [loading, setLoading] = useState(Boolean(userId));
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!userId) {
      setNotifications([]);
      setLoading(false);
      setError('');
      return () => { active = false; };
    }
    setLoading(true);
    setError('');
    const unsubscribe = subscribeToNotifications(userId, pageSize, (nextNotifications) => {
      if (!active) return;
      setNotifications(nextNotifications);
      setLoading(false);
    }, (snapshotError) => {
      console.error('[SplitIQ] Failed to load notifications:', snapshotError);
      if (!active) return;
      setNotifications([]);
      setError(notificationError(snapshotError));
      setLoading(false);
    });
    return () => { active = false; unsubscribe(); };
  }, [pageSize, userId]);

  const unreadCount = notifications.filter((notification) => !notification.read).length;
  const markRead = async (notificationId) => {
    setNotifications((current) => current.map((notification) => notification.id === notificationId ? { ...notification, read: true } : notification));
    try { await markNotificationRead(userId, notificationId); } catch (markError) { console.error('[SplitIQ] Failed to mark notification read:', markError); }
  };
  const markAllRead = async () => {
    setNotifications((current) => current.map((notification) => ({ ...notification, read: true })));
    try { await markAllNotificationsRead(userId, notifications); } catch (markError) { console.error('[SplitIQ] Failed to mark all notifications read:', markError); }
  };

  return { notifications, unreadCount, loading, error, hasMore: notifications.length >= pageSize, loadMore: () => setPageSize((current) => current + 30), markRead, markAllRead };
}

export default useNotifications;
