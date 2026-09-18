import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';

function useGroupExpenses(groupId, enabled = true) {
  const [expenses, setExpenses] = useState([]);
  const [loading, setLoading] = useState(Boolean(enabled && groupId));
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (!enabled || !groupId) {
      setExpenses([]);
      setError('');
      setLoading(false);
      return () => { active = false; };
    }

    setLoading(true);
    setError('');
    const expensesQuery = query(collection(db, 'expenses'), where('groupId', '==', groupId));
    const unsubscribe = onSnapshot(expensesQuery, (snapshot) => {
      if (!active) return;
      const nextExpenses = snapshot.docs.map((expenseDocument) => ({ id: expenseDocument.id, ...expenseDocument.data() }));
      nextExpenses.sort((first, second) => (second.occurredAt?.toMillis?.() || second.createdAt?.toMillis?.() || 0) - (first.occurredAt?.toMillis?.() || first.createdAt?.toMillis?.() || 0));
      setExpenses(nextExpenses);
      setLoading(false);
    }, (snapshotError) => {
      console.error('[SplitIQ] Failed to load group expenses:', snapshotError);
      if (!active) return;
      setExpenses([]);
      setError(snapshotError.code === 'permission-denied' ? 'You do not have access to this group’s expenses.' : 'We could not load the expense data. Check your connection and try again.');
      setLoading(false);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [enabled, groupId]);

  return { expenses, loading, error };
}

export default useGroupExpenses;
