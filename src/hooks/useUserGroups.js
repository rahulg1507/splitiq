import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';

function useUserGroups(user) {
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(Boolean(user));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) {
      setGroups([]);
      setLoading(false);
      return undefined;
    }

    setLoading(true);
    setError('');
    const groupsQuery = query(collection(db, 'groups'), where('members', 'array-contains', user.uid));
    const unsubscribe = onSnapshot(groupsQuery, (snapshot) => {
      setGroups(snapshot.docs.map((groupDocument) => ({ id: groupDocument.id, ...groupDocument.data() })));
      setLoading(false);
    }, () => {
      setError('We could not load your groups. Check your connection and try again.');
      setLoading(false);
    });

    return unsubscribe;
  }, [user]);

  return { groups, loading, error };
}

export default useUserGroups;
