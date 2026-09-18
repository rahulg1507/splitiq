import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';

function getGroupsErrorMessage(error) {
  if (error?.code === 'permission-denied') return 'Firestore denied access to your groups. Deploy the authenticated-member Firestore rules and try again.';
  if (error?.code === 'failed-precondition') return 'Firestore needs an index for the groups query. Check the browser console for the index link.';
  if (error?.code === 'unavailable') return 'Firestore is temporarily unavailable. Check your connection and try again.';
  return `We could not load your groups${error?.message ? `: ${error.message}` : '. Check your connection and try again.'}`;
}

function useUserGroups(user, authLoading) {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const userUid = user?.uid || '';

  useEffect(() => {
    let isActive = true;
    let unsubscribe = () => {};

    if (authLoading) {
      setLoading(true);
      setError('');
      return () => { isActive = false; };
    }

    if (!userUid) {
      setGroups([]);
      setLoading(false);
      setError('');
      return undefined;
    }

    setLoading(true);
    setError('');
    if (process.env.NODE_ENV !== 'production') {
      console.debug('[SplitIQ] Groups query authorization diagnostics', { uid: userUid });
    }
    try {
      const groupsQuery = query(collection(db, 'groups'), where('members', 'array-contains', userUid));
      unsubscribe = onSnapshot(groupsQuery, (snapshot) => {
        if (!isActive) return;
        const nextGroups = snapshot.docs.map((groupDocument) => ({ id: groupDocument.id, ...groupDocument.data() }));
        if (process.env.NODE_ENV !== 'production') {
          console.debug('[SplitIQ] Groups snapshot diagnostics', {
            uid: userUid,
            groups: nextGroups.map((group) => ({ groupId: group.id, members: group.members || [] })),
          });
        }
        setGroups(nextGroups);
        setLoading(false);
      }, (snapshotError) => {
        console.error('[SplitIQ] Failed to load groups from Firestore:', snapshotError);
        if (!isActive) return;
        setGroups([]);
        setError(getGroupsErrorMessage(snapshotError));
        setLoading(false);
      });
    } catch (queryError) {
      console.error('[SplitIQ] Could not start the groups Firestore listener:', queryError);
      setGroups([]);
      setError(getGroupsErrorMessage(queryError));
      setLoading(false);
    }

    return () => {
      isActive = false;
      unsubscribe();
    };
  }, [authLoading, userUid]);

  return { groups, loading, error };
}

export default useUserGroups;
