import { useEffect, useRef } from 'react';
import { buildBalanceAttentionNotification, createNotification, getNotificationId } from '../services/notificationService';

function useBalanceNotifications({ userId, groups = [], groupBalances = {}, loading, error }) {
  const attempted = useRef(new Set());

  useEffect(() => {
    if (!userId || loading || error) return undefined;
    groups.forEach((group) => {
      Object.entries(groupBalances[group.id] || {}).forEach(([currency, balanceCents]) => {
        const balance = Number(balanceCents || 0);
        if (!balance) return;
        const relatedId = `${group.id}_${currency}_${balance}`;
        const id = getNotificationId('balance_attention', relatedId, userId);
        if (attempted.current.has(id)) return;
        attempted.current.add(id);
        createNotification({
          ...buildBalanceAttentionNotification({ groupName: group.name, currency, balanceCents: balance }),
          recipientUid: userId,
          actorId: userId,
          groupId: group.id,
          relatedId,
        }).catch((notificationError) => console.error('[SplitIQ] Failed to create balance attention notification:', notificationError));
      });
    });
    return undefined;
  }, [error, groupBalances, groups, loading, userId]);
}

export default useBalanceNotifications;
