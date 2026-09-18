import { useEffect, useMemo, useState } from 'react';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import UserAvatar from './UserAvatar';
import { formatMoney } from '../utils/expenseCalculations';
import { buildSettlementNotification, createNotificationsForUsers } from '../services/notificationService';
import '../settlement.css';
import '../settlement-ui.css';

function settlementTimestamp(item) {
  return item.createdAt?.toMillis?.() || 0;
}

function SettleUpModal({ sections = [], history = [], members = [], user, groupOwnerId, loading, error, onClose }) {
  const [settlingKey, setSettlingKey] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [note, setNote] = useState('');
  const memberProfile = (userId) => members.find((item) => item.uid === userId) || { uid: userId, displayName: userId === user.uid ? 'You' : 'Group member' };
  const memberName = (userId) => memberProfile(userId).displayName;
  const sortedHistory = useMemo(() => [...history].sort((first, second) => settlementTimestamp(second) - settlementTimestamp(first)), [history]);
  const totalPayments = sections.reduce((total, section) => total + section.transactions.length, 0);
  const hasOutstanding = totalPayments > 0;

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !settlingKey) {
        if (selectedPayment) setSelectedPayment(null);
        else onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose, selectedPayment, settlingKey]);

  const paymentLabel = (transaction) => {
    if (transaction.from === user.uid) return 'You pay ' + memberName(transaction.to);
    if (transaction.to === user.uid) return memberName(transaction.from) + ' pays you';
    return memberName(transaction.from) + ' pays ' + memberName(transaction.to);
  };

  const openConfirmation = (section, transaction) => {
    setNotice('');
    setNote('');
    setSelectedPayment({ section, transaction });
  };

  const recordPayment = async () => {
    if (!selectedPayment || settlingKey) return;
    const { section, transaction } = selectedPayment;
    const settlingKeyValue = section.currency + '-' + transaction.from + '-' + transaction.to + '-' + transaction.amountCents;
    setSettlingKey(settlingKeyValue);
    setNotice('');
    try {
      const settlementReference = doc(collection(db, 'settlements'));
      const activityReference = doc(collection(db, 'activities'));
      const displayNote = note.trim() || null;
      const batch = writeBatch(db);
      batch.set(settlementReference, {
        groupId: section.groupId,
        from: transaction.from,
        to: transaction.to,
        amountMinor: transaction.amountCents,
        amountCents: transaction.amountCents,
        currency: section.currency,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        note: displayNote,
      });
      batch.set(activityReference, {
        userId: user.uid,
        groupId: section.groupId,
        settlementId: settlementReference.id,
        type: 'settlement_recorded',
        eventType: 'settlement_recorded',
        title: 'Settlement recorded',
        message: memberName(transaction.from) + ' recorded a ' + formatMoney(transaction.amountCents, section.currency) + ' payment to ' + memberName(transaction.to) + '.',
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      try {
        await createNotificationsForUsers({
          ...buildSettlementNotification({ actorName: memberName(user.uid), amountCents: transaction.amountCents, currency: section.currency, fromName: memberName(transaction.from), toName: memberName(transaction.to) }),
          recipientUids: [transaction.from, transaction.to],
          actorId: user.uid,
          groupId: section.groupId,
          relatedId: settlementReference.id,
        });
      } catch (notificationError) {
        console.error('[SplitIQ] Settlement saved, but notifications could not be created:', notificationError);
      }
      setSelectedPayment(null);
      setNote('');
      setNotice('Payment recorded. Balances are updating now.');
    } catch (settlementError) {
      console.error('[SplitIQ] Failed to save settlement and activity event:', settlementError);
      if (settlementError.code === 'permission-denied') setNotice('Firestore denied this payment record. The payer, recipient, or group owner must record it.');
      else if (settlementError.code === 'unavailable') setNotice('Firestore is temporarily unavailable. Check your connection and try again.');
      else setNotice('We could not record this payment. Please try again.');
    } finally {
      setSettlingKey('');
    }
  };

  return (
    <div className="modal-backdrop settlement-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !settlingKey) onClose(); }}>
      <section className="create-modal settlement-modal" role="dialog" aria-modal="true" aria-labelledby="settle-up-title">
        <div className="modal-heading">
          <div>
            <p className="eyebrow eyebrow--dark">SETTLEMENT PLAN</p>
            <h2 id="settle-up-title">Settle up</h2>
            <p>Simplified payments to clear this group’s balances. No money is transferred by SplitIQ.</p>
          </div>
          <button className="modal-close" type="button" aria-label="Close settle up dialog" onClick={onClose} disabled={Boolean(settlingKey)}>×</button>
        </div>
        {error && <div className="auth-message auth-message--error" role="alert">{error}</div>}
        {notice && <div className="settlement-notice" role="status">{notice}</div>}
        {loading ? <div className="settlement-loading"><div className="content-skeleton"></div><div className="content-skeleton"></div></div> : (
          <>
            {!hasOutstanding ? <div className="settlement-empty"><span className="settlement-empty__icon">✓</span><h3>All settled up</h3><p>No payments are needed right now.</p></div> : (
              <div className="settlement-sections">
                {sections.filter((section) => section.transactions.length > 0 || sections.length === 1).map((section) => (
                  <section className="settlement-section" key={section.currency}>
                    <div className="settlement-section__header"><div><p className="page-kicker">{section.currency}</p><h3>{section.transactions.length} simplified payment{section.transactions.length === 1 ? '' : 's'}</h3></div>{section.totalOutstandingCents > 0 && <strong>{formatMoney(section.totalOutstandingCents, section.currency)}</strong>}</div>
                    <div className="settlement-balances">
                      {members.map((member) => {
                        const balance = section.balances[member.uid] || 0;
                        return <div className="settlement-balance" key={member.uid}><UserAvatar profile={member} className="participant-avatar" alt="" /><span>{memberName(member.uid)}</span><strong className={balance > 0 ? 'settlement-positive' : balance < 0 ? 'settlement-negative' : 'settlement-zero'}>{balance > 0 ? '+' + formatMoney(balance, section.currency) : balance < 0 ? '−' + formatMoney(Math.abs(balance), section.currency) : formatMoney(0, section.currency)}</strong></div>;
                      })}
                    </div>
                    <div className="settlement-payments">
                      {section.transactions.map((transaction) => {
                        const key = section.currency + '-' + transaction.from + '-' + transaction.to + '-' + transaction.amountCents;
                        const canRecord = transaction.from === user.uid || transaction.to === user.uid || groupOwnerId === user.uid;
                        return <article className="settlement-payment" key={key}><div className="settlement-payment__route"><UserAvatar profile={memberProfile(transaction.from)} className="settlement-payment__avatar" alt="" /><div><strong>{paymentLabel(transaction)}</strong><small>{formatMoney(transaction.amountCents, section.currency)}</small></div><span className="settlement-payment__arrow" aria-hidden="true">→</span><UserAvatar profile={memberProfile(transaction.to)} className="settlement-payment__avatar settlement-payment__avatar--to" alt="" /></div>{canRecord ? <button className="button button--primary button--small" type="button" onClick={() => openConfirmation(section, transaction)} disabled={Boolean(settlingKey)}>{settlingKey === key ? 'Saving…' : 'Record payment'}<span aria-hidden="true">✓</span></button> : <small className="settlement-payment__permission">Payer, recipient, or owner can record</small>}</article>;
                      })}
                    </div>
                  </section>
                ))}
              </div>
            )}
            {sortedHistory.length > 0 && <section className="settlement-history"><div className="settlement-section__header"><div><p className="page-kicker">HISTORY</p><h3>Recorded payments</h3></div><span>{sortedHistory.length}</span></div><div className="settlement-history__list">{sortedHistory.map((item) => <article className="settlement-history__item" key={item.id}><UserAvatar profile={memberProfile(item.from)} className="participant-avatar" alt="" /><div><strong>{memberName(item.from)} paid {memberName(item.to)}</strong><small>{formatMoney(item.amountMinor ?? item.amountCents, item.currency || 'SGD')} · {item.createdAt?.toDate ? item.createdAt.toDate().toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Recently'}</small>{item.note && <small>Note: {item.note}</small>}</div></article>)}</div></section>}
          </>
        )}
        {selectedPayment && <div className="settlement-confirmation" role="dialog" aria-modal="true" aria-labelledby="record-payment-title"><p className="page-kicker">RECORD PAYMENT</p><h3 id="record-payment-title">{paymentLabel(selectedPayment.transaction)}</h3><strong>{formatMoney(selectedPayment.transaction.amountCents, selectedPayment.section.currency)}</strong><p>This records an offline or external payment in SplitIQ. No money is transferred.</p><label htmlFor="settlement-note">Optional note</label><input id="settlement-note" type="text" maxLength="120" value={note} onChange={(event) => setNote(event.target.value)} placeholder="e.g. PayNow" disabled={Boolean(settlingKey)} /><div className="modal-actions"><button className="button button--ghost" type="button" onClick={() => setSelectedPayment(null)} disabled={Boolean(settlingKey)}>Cancel</button><button className="button button--primary" type="button" onClick={recordPayment} disabled={Boolean(settlingKey)}>{settlingKey ? 'Recording…' : 'Record payment'}<span aria-hidden="true">✓</span></button></div></div>}
        <div className="modal-actions"><button className="button button--ghost" type="button" onClick={onClose} disabled={Boolean(settlingKey)}>Close</button></div>
      </section>
    </div>
  );
}

export default SettleUpModal;
