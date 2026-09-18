import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { DEFAULT_NOTIFICATION_PREFERENCES, saveNotificationPreferences } from '../services/notificationService';

function useNotificationPreferences(userId) {
  const [preferences, setPreferences] = useState({ ...DEFAULT_NOTIFICATION_PREFERENCES });
  const [loading, setLoading] = useState(Boolean(userId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!userId) {
      setPreferences({ ...DEFAULT_NOTIFICATION_PREFERENCES });
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    const unsubscribe = onSnapshot(doc(db, 'users', userId, 'preferences', 'notifications'), (snapshot) => {
      setPreferences({ ...DEFAULT_NOTIFICATION_PREFERENCES, ...(snapshot.exists() ? snapshot.data() : {}) });
      setLoading(false);
    }, (snapshotError) => {
      console.error('[SplitIQ] Failed to load notification preferences:', snapshotError);
      setError('We could not load notification preferences. Default notifications remain enabled.');
      setLoading(false);
    });
    return unsubscribe;
  }, [userId]);

  const updatePreferences = async (nextPreferences) => {
    setSaving(true);
    setError('');
    try { await saveNotificationPreferences(userId, nextPreferences); } catch (saveError) { console.error('[SplitIQ] Failed to save notification preferences:', saveError); setError('We could not save that preference. Please try again.'); throw saveError; } finally { setSaving(false); }
  };

  return { preferences, loading, saving, error, updatePreferences };
}

export default useNotificationPreferences;
