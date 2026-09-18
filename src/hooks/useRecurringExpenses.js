import { useEffect, useRef, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { materializeRecurringOccurrence } from '../services/recurringExpenseService';
import { getDueOccurrences } from '../utils/recurrence';

function recurringError(error) {
  if (error?.code === 'permission-denied') return 'Firestore denied access to recurring expenses. Only group members can view them.';
  if (error?.code === 'failed-precondition') return 'Firestore needs an index to load recurring expenses. Check the browser console for the index link.';
  if (error?.code === 'unavailable') return 'Recurring expenses are temporarily unavailable. Check your connection and try again.';
  return `We could not load recurring expenses${error?.message ? `: ${error.message}` : '.'}`;
}

function useRecurringExpenses({ groupIds = [], userId = '', enabled = true }) {
  const [templatesByGroup, setTemplatesByGroup] = useState({});
  const groupKey = [...new Set(groupIds.filter(Boolean))].sort().join('|');
  const [loading, setLoading] = useState(Boolean(enabled && groupKey));
  const [materializing, setMaterializing] = useState(false);
  const [error, setError] = useState('');
  const processing = useRef(new Set());

  useEffect(() => {
    let active = true;
    const normalizedGroupIds = groupKey ? groupKey.split('|') : [];
    if (!enabled || !userId || !normalizedGroupIds.length) {
      setTemplatesByGroup({});
      setLoading(false);
      setMaterializing(false);
      setError('');
      return () => { active = false; };
    }

    setTemplatesByGroup({});
    setLoading(true);
    setError('');
    const pending = new Set(normalizedGroupIds);
    const unsubscribers = [];
    const processDue = async (templates) => {
      const due = templates.flatMap((template) => getDueOccurrences(template).map((occurrenceDate) => ({ template, occurrenceDate })));
      if (!due.length || !active) return;
      setMaterializing(true);
      await Promise.all(due.map(async ({ template, occurrenceDate }) => {
        const key = `${template.id}_${occurrenceDate}`;
        if (processing.current.has(key)) return;
        processing.current.add(key);
        try {
          await materializeRecurringOccurrence(template, occurrenceDate, userId);
        } catch (materializationError) {
          console.error('[SplitIQ] Failed to materialize recurring expense:', materializationError);
          if (active) setError(recurringError(materializationError));
        } finally {
          processing.current.delete(key);
        }
      }));
      if (active) setMaterializing(false);
    };

    normalizedGroupIds.forEach((groupId) => {
      unsubscribers.push(onSnapshot(collection(db, 'groups', groupId, 'recurringExpenses'), (snapshot) => {
        if (!active) return;
        const templates = snapshot.docs.map((templateDocument) => ({ id: templateDocument.id, ...templateDocument.data() })).sort((first, second) => String(first.nextOccurrenceDate || '').localeCompare(String(second.nextOccurrenceDate || '')));
        setTemplatesByGroup((current) => ({ ...current, [groupId]: templates }));
        pending.delete(groupId);
        if (!pending.size) setLoading(false);
        processDue(templates);
      }, (snapshotError) => {
        console.error('[SplitIQ] Failed to load recurring expenses:', snapshotError);
        if (!active) return;
        setError(recurringError(snapshotError));
        pending.delete(groupId);
        if (!pending.size) setLoading(false);
      }));
    });

    return () => {
      active = false;
      unsubscribers.forEach((unsubscribe) => unsubscribe());
    };
  }, [enabled, groupKey, userId]);

  return { templatesByGroup, loading, materializing, error };
}

export default useRecurringExpenses;
