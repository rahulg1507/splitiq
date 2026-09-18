import { useEffect, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { getProfileRefs } from '../services/profileService';
import { profileFallback } from '../utils/identity';

function useMemberProfiles(memberIds = []) {
  const [profiles, setProfiles] = useState({});
  const [loading, setLoading] = useState(memberIds.length > 0);
  const [error, setError] = useState('');
  const memberKey = memberIds.join('|');

  useEffect(() => {
    let active = true;
    const uniqueIds = [...new Set(memberKey.split('|').filter(Boolean))];
    const pending = new Set(uniqueIds);
    const unsubscribers = [];
    setProfiles({});
    setError('');
    setLoading(uniqueIds.length > 0);

    if (uniqueIds.length === 0) return () => { active = false; };

    const finish = (uid) => {
      pending.delete(uid);
      if (pending.size === 0 && active) setLoading(false);
    };

    uniqueIds.forEach((uid) => {
      const { publicRef } = getProfileRefs(uid);
      unsubscribers.push(onSnapshot(publicRef, (snapshot) => {
        if (!active) return;
        setProfiles((current) => ({ ...current, [uid]: snapshot.exists() ? { uid, ...snapshot.data() } : profileFallback(uid) }));
        finish(uid);
      }, (profileError) => {
        console.error('[SplitIQ] Failed to load a group member profile:', profileError);
        if (!active) return;
        setProfiles((current) => ({ ...current, [uid]: profileFallback(uid) }));
        setError('Some member profiles are unavailable.');
        finish(uid);
      }));
    });

    return () => {
      active = false;
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [memberKey]);

  return { profiles, loading, error };
}

export default useMemberProfiles;
