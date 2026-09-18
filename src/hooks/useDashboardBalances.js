import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { calculateDashboardBalances, getDashboardCurrencies } from '../utils/dashboardBalances';

function financialError(error, label) {
  if (error?.code === 'permission-denied') return `Firestore denied access to ${label}. Your group membership or Firestore rules need attention.`;
  if (error?.code === 'failed-precondition') return `Firestore needs an index to load ${label}. Check the browser console for the index link.`;
  if (error?.code === 'unavailable') return `Firestore is temporarily unavailable while loading ${label}. Check your connection and try again.`;
  return `We could not load ${label}${error?.message ? `: ${error.message}` : '.'}`;
}

function useDashboardBalances({ user, groups, authLoading, groupsLoading }) {
  const [expensesByGroup, setExpensesByGroup] = useState({});
  const [settlementsByGroup, setSettlementsByGroup] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const userId = user?.uid || '';
  const groupIds = useMemo(() => [...new Set((groups || []).filter((group) => group.members?.includes(userId)).map((group) => group.id))].sort(), [groups, userId]);
  const groupKey = groupIds.join('|');

  useEffect(() => {
    let active = true;
    const currentGroupIds = groupKey ? groupKey.split('|') : [];
    if (authLoading || groupsLoading) {
      setLoading(true);
      setError('');
      return () => { active = false; };
    }
    if (!userId || !currentGroupIds.length) {
      setExpensesByGroup({});
      setSettlementsByGroup({});
      setLoading(false);
      setError('');
      return () => { active = false; };
    }

    setExpensesByGroup({});
    setSettlementsByGroup({});
    setLoading(true);
    setError('');
    const pending = new Set(currentGroupIds.flatMap((groupId) => [`expenses-${groupId}`, `settlements-${groupId}`]));
    const unsubscribers = [];
    const markLoaded = (key) => {
      pending.delete(key);
      if (!pending.size && active) setLoading(false);
    };

    if (process.env.NODE_ENV !== 'production') console.debug('[SplitIQ] Dashboard financial listener diagnostics', { uid: userId, groupIds: currentGroupIds });
    currentGroupIds.forEach((groupId) => {
      const expensesQuery = query(collection(db, 'expenses'), where('groupId', '==', groupId));
      unsubscribers.push(onSnapshot(expensesQuery, (snapshot) => {
        if (!active) return;
        const nextExpenses = snapshot.docs.map((expenseDocument) => ({ id: expenseDocument.id, ...expenseDocument.data() }));
        setExpensesByGroup((current) => ({ ...current, [groupId]: nextExpenses }));
        markLoaded(`expenses-${groupId}`);
      }, (snapshotError) => {
        console.error('[SplitIQ] Failed to load dashboard expenses:', snapshotError);
        if (!active) return;
        setError(financialError(snapshotError, `expenses for group ${groupId}`));
        markLoaded(`expenses-${groupId}`);
      }));

      const settlementsQuery = query(collection(db, 'settlements'), where('groupId', '==', groupId));
      unsubscribers.push(onSnapshot(settlementsQuery, (snapshot) => {
        if (!active) return;
        const nextSettlements = snapshot.docs.map((settlementDocument) => ({ id: settlementDocument.id, ...settlementDocument.data() }));
        setSettlementsByGroup((current) => ({ ...current, [groupId]: nextSettlements }));
        markLoaded(`settlements-${groupId}`);
      }, (snapshotError) => {
        console.error('[SplitIQ] Failed to load dashboard settlements:', snapshotError);
        if (!active) return;
        setError(financialError(snapshotError, `settlements for group ${groupId}`));
        markLoaded(`settlements-${groupId}`);
      }));
    });

    return () => {
      active = false;
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [authLoading, groupKey, groupsLoading, userId]);

  const balanceData = useMemo(() => {
    try {
      return { ...calculateDashboardBalances(groups, expensesByGroup, settlementsByGroup, userId), calculationError: '' };
    } catch (calculationError) {
      console.error('[SplitIQ] Failed to calculate dashboard balances:', calculationError);
      return { byCurrency: {}, groupBalances: {}, calculationError: 'Some stored financial data is invalid, so balances could not be calculated.' };
    }
  }, [expensesByGroup, groups, settlementsByGroup, userId]);

  return { ...balanceData, expensesByGroup, settlementsByGroup, currencies: getDashboardCurrencies(balanceData), loading, error: error || balanceData.calculationError };
}

export default useDashboardBalances;
