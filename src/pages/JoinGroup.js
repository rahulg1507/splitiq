import { useEffect, useState } from 'react';
import { arrayUnion, collection, doc, getDoc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { db } from '../firebase/config';
import { buildMemberJoinedNotification, createNotificationsForUsers } from '../services/notificationService';
import '../invite.css';

function inviteError(error) {
  if (error?.code === 'permission-denied') return 'You do not have permission to join this group. The invitation may have expired or been revoked.';
  if (error?.code === 'unavailable') return 'The invitation service is temporarily unavailable. Check your connection and try again.';
  return error?.message || 'This invitation link is not valid. Ask a group member for a new link.';
}

function isExpired(data) {
  return !data?.expiresAt?.toMillis || data.expiresAt.toMillis() <= Date.now();
}

function JoinGroup() {
  const { user, profile } = useOutletContext();
  const { inviteCode } = useParams();
  const navigate = useNavigate();
  const [invite, setInvite] = useState(null);
  const [loading, setLoading] = useState(true);
  const [accepting, setAccepting] = useState(false);
  const [alreadyMember, setAlreadyMember] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    async function loadInvite() {
      setLoading(true);
      setError('');
      setInvite(null);
      setAlreadyMember(false);
      try {
        if (!inviteCode || !/^[a-f0-9]{32}$/i.test(inviteCode)) throw new Error('This invitation code is not valid.');
        const inviteRef = doc(db, 'groupInvites', inviteCode);
        const snapshot = await getDoc(inviteRef);
        if (!snapshot.exists()) throw new Error('This invitation link could not be found. Ask a group member for a new link.');
        const data = snapshot.data();
        if (!data.active) throw new Error('This invitation link is no longer active. Ask a group member for a new link.');
        if (isExpired(data)) throw new Error('This invitation link has expired. Ask a group member for a new link.');
        if (!data.groupId) throw new Error('This invitation is incomplete. Ask a group member for a new link.');
        if (!active) return;
        setInvite({ code: inviteCode, ...data });
        try {
          const groupSnapshot = await getDoc(doc(db, 'groups', data.groupId));
          if (active && groupSnapshot.exists() && groupSnapshot.data().members?.includes(user.uid)) setAlreadyMember(true);
        } catch (groupError) {
          // Expected for a non-member because private group reads are restricted by rules.
          if (groupError?.code !== 'permission-denied') console.error('[SplitIQ] Could not check existing group membership:', groupError);
        }
      } catch (loadError) {
        console.error('[SplitIQ] Failed to load invite:', loadError);
        if (active) setError(inviteError(loadError));
      } finally {
        if (active) setLoading(false);
      }
    }
    loadInvite();
    return () => { active = false; };
  }, [inviteCode, user.uid]);

  const handleAccept = async () => {
    if (!invite || accepting || alreadyMember) return;
    setAccepting(true);
    setError('');
    try {
      const inviteRef = doc(db, 'groupInvites', invite.code);
      const groupRef = doc(db, 'groups', invite.groupId);
      const activityRef = doc(collection(db, 'activities'));
      const memberLabel = profile?.displayName || user.displayName || 'A new member';
      await runTransaction(db, async (transaction) => {
        const inviteSnapshot = await transaction.get(inviteRef);
        if (!inviteSnapshot.exists()) throw new Error('This invitation link could not be found.');
        const inviteData = inviteSnapshot.data();
        if (!inviteData.active) throw new Error('This invitation link is no longer active.');
        if (isExpired(inviteData)) throw new Error('This invitation link has expired.');
        transaction.update(groupRef, {
          members: arrayUnion(user.uid),
          memberEmails: arrayUnion(user.email || ''),
          joinInviteCode: invite.code,
        });
        const description = `${memberLabel} joined ${inviteData.groupName || 'the group'}.`;
        transaction.set(activityRef, {
          groupId: inviteData.groupId,
          userId: user.uid,
          type: 'member_joined',
          description,
          message: description,
          inviteCode: invite.code,
          createdAt: serverTimestamp(),
        });
      });
      try {
        const updatedGroupSnapshot = await getDoc(groupRef);
        const recipientUids = (updatedGroupSnapshot.data()?.members || []).filter((uid) => uid !== user.uid);
        await createNotificationsForUsers({
          ...buildMemberJoinedNotification({ actorName: memberLabel, groupName: invite.groupName || 'the group' }),
          recipientUids,
          actorId: user.uid,
          groupId: invite.groupId,
          relatedId: activityRef.id,
        });
      } catch (notificationError) {
        console.error('[SplitIQ] Member joined, but notifications could not be created:', notificationError);
      }
      setSuccess(`You joined ${invite.groupName || 'the group'}. Redirecting…`);
      setTimeout(() => navigate(`/groups/${invite.groupId}`, { replace: true }), 900);
    } catch (acceptError) {
      console.error('[SplitIQ] Failed to accept invite:', acceptError);
      setError(inviteError(acceptError));
    } finally {
      setAccepting(false);
    }
  };

  if (loading) return <div className="join-page"><section className="join-card join-card--loading" aria-live="polite"><div className="content-skeleton"></div><div className="content-skeleton content-skeleton--short"></div></section></div>;
  return <div className="join-page"><section className="join-card" aria-labelledby="join-group-title"><button className="back-link" type="button" onClick={() => navigate('/groups')}>← Back to groups</button>{error && <div className="join-error" role="alert"><span aria-hidden="true">!</span><div><strong>Invitation unavailable</strong><p>{error}</p></div></div>}{invite && !error && <><p className="eyebrow eyebrow--dark">YOU’RE INVITED</p><h1 id="join-group-title">Join a shared group</h1><p className="join-subtitle">Someone invited you to keep shared spending clear and easy.</p><div className="join-group-preview"><span aria-hidden="true">{invite.groupEmoji || '◉'}</span><div><strong>{invite.groupName || 'Shared group'}</strong><small>{invite.memberCount ?? 'Several'} current member{invite.memberCount === 1 ? '' : 's'}</small></div></div>{alreadyMember ? <div className="join-notice" role="status"><strong>You’re already a member</strong><p>This group is already available in your workspace.</p><button className="button button--primary" type="button" onClick={() => navigate(`/groups/${invite.groupId}`)}>Open group <span aria-hidden="true">→</span></button></div> : success ? <div className="join-success" role="status"><span aria-hidden="true">✓</span><p>{success}</p></div> : <><button className="button button--primary join-accept-button" type="button" onClick={handleAccept} disabled={accepting}>{accepting ? 'Joining…' : 'Accept invitation'}<span aria-hidden="true">→</span></button><p className="join-helper">You’ll join using your authenticated SplitIQ account.</p></>}</>}</section></div>;
}

export default JoinGroup;
