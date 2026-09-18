import { useEffect, useMemo, useState } from 'react';
import { collection, doc, serverTimestamp, Timestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import '../expense.css';

const categories = ['Food', 'Transport', 'Shopping', 'Entertainment', 'Accommodation', 'Other'];
const currencies = ['SGD', 'USD', 'EUR', 'GBP', 'AUD', 'JPY'];

function todayString() {
  const today = new Date();
  const offset = today.getTimezoneOffset();
  return new Date(today.getTime() - offset * 60 * 1000).toISOString().slice(0, 10);
}

function parseCents(value) {
  const trimmed = value.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) return 0;
  const [whole, fraction = ''] = trimmed.split('.');
  return Number(whole) * 100 + Number((fraction + '00').slice(0, 2));
}

function formatCents(cents, currency) {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency, minimumFractionDigits: 2 }).format(cents / 100);
}

function AddExpenseModal({ group, user, members: providedMembers, onClose, onAdded }) {
  const members = useMemo(() => providedMembers || group.members.map((uid, index) => ({ uid, email: group.memberEmails?.[index] || '', displayName: 'Group member' })), [group, providedMembers]);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState('SGD');
  const [paidBy, setPaidBy] = useState(user.uid);
  const [category, setCategory] = useState('Food');
  const [occurredAt, setOccurredAt] = useState(todayString());
  const [splitType, setSplitType] = useState('equal');
  const [participants, setParticipants] = useState(() => group.members.slice());
  const [customAmounts, setCustomAmounts] = useState({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !loading) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [loading, onClose]);

  const amountCents = parseCents(amount);
  const equalShares = useMemo(() => {
    if (!amountCents || participants.length === 0) return {};
    const base = Math.floor(amountCents / participants.length);
    const remainder = amountCents % participants.length;
    return participants.reduce((shares, uid, index) => ({ ...shares, [uid]: base + (index < remainder ? 1 : 0) }), {});
  }, [amountCents, participants]);
  const customTotalCents = participants.reduce((total, uid) => total + parseCents(customAmounts[uid] || ''), 0);

  const toggleParticipant = (uid) => {
    setParticipants((current) => current.includes(uid) ? current.filter((memberUid) => memberUid !== uid) : [...current, uid]);
    setError('');
  };

  const updateCustomAmount = (uid, value) => {
    if (/^\d*(\.\d{0,2})?$/.test(value)) setCustomAmounts((current) => ({ ...current, [uid]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    if (!description.trim()) {
      setError('Add a description for this expense.');
      return;
    }
    if (!amountCents) {
      setError('Enter an amount greater than zero, with up to two decimal places.');
      return;
    }
    if (participants.length === 0) {
      setError('Select at least one participant.');
      return;
    }
    if (!members.some((member) => member.uid === paidBy)) {
      setError('Choose a valid group member who paid.');
      return;
    }
    if (splitType === 'custom' && customTotalCents !== amountCents) {
      setError(`Custom amounts must add up to ${formatCents(amountCents, currency)}. Currently they add up to ${formatCents(customTotalCents, currency)}.`);
      return;
    }

    const splits = splitType === 'equal' ? equalShares : participants.reduce((result, uid) => ({ ...result, [uid]: parseCents(customAmounts[uid] || '') }), {});
    setLoading(true);
    try {
      const batch = writeBatch(db);
      const expenseReference = doc(collection(db, 'expenses'));
      batch.set(expenseReference, {
        groupId: group.id,
        description: description.trim(),
        amountCents,
        currency,
        paidBy,
        splitType,
        splits,
        category,
        occurredAt: Timestamp.fromDate(new Date(`${occurredAt}T12:00:00`)),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(collection(db, 'activities')), {
        userId: user.uid,
        groupId: group.id,
        expenseId: expenseReference.id,
        type: 'expense_created',
        title: 'Expense added',
        message: `${user.displayName || 'A group member'} added ${description.trim()} to ${group.name}.`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      onAdded(description.trim());
      onClose();
    } catch (saveError) {
      console.error('[SplitIQ] Failed to save expense and activity event:', saveError);
      if (saveError.code === 'permission-denied') setError('Firestore denied this expense. Make sure you are a member and the deployed rules allow expenses and activity events.');
      else if (saveError.code === 'unavailable') setError('Firestore is temporarily unavailable. Check your connection and try again.');
      else setError('We could not save this expense. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !loading) onClose(); }}><section className="create-modal expense-modal" role="dialog" aria-modal="true" aria-labelledby="add-expense-title"><div className="modal-heading"><div><p className="eyebrow eyebrow--dark">NEW EXPENSE</p><h2 id="add-expense-title">Add an expense</h2><p>Keep the group ledger clear and current.</p></div><button className="modal-close" type="button" aria-label="Close add expense dialog" onClick={onClose} disabled={loading}>×</button></div><form onSubmit={handleSubmit}><div className="expense-form-grid"><div className="field expense-field--wide"><label htmlFor="expense-description">Description</label><input id="expense-description" type="text" autoFocus value={description} onChange={(event) => setDescription(event.target.value)} placeholder="e.g. Dinner at Lau Pa Sat" /></div><div className="field"><label htmlFor="expense-amount">Amount</label><input id="expense-amount" type="text" inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0.00" /></div><div className="field"><label htmlFor="expense-currency">Currency</label><select id="expense-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>{currencies.map((option) => <option key={option} value={option}>{option}</option>)}</select></div><div className="field"><label htmlFor="expense-paid-by">Paid by</label><select id="expense-paid-by" value={paidBy} onChange={(event) => setPaidBy(event.target.value)}>{members.map((member) => <option key={member.uid} value={member.uid}>{member.displayName || 'Group member'}{member.uid === user.uid ? ' (you)' : ''}</option>)}</select></div><div className="field"><label htmlFor="expense-category">Category</label><select id="expense-category" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((option) => <option key={option} value={option}>{option}</option>)}</select></div><div className="field"><label htmlFor="expense-date">Date</label><input id="expense-date" type="date" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} /></div></div><fieldset className="participant-field"><legend>Who participated?</legend><div className="participant-grid">{members.map((member) => <label className="participant-option" key={member.uid}><input type="checkbox" checked={participants.includes(member.uid)} onChange={() => toggleParticipant(member.uid)} /><span className="checkmark">✓</span><span>{member.displayName || 'Group member'}{member.uid === user.uid ? ' · You' : ''}</span></label>)}</div></fieldset><fieldset className="split-field"><legend>Split method</legend><div className="split-toggle"><label className={splitType === 'equal' ? 'is-selected' : ''}><input type="radio" name="split-type" value="equal" checked={splitType === 'equal'} onChange={() => setSplitType('equal')} />Equal split</label><label className={splitType === 'custom' ? 'is-selected' : ''}><input type="radio" name="split-type" value="custom" checked={splitType === 'custom'} onChange={() => setSplitType('custom')} />Custom amounts</label></div><div className="share-list">{members.map((member) => { const selected = participants.includes(member.uid); const share = splitType === 'equal' ? equalShares[member.uid] || 0 : parseCents(customAmounts[member.uid] || ''); return <div className={`share-row ${selected ? '' : 'share-row--muted'}`} key={member.uid}><span className="share-person"><span className="mini-avatar">{(member.displayName || 'Group member').slice(0, 1).toUpperCase()}</span>{member.displayName || 'Group member'}{member.uid === user.uid ? ' · You' : ''}</span>{splitType === 'custom' ? <div className="share-input"><span>{currency}</span><input aria-label={`Custom share for ${member.displayName || 'group member'}`} type="text" inputMode="decimal" value={customAmounts[member.uid] || ''} onChange={(event) => updateCustomAmount(member.uid, event.target.value)} placeholder="0.00" disabled={!selected} /></div> : <strong>{selected ? formatCents(share, currency) : 'Not participating'}</strong>}</div>; })}</div>{splitType === 'custom' && <p className={`split-total ${customTotalCents === amountCents && amountCents > 0 ? 'split-total--valid' : ''}`}>Total assigned: <strong>{formatCents(customTotalCents, currency)}</strong> of {formatCents(amountCents, currency)}</p>}</fieldset>{error && <div className="auth-message auth-message--error" role="alert">{error}</div>}<div className="modal-actions"><button className="button button--ghost" type="button" onClick={onClose} disabled={loading}>Cancel</button><button className="button button--primary" type="submit" disabled={loading}>{loading ? 'Saving…' : 'Save expense'}<span aria-hidden="true">→</span></button></div></form></section></div>;
}

export default AddExpenseModal;
