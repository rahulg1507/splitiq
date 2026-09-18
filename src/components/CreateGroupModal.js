import { useEffect, useState } from 'react';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase/config';

const emojiOptions = ['✈️', '🏠', '🍽️', '🎉', '🏖️', '💼', '🎒', '⚽'];

function CreateGroupModal({ user, onClose, onCreated }) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(emojiOptions[0]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !loading) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [loading, onClose]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Give your group a name to continue.');
      return;
    }

    const currentUser = auth.currentUser;
    if (!currentUser?.uid || currentUser.uid !== user?.uid) {
      setError('Your sign-in session is still loading. Wait a moment and try again.');
      return;
    }

    if (process.env.NODE_ENV !== 'production') {
      console.debug('[SplitIQ] Group creation authorization diagnostics', {
        uid: currentUser.uid,
        email: currentUser.email || null,
        members: [currentUser.uid],
      });
    }

    setLoading(true);
    setError('');
    try {
      await addDoc(collection(db, 'groups'), {
        name: trimmedName,
        emoji,
        members: [currentUser.uid],
        memberEmails: [currentUser.email || ''],
        createdBy: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      onCreated(trimmedName);
      onClose();
    } catch (creationError) {
      console.error('[SplitIQ] Failed to create group in Firestore:', creationError);
      if (creationError?.code === 'permission-denied') setError('Firestore denied this group creation (permission-denied). Confirm the deployed rules use your authenticated UID and that the creator UID is in members.');
      else if (creationError?.code === 'unavailable') setError('Firestore is temporarily unavailable. Check your connection and try again.');
      else if (creationError?.code === 'failed-precondition') setError('Firestore is not ready for this write. Check the browser console for details.');
      else setError(`We could not create that group${creationError?.code ? ` (${creationError.code})` : ''}${creationError?.message ? `: ${creationError.message}` : '. Check your connection and try again.'}`);
    } finally {
      setLoading(false);
    }
  };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !loading) onClose(); }}><section className="create-modal" role="dialog" aria-modal="true" aria-labelledby="create-group-title"><div className="modal-heading"><div><p className="eyebrow eyebrow--dark">NEW WORKSPACE</p><h2 id="create-group-title">Create a group</h2><p>Start a shared space for your next plan.</p></div><button className="modal-close" type="button" aria-label="Close create group dialog" onClick={onClose} disabled={loading}>×</button></div><form onSubmit={handleSubmit}><div className="field"><label htmlFor="group-name">Group name</label><input id="group-name" type="text" autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Weekend in Bali" /></div><fieldset className="emoji-field"><legend>Choose an icon</legend><div className="emoji-grid">{emojiOptions.map((option) => <button key={option} className={emoji === option ? 'is-selected' : ''} type="button" aria-label={`Use ${option} icon`} aria-pressed={emoji === option} onClick={() => setEmoji(option)}>{option}</button>)}</div></fieldset>{error && <div className="auth-message auth-message--error" role="alert">{error}</div>}<div className="modal-actions"><button className="button button--ghost" type="button" onClick={onClose} disabled={loading}>Cancel</button><button className="button button--primary" type="submit" disabled={loading}>{loading ? 'Creating…' : 'Create group'}<span aria-hidden="true">→</span></button></div></form></section></div>;
}

export default CreateGroupModal;
