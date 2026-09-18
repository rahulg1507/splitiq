import { useEffect, useState } from 'react';
import useNotificationPreferences from '../hooks/useNotificationPreferences';
import { NOTIFICATION_CATEGORIES } from '../services/notificationService';

function NotificationPreferencesSection({ userId }) {
  const { preferences, loading, saving, error, updatePreferences } = useNotificationPreferences(userId);
  const [draft, setDraft] = useState(preferences);
  const [saved, setSaved] = useState(false);

  useEffect(() => setDraft(preferences), [preferences]);

  const handleToggle = async (key) => {
    const next = { ...draft, [key]: !draft[key] };
    setDraft(next);
    setSaved(false);
    try { await updatePreferences(next); setSaved(true); } catch { setDraft(draft); }
  };

  return <section className="settings-panel" id="notifications"><div className="settings-panel__section-heading"><div><p className="page-kicker">NOTIFICATIONS</p><h2>In-app notifications</h2><p className="settings-panel__description">Choose which meaningful group updates appear in your personal notification center. These settings do not send email or push notifications.</p></div></div>{error && <div className="inline-error" role="alert">{error}</div>}{saved && <div className="toast-message" role="status">✓ Notification preferences saved.</div>}<div className="notification-preference-list">{NOTIFICATION_CATEGORIES.map(([key, label, description]) => <label className="notification-preference" key={key}><span><strong>{label}</strong><small>{description}</small></span><input type="checkbox" role="switch" checked={Boolean(draft[key])} disabled={loading || saving} onChange={() => handleToggle(key)} aria-label={`Enable ${label}`} /></label>)}</div>{saving && <p className="settings-inline-note">Saving your preferences…</p>}</section>;
}

export default NotificationPreferencesSection;
