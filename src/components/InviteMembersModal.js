import { useEffect, useMemo, useState } from 'react';
import { doc, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import '../invite.css';

const INVITE_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000;

function createInviteCode() {
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  const copied = document.execCommand('copy');
  document.body.removeChild(input);
  if (!copied) throw new Error('Copy was not available in this browser.');
}

function InviteMembersModal({ group, user, authLoading, onClose }) {
  const [inviteCode, setInviteCode] = useState(createInviteCode);
  const [status, setStatus] = useState('waiting');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const inviteLink = useMemo(() => `${window.location.origin}/join/${inviteCode}`, [inviteCode]);

  useEffect(() => {
    let active = true;
    async function createInvite() {
      const currentUser = auth.currentUser;
      const groupId = group?.id;
      const members = group?.members || [];
      if (authLoading || !groupId || !currentUser?.uid) {
        if (!authLoading && active) {
          setStatus('error');
          setError('Your authenticated session or selected group could not be confirmed. Close this dialog and try again.');
        }
        return;
      }
      if (currentUser.uid !== user?.uid) {
        setStatus('error');
        setError('Your authenticated session changed. Close this dialog and sign in again.');
        return;
      }
      if (process.env.NODE_ENV !== 'production') {
        console.debug('[SplitIQ] Invite authorization diagnostics', {
          uid: currentUser.uid,
          email: currentUser.email || null,
          groupId,
          members,
        });
      }
      setStatus('creating');
      try {
        const inviteRef = doc(db, 'groupInvites', inviteCode);
        const expiresAt = Timestamp.fromMillis(Date.now() + INVITE_LIFETIME_MS);
        await runTransaction(db, async (transaction) => {
          const existingInvite = await transaction.get(inviteRef);
          if (existingInvite.exists()) throw new Error('This invite code already exists. Please generate another link.');
          transaction.set(inviteRef, {
            groupId,
            groupName: group.name,
            groupEmoji: group.emoji || '◉',
            memberCount: members.length,
            createdBy: currentUser.uid,
            createdAt: serverTimestamp(),
            expiresAt,
            active: true,
          });
        });
        if (active) setStatus('ready');
      } catch (creationError) {
        console.error('[SplitIQ] Failed to create invite:', creationError);
        if (!active) return;
        setStatus('error');
        if (creationError?.code === 'permission-denied') setError('Firestore denied this invite (permission-denied). The selected group must contain your authenticated UID, and the deployed rules must allow members to create invites.');
        else if (creationError?.code === 'unavailable') setError('Firestore is temporarily unavailable. Check your connection and try again.');
        else setError(`${creationError?.code ? `${creationError.code}: ` : ''}${creationError?.message || 'We could not create an invite link. Please try again.'}`);
      }
    }
    createInvite();
    return () => { active = false; };
  }, [authLoading, group?.emoji, group?.id, group?.members, group?.name, inviteCode, user?.uid]);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && status !== 'creating') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, status]);

  const handleCopy = async () => {
    setCopied(false);
    setError('');
    try {
      await copyText(inviteLink);
      setCopied(true);
    } catch (copyError) {
      console.error('[SplitIQ] Failed to copy invite link:', copyError);
      setError('We could not copy the link automatically. Select the link and copy it manually.');
    }
  };

  const handleRetry = () => {
    setError('');
    setCopied(false);
    setStatus('creating');
    setInviteCode(createInviteCode());
  };

  const isBusy = status === 'waiting' || status === 'creating';
  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !isBusy) onClose(); }}><section className="create-modal invite-modal" role="dialog" aria-modal="true" aria-labelledby="invite-members-title"><div className="modal-heading"><div><p className="eyebrow eyebrow--dark">SHARE YOUR GROUP</p><h2 id="invite-members-title">Invite members</h2><p>Bring someone into {group.name} with a private link.</p></div><button className="modal-close" type="button" aria-label="Close invite members dialog" onClick={onClose} disabled={isBusy}>×</button></div>{isBusy && <div className="invite-status" role="status" aria-live="polite"><span className="invite-spinner" aria-hidden="true"></span><p>{status === 'waiting' ? 'Confirming your secure session…' : 'Creating a secure invitation link…'}</p></div>}{status === 'ready' && <><div className="invite-preview"><span className="invite-preview__emoji" aria-hidden="true">{group.emoji || '◉'}</span><div><strong>{group.name}</strong><span>Invite link · expires in 7 days</span></div></div><label className="invite-link-label" htmlFor="invite-link">Share this link</label><div className="invite-link-row"><input id="invite-link" type="text" value={inviteLink} readOnly onFocus={(event) => event.target.select()} /><button className="button button--primary button--small" type="button" onClick={handleCopy}>{copied ? 'Copied ✓' : 'Copy link'}</button></div>{copied && <p className="invite-copy-success" role="status">Invite link copied to your clipboard.</p>}<p className="invite-helper">Anyone with this link can request to join while it is active. Only the group’s safe preview is shown before joining.</p></>}{status === 'error' && <div className="invite-error-state"><span className="empty-panel__icon empty-panel__icon--lock" aria-hidden="true">!</span><h3>Invite link unavailable</h3><p>{error}</p></div>}{error && status === 'ready' && <div className="auth-message auth-message--error" role="alert">{error}</div>}<div className="modal-actions"><button className="button button--ghost" type="button" onClick={onClose} disabled={isBusy}>{status === 'error' ? 'Close' : 'Done'}</button>{status === 'error' && <button className="button button--primary" type="button" onClick={handleRetry}>Try again</button>}</div></section></div>;
}

export default InviteMembersModal;
