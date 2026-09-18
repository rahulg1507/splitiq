import { useEffect, useMemo, useState } from 'react';
import { sendPasswordResetEmail, signOut, updateProfile } from 'firebase/auth';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { auth } from '../firebase/config';
import { useProfile } from '../ProfileContext';
import { updateUserProfile } from '../services/profileService';
import { useTheme } from '../ThemeContext';
import UserAvatar from '../components/UserAvatar';
import '../dashboard.css';
import '../settings.css';

function providerName(providerId) {
  if (providerId === 'google.com') return 'Google';
  if (providerId === 'password') return 'Email and password';
  return providerId || 'Firebase account';
}

function formatCreatedDate(user) {
  if (!user?.metadata?.creationTime) return 'Not available';
  return new Date(user.metadata.creationTime).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function Settings() {
  const { user } = useOutletContext();
  const { profile, loading: profileLoading, error: profileError } = useProfile();
  const { themePreference, setThemePreference } = useTheme();
  const navigate = useNavigate();
  const [displayName, setDisplayName] = useState('');
  const [saving, setSaving] = useState(false);
  const [resettingPassword, setResettingPassword] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    setDisplayName(profile?.displayName || user?.displayName || '');
  }, [profile?.displayName, user?.displayName]);

  const providers = useMemo(() => user?.providerData?.map((provider) => providerName(provider.providerId)).filter(Boolean) || [], [user]);
  const hasPasswordProvider = user?.providerData?.some((provider) => provider.providerId === 'password');
  const avatarProfile = { ...profile, displayName: displayName || profile?.displayName || user?.displayName || 'SplitIQ member', photoURL: profile?.photoURL || user?.photoURL || null };

  const handleSave = async (event) => {
    event.preventDefault();
    const trimmedName = displayName.trim();
    setError('');
    setSuccess('');
    if (trimmedName.length < 2) {
      setError('Display name must be at least 2 characters.');
      return;
    }
    if (trimmedName.length > 50) {
      setError('Display name must be 50 characters or fewer.');
      return;
    }
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setError('Your session has expired. Please sign in again.');
      return;
    }
    setSaving(true);
    try {
      await updateProfile(currentUser, { displayName: trimmedName });
      await updateUserProfile(currentUser, trimmedName);
      setDisplayName(trimmedName);
      setSuccess('Your display name was updated successfully. Group member names will refresh automatically.');
    } catch (saveError) {
      console.error('[SplitIQ] Failed to update display name:', saveError);
      setError(`We could not update your display name${saveError?.code ? ` (${saveError.code})` : ''}. Please try again.`);
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setDisplayName(profile?.displayName || user?.displayName || '');
    setError('');
    setSuccess('');
  };

  const handlePasswordReset = async () => {
    if (!user?.email || resettingPassword) return;
    setError('');
    setSuccess('');
    setResettingPassword(true);
    try {
      await sendPasswordResetEmail(auth, user.email);
      setSuccess('Password reset instructions were sent to your account email.');
    } catch (resetError) {
      console.error('[SplitIQ] Failed to send password reset email:', resetError);
      setError(`We could not start the password reset${resetError?.code ? ` (${resetError.code})` : ''}. Please try again.`);
    } finally {
      setResettingPassword(false);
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

  return <div className="page-view settings-page"><div className="settings-intro page-header"><div><p className="page-kicker">ACCOUNT CENTER</p><h1>Settings</h1><p className="page-subtitle">Your identity, account security, and interface preferences.</p></div><Link className="button button--secondary" to="/dashboard">← Dashboard</Link></div>{(error || profileError) && <div className="inline-error" role="alert">{error || profileError}</div>}{success && <div className="toast-message" role="status">✓ {success}</div>}<div className="settings-layout"><aside className="settings-nav" aria-label="Settings sections"><p className="settings-nav__label">SETTINGS</p><a href="#profile">Profile</a><a href="#appearance">Appearance</a><a href="#account">Account</a><a href="#privacy">Privacy</a><a href="#danger-zone">Danger zone</a></aside><main className="settings-content"><section className="settings-panel settings-panel--profile" id="profile"><div className="settings-panel__heading"><div><p className="page-kicker">PROFILE</p><h2>Personal details</h2><p>Choose the name other group members see.</p></div><UserAvatar profile={avatarProfile} className="settings-avatar" /></div><form className="settings-form" onSubmit={handleSave} noValidate><div className="field"><label htmlFor="settings-display-name">Display name</label><input id="settings-display-name" type="text" autoComplete="name" value={displayName} onChange={(event) => { setDisplayName(event.target.value); setSuccess(''); }} disabled={profileLoading && !displayName} maxLength="50" aria-describedby="display-name-help" /><small id="display-name-help" className="field-help">2–50 characters. This is the primary identity shown in groups.</small></div><div className="field"><label htmlFor="settings-email">Email address</label><input id="settings-email" type="email" value={user?.email || ''} readOnly /><small className="field-help">Used for account access and security; not shown as your primary group identity.</small></div><div className="settings-form__actions"><button className="button button--primary" type="submit" disabled={saving || (profileLoading && !displayName)}>{saving ? 'Saving…' : 'Save changes'}<span aria-hidden="true">→</span></button><button className="button button--ghost" type="button" onClick={handleCancel} disabled={saving}>Cancel</button></div></form></section><section className="settings-panel" id="appearance"><div className="settings-panel__section-heading"><div><p className="page-kicker">APPEARANCE</p><h2>Interface theme</h2><p className="settings-panel__description">Choose how SplitIQ looks. System follows your device preference and updates automatically.</p></div></div><div className="theme-options" role="radiogroup" aria-label="Theme preference">{[['light', 'Light', 'A bright, clear workspace'], ['dark', 'Dark', 'A focused navy workspace'], ['system', 'System', 'Follow your device preference']].map(([value, label, description]) => <label className={`theme-option ${themePreference === value ? 'is-selected' : ''}`} key={value}><input type="radio" name="theme-preference" value={value} checked={themePreference === value} onChange={() => setThemePreference(value)} /><span className="theme-option__indicator" aria-hidden="true"></span><span><strong>{label}</strong><small>{description}</small></span></label>)}</div></section><section className="settings-panel" id="account"><p className="page-kicker">ACCOUNT SECURITY</p><h2>Account access</h2><p className="settings-panel__description">Firebase securely manages your authentication credentials. SplitIQ never displays or stores passwords.</p><dl className="account-details"><div><dt>Sign-in provider</dt><dd><span className="provider-badge">●</span>{providers.length ? providers.join(', ') : 'Firebase account'}</dd></div><div><dt>Email</dt><dd>{user?.email || 'Not provided'}</dd></div><div><dt>Account created</dt><dd>{formatCreatedDate(user)}</dd></div></dl><div className="settings-account-actions">{hasPasswordProvider && <button className="button button--secondary" type="button" onClick={handlePasswordReset} disabled={resettingPassword}>{resettingPassword ? 'Sending…' : 'Change password'}<span aria-hidden="true">↗</span></button>}<button className="button button--secondary" type="button" onClick={handleSignOut} disabled={signingOut}>{signingOut ? 'Signing out…' : 'Sign out'}<span aria-hidden="true">↪</span></button></div>{!hasPasswordProvider && <p className="settings-inline-note">Google manages the password for this account, so a password-change control is not shown.</p>}</section><section className="settings-panel" id="privacy"><p className="page-kicker">PRIVACY</p><h2>Your identity in groups</h2><p className="settings-panel__description">Your display name and optional profile photo are shown to members of groups you join. Your email remains an account identifier and is not used as the primary participant label.</p><div className="privacy-callout"><span aria-hidden="true">◎</span><p>SplitIQ uses your UID for membership and authorization. Changing your display name never changes access to any group.</p></div></section><section className="settings-panel settings-panel--danger" id="danger-zone"><div><p className="page-kicker">DANGER ZONE</p><h2>Account changes</h2><p className="settings-panel__description">Account deletion is not available yet because group ownership, expenses, and invitations need a safe transfer and cleanup workflow.</p></div><span className="danger-note">No destructive actions</span></section></main></div></div>;
}

export default Settings;
