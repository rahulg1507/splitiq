import { useEffect, useState } from 'react';
import { signOut, updateProfile } from 'firebase/auth';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { auth } from '../firebase/config';
import '../dashboard.css';

function providerName(providerId) {
  if (providerId === 'google.com') return 'Google';
  if (providerId === 'password') return 'Email and password';
  return providerId || 'Firebase account';
}

function Settings() {
  const { user } = useOutletContext();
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
  return <div className="page-view"><div className="page-header"><div><p className="page-kicker">ACCOUNT</p><h1>Settings</h1><p className="page-subtitle">Manage how your SplitIQ account appears.</p></div><Link className="button button--secondary" to="/dashboard">← Dashboard</Link></div>{error && <div className="inline-error" role="alert">{error}</div>}{success && <div className="toast-message" role="status">✓ {success}</div>}<div className="settings-grid"><section className="settings-panel"><div className="section-title-row"><div><p className="page-kicker">PROFILE</p><h2>Personal details</h2></div><span className="settings-avatar">{(displayName || user?.email || 'A').slice(0, 1).toUpperCase()}</span></div><form className="settings-form" onSubmit={handleSave}><div className="field"><label htmlFor="settings-display-name">Display name</label><input id="settings-display-name" type="text" autoComplete="name" value={displayName} onChange={(event) => { setDisplayName(event.target.value); setSuccess(''); }} /></div><div className="field"><label htmlFor="settings-email">Email address</label><input id="settings-email" type="email" value={user?.email || ''} readOnly /></div><button className="button button--primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}<span aria-hidden="true">→</span></button></form></section><section className="settings-panel"><p className="page-kicker">SECURITY</p><h2>Account access</h2><dl className="account-details"><div><dt>Sign-in provider</dt><dd>{providers}</dd></div><div><dt>Password</dt><dd>Managed securely by Firebase</dd></div></dl><button className="button button--secondary" type="button" onClick={handleSignOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}</button></section></div></div>;
}

export default Settings;
