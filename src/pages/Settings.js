import { useEffect, useState } from 'react';
import { signOut, updateProfile } from 'firebase/auth';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { auth } from '../firebase/config';
import { useTheme } from '../ThemeContext';
import '../dashboard.css';
import '../settings.css';

function providerName(providerId) {
  if (providerId === 'google.com') return 'Google';
  if (providerId === 'password') return 'Email and password';
  return providerId || 'Firebase account';
}

function Settings() {
  const { user } = useOutletContext();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => setDisplayName(user?.displayName || ''), [user]);

  const handleSave = async (event) => {
    event.preventDefault();
    const trimmedName = displayName.trim();
    setError('');
    setSuccess('');
    if (!trimmedName) {
      setError('Enter a display name before saving.');
      return;
    }
    if (!auth.currentUser) {
      setError('Your session has expired. Please sign in again.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile(auth.currentUser, { displayName: trimmedName });
      setDisplayName(trimmedName);
      setSuccess('Your display name was updated successfully.');
    } catch (saveError) {
      console.error('[SplitIQ] Failed to update display name:', saveError);
      setError(saveError?.message ? `We could not update your display name: ${saveError.message}` : 'We could not update your display name. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    setError('');
    try {
      await signOut(auth);
      navigate('/login', { replace: true });
    } catch (signOutError) {
      console.error('[SplitIQ] Failed to sign out:', signOutError);
      setError('We could not sign you out. Please try again.');
      setSigningOut(false);
    }
  };

  const providers = user?.providerData?.map((provider) => providerName(provider.providerId)).join(', ') || 'Firebase account';
  return <div className="page-view settings-page"><div className="settings-intro page-header"><div><p className="page-kicker">ACCOUNT CENTER</p><h1>Settings</h1><p className="page-subtitle">Manage your profile, security, and SplitIQ experience.</p></div><Link className="button button--secondary" to="/dashboard">← Dashboard</Link></div>{error && <div className="inline-error" role="alert">{error}</div>}{success && <div className="toast-message" role="status">✓ {success}</div>}<div className="settings-grid"><section className="settings-panel settings-panel--profile"><div className="settings-panel__heading"><div><p className="page-kicker">PROFILE</p><h2>Personal details</h2><p>Keep your account identity up to date.</p></div><span className="settings-avatar" aria-hidden="true">{(displayName || user?.email || 'A').slice(0, 1).toUpperCase()}</span></div><form className="settings-form" onSubmit={handleSave}><div className="field"><label htmlFor="settings-display-name">Display name</label><input id="settings-display-name" type="text" autoComplete="name" value={displayName} onChange={(event) => { setDisplayName(event.target.value); setSuccess(''); }} /></div><div className="field"><label htmlFor="settings-email">Email address</label><input id="settings-email" type="email" value={user?.email || ''} readOnly /></div><button className="button button--primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}<span aria-hidden="true">→</span></button></form></section><section className="settings-panel"><p className="page-kicker">ACCOUNT SECURITY</p><h2>Account access</h2><p className="settings-panel__description">Your sign-in method is managed securely by Firebase.</p><dl className="account-details"><div><dt>Sign-in provider</dt><dd><span className="provider-badge">●</span>{providers}</dd></div><div><dt>Email</dt><dd>{user?.email || 'Not provided'}</dd></div></dl><button className="button button--secondary" type="button" onClick={handleSignOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}<span aria-hidden="true">↪</span></button></section><section className="settings-panel settings-panel--appearance"><div><p className="page-kicker">PREFERENCES</p><h2>Appearance</h2><p className="settings-panel__description">Choose a comfortable interface theme. Your preference stays with you after refreshing.</p></div><button className="theme-switch" type="button" role="switch" aria-checked={theme === 'dark'} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`} onClick={toggleTheme}><span className="theme-switch__track"><span className="theme-switch__thumb" /></span><span className="theme-switch__label">{theme === 'dark' ? 'Dark mode' : 'Light mode'}</span></button></section><section className="settings-panel settings-panel--danger"><div><p className="page-kicker">DANGER ZONE</p><h2>Account changes</h2><p className="settings-panel__description">Destructive account actions are not available yet. Your data remains safe and unchanged.</p></div><span className="danger-note">No destructive actions</span></section></div></div>;
}

export default Settings;
