import { useState } from 'react';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import '../settlement.css';

function formatMoney(cents, currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2 }).format(cents / 100);
}

function SettleUpModal({ sections, members, user, loading, error, onClose }) {
  const [settlingKey, setSettlingKey] = useState('');
  const [notice, setNotice] = useState('');
  const memberName = (userId) => {
    const member = members.find((item) => item.uid === userId);
    if (userId === user.uid) return 'You';
    return member?.email || 'Group member';
  };

  const markSettled = async (section, transaction) => {
    const settlingId = `${section.currency}-${transaction.from}-${transaction.to}-${transaction.amountCents}`;
    if (settlingKey) return;
    setSettlingKey(settlingId);
    setNotice('');
    try {
      const batch = writeBatch(db);
      const settlementReference = doc(collection(db, 'settlements'));
      batch.set(settlementReference, {
        groupId: section.groupId,
        from: transaction.from,
        to: transaction.to,
        amountCents: transaction.amountCents,
        currency: section.currency,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
      });
      batch.set(doc(collection(db, 'activities')), {
        userId: user.uid,
        groupId: section.groupId,
        settlementId: settlementReference.id,
        type: 'settlement_created',
        title: 'Payment marked as settled',
        message: `${memberName(transaction.from)} paid ${memberName(transaction.to)} ${formatMoney(transaction.amountCents, section.currency)}.`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      setNotice('Payment marked as settled. Balances are updating now.');
    } catch (settlementError) {
      console.error('[SplitIQ] Failed to save settlement and activity event:', settlementError);
      if (settlementError.code === 'permission-denied') setNotice('Firestore denied this settlement. Make sure you are a member and the deployed rules allow settlements.');
      else if (settlementError.code === 'unavailable') setNotice('Firestore is temporarily unavailable. Check your connection and try again.');
      else setNotice('We could not mark this payment as settled. Please try again.');
    } finally {
      setSettlingKey('');
    }
  };

  const totalPayments = sections.reduce((total, section) => total + section.transactions.length, 0);
  const hasOutstanding = totalPayments > 0;
  return <div className="modal-backdrop settlement-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !settlingKey) onClose(); }}><section className="create-modal settlement-modal" role="dialog" aria-modal="true" aria-labelledby="settle-up-title"><div className="modal-heading"><div><p className="eyebrow eyebrow--dark">SETTLEMENT PLAN</p><h2 id="settle-up-title">Settle up</h2><p>Clear the group’s outstanding balances with the fewest payments.</p></div><button className="modal-close" type="button" aria-label="Close settle up dialog" onClick={onClose} disabled={Boolean(settlingKey)}>×</button></div>{error && <div className="auth-message auth-message--error" role="alert">{error}</div>}{notice && <div className="settlement-notice" role="status">{notice}</div>}{loading ? <div className="settlement-loading"><div className="content-skeleton"></div><div className="content-skeleton"></div></div> : !hasOutstanding ? <div className="settlement-empty"><span className="settlement-empty__icon">✓</span><h3>Everyone is settled</h3><p>There are no outstanding balances in this group.</p></div> : <div className="settlement-sections">{sections.filter((section) => section.transactions.length > 0 || sections.length === 1).map((section) => <section className="settlement-section" key={section.currency}><div className="settlement-section__header"><div><p className="page-kicker">{section.currency}</p><h3>{section.transactions.length ? `${section.transactions.length} payment${section.transactions.length === 1 ? '' : 's'} to clear all debts` : 'No outstanding balance'}</h3></div>{section.totalOutstandingCents > 0 && <strong>{formatMoney(section.totalOutstandingCents, section.currency)}</strong>}</div><div className="settlement-balances">{members.map((member) => { const balance = section.balances[member.uid] || 0; return <div className="settlement-balance" key={member.uid}><span className="mini-avatar">{memberName(member.uid).slice(0, 1).toUpperCase()}</span><span>{memberName(member.uid)}</span><strong className={balance > 0 ? 'settlement-positive' : balance < 0 ? 'settlement-negative' : 'settlement-zero'}>{balance > 0 ? `+${formatMoney(balance, section.currency)}` : balance < 0 ? `−${formatMoney(Math.abs(balance), section.currency)}` : formatMoney(0, section.currency)}</strong></div>; })}</div>{section.transactions.length > 0 && <div className="settlement-payments">{section.transactions.map((transaction) => { const key = `${section.currency}-${transaction.from}-${transaction.to}-${transaction.amountCents}`; return <article className="settlement-payment" key={key}><div className="settlement-payment__route"><span className="settlement-payment__avatar settlement-payment__avatar--from">{memberName(transaction.from).slice(0, 1).toUpperCase()}</span><div><strong>{memberName(transaction.from)} pays {memberName(transaction.to)}</strong><small>{formatMoney(transaction.amountCents, section.currency)}</small></div><span className="settlement-payment__arrow" aria-hidden="true">→</span><span className="settlement-payment__avatar settlement-payment__avatar--to">{memberName(transaction.to).slice(0, 1).toUpperCase()}</span></div><button className="button button--primary button--small" type="button" onClick={() => markSettled(section, { ...transaction, groupId: section.groupId })} disabled={Boolean(settlingKey)}>{settlingKey === key ? 'Saving…' : 'Mark as settled'}<span aria-hidden="true">✓</span></button></article>; })}</div>}</section>)}</div>}<div className="modal-actions"><button className="button button--ghost" type="button" onClick={onClose} disabled={Boolean(settlingKey)}>Close</button></div></section></div>;
}

export default SettleUpModal;
