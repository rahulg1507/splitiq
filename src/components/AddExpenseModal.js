import { useEffect, useMemo, useState } from 'react';
import { collection, doc, serverTimestamp, Timestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import UserAvatar from './UserAvatar';
import {
  calculateEqualSplit,
  calculateExactSplit,
  calculatePercentageSplit,
  formatMoney,
  parseAmountToCents,
  parsePercentageToBasisPoints,
  SUPPORTED_CURRENCIES,
} from '../utils/expenseCalculations';
import { EXPENSE_CATEGORIES, normalizeCategory } from '../utils/categories';
import { getNextOccurrence, todayDateKey } from '../utils/recurrence';
import { buildExpenseNotification, createNotificationsForUsers } from '../services/notificationService';
import '../expense.css';

const categories = EXPENSE_CATEGORIES.map(({ label }) => label);

function todayString() {
  const today = new Date();
  const offset = today.getTimezoneOffset();
  return new Date(today.getTime() - offset * 60 * 1000).toISOString().slice(0, 10);
}

function dateInputValue(timestamp) {
  if (!timestamp?.toDate) return todayString();
  const date = timestamp.toDate();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60 * 1000).toISOString().slice(0, 10);
}

function centsInputValue(cents) {
  return Number.isInteger(Number(cents)) ? (Number(cents) / 100).toFixed(2) : '';
}

function splitTypeForExpense(expense) {
  return expense?.splitType === 'custom' ? 'exact' : expense?.splitType || 'equal';
}

function RecurringFields({ repeat, setRepeat, startDate, setStartDate, endType, setEndType, endDate, setEndDate }) {
  return <fieldset className="recurrence-field"><legend>Recurring expense</legend><div className="field"><label htmlFor="expense-repeat">Repeat</label><select id="expense-repeat" value={repeat} onChange={(event) => setRepeat(event.target.value)}><option value="none">Does not repeat</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></div>{repeat !== 'none' && <div className="recurrence-options"><div className="field"><label htmlFor="recurrence-start">Starts</label><input id="recurrence-start" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} /></div><div className="field"><span className="field-label">Ends</span><div className="recurrence-end-options"><label><input type="radio" name="recurrence-end" value="never" checked={endType === 'never'} onChange={() => setEndType('never')} />Never</label><label><input type="radio" name="recurrence-end" value="on_date" checked={endType === 'on_date'} onChange={() => setEndType('on_date')} />On date</label></div>{endType === 'on_date' && <input aria-label="Recurring expense end date" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />}</div></div>}</fieldset>;
}

function AddExpenseModal({ group, user, profile, members: providedMembers, expense, onClose, onSaved }) {
  const members = useMemo(() => providedMembers || group.members.map((uid) => ({ uid, displayName: 'Group member' })), [group.members, providedMembers]);
  const isEditing = Boolean(expense?.id);
  const [description, setDescription] = useState(expense?.description || '');
  const [amount, setAmount] = useState(centsInputValue(expense?.amountCents));
  const [currency, setCurrency] = useState(expense?.currency || 'SGD');
  const [paidBy, setPaidBy] = useState(expense?.paidBy || user.uid);
  const [category, setCategory] = useState(normalizeCategory(expense?.category));
  const [occurredAt, setOccurredAt] = useState(dateInputValue(expense?.occurredAt));
  const [repeat, setRepeat] = useState('none');
  const [recurrenceStartDate, setRecurrenceStartDate] = useState(todayString());
  const [recurrenceEndType, setRecurrenceEndType] = useState('never');
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('');
  const [splitType, setSplitType] = useState(splitTypeForExpense(expense));
  const [participants, setParticipants] = useState(() => expense?.participants || (Object.keys(expense?.splits || {}).length ? Object.keys(expense.splits) : group.members.slice()));
  const [exactAmounts, setExactAmounts] = useState(() => Object.fromEntries(Object.entries(expense?.splits || {}).map(([uid, cents]) => [uid, centsInputValue(cents)])));
  const [percentages, setPercentages] = useState(() => Object.fromEntries(Object.entries(expense?.percentages || {}).map(([uid, basisPoints]) => [uid, (Number(basisPoints) / 100).toFixed(2)])));
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !loading) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [loading, onClose]);

  const amountCents = parseAmountToCents(amount);
  const selectedMembers = members.filter((member) => participants.includes(member.uid));
  const equalShares = useMemo(() => {
    if (!Number.isInteger(amountCents) || amountCents <= 0 || !participants.length) return {};
    return calculateEqualSplit(amountCents, participants);
  }, [amountCents, participants]);
  const exactCents = Object.fromEntries(participants.map((uid) => [uid, parseAmountToCents(exactAmounts[uid] || '') ?? 0]));
  const percentageBasisPoints = Object.fromEntries(participants.map((uid) => [uid, parsePercentageToBasisPoints(percentages[uid] || '') ?? 0]));
  const exactTotalCents = Object.values(exactCents).reduce((total, value) => total + value, 0);
  const percentageTotalBasisPoints = Object.values(percentageBasisPoints).reduce((total, value) => total + value, 0);
  const previewShares = useMemo(() => {
    try {
      if (!Number.isInteger(amountCents) || amountCents <= 0 || !participants.length) return {};
      if (splitType === 'equal') return equalShares;
      if (splitType === 'exact') return calculateExactSplit(amountCents, exactCents);
      return calculatePercentageSplit(amountCents, percentageBasisPoints);
    } catch (calculationError) {
      return {};
    }
  }, [amountCents, exactCents, equalShares, participants.length, percentageBasisPoints, splitType]);

  const resetSplitValues = (nextType) => {
    setSplitType(nextType);
    setError('');
  };

  const toggleParticipant = (uid) => {
    setParticipants((current) => current.includes(uid) ? current.filter((memberUid) => memberUid !== uid) : [...current, uid]);
    setError('');
  };

  const updateExactAmount = (uid, value) => {
    if (/^\d*(\.\d{0,2})?$/.test(value)) setExactAmounts((current) => ({ ...current, [uid]: value }));
  };

  const updatePercentage = (uid, value) => {
    if (/^\d*(\.\d{0,2})?$/.test(value)) setPercentages((current) => ({ ...current, [uid]: value }));
  };

  const validateForm = () => {
    const trimmedDescription = description.trim();
    if (!trimmedDescription) return 'Add a description for this expense.';
    if (trimmedDescription.length > 80) return 'Descriptions must be 80 characters or fewer.';
    if (!Number.isInteger(amountCents) || amountCents <= 0) return 'Enter a positive amount with no more than two decimal places.';
    if (!SUPPORTED_CURRENCIES.includes(currency)) return 'Choose a supported currency.';
    if (!participants.length) return 'Select at least one participant.';
    if (!members.some((member) => member.uid === paidBy)) return 'Choose a valid group member who paid.';
    if (!group.members.includes(user.uid)) return 'Only group members can add expenses.';
    if (splitType === 'exact' && exactTotalCents !== amountCents) return `Exact amounts must add up to ${formatMoney(amountCents, currency)}. Remaining: ${formatMoney(amountCents - exactTotalCents, currency)}.`;
    if (splitType === 'percentage' && percentageTotalBasisPoints !== 10000) return `Percentages must add up to exactly 100%. Total: ${(percentageTotalBasisPoints / 100).toFixed(2)}%.`;
    if (!Object.keys(previewShares).length) return 'Complete the split values before saving.';
    if (!isEditing && repeat !== 'none') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(recurrenceStartDate)) return 'Choose a valid recurrence start date.';
      if (recurrenceStartDate < todayDateKey()) return 'Recurring expenses cannot start in the past.';
      if (recurrenceEndType === 'on_date' && (!/^\d{4}-\d{2}-\d{2}$/.test(recurrenceEndDate) || recurrenceEndDate < recurrenceStartDate)) return 'Choose an end date on or after the start date.';
    }
    return '';
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }
    setLoading(true);
    try {
      const recurring = !isEditing && repeat !== 'none';
      const createsToday = recurring && recurrenceStartDate === todayDateKey();
      const shouldCreateExpense = !recurring || createsToday;
      const expenseRef = shouldCreateExpense ? (expense?.id ? doc(db, 'expenses', expense.id) : doc(collection(db, 'expenses'))) : null;
      const recurringRef = recurring ? doc(collection(db, 'groups', group.id, 'recurringExpenses')) : null;
      const actorName = profile?.displayName || user.displayName || 'A group member';
      const expenseData = {
        groupId: group.id,
        description: description.trim(),
        amountCents,
        currency,
        paidBy,
        participants,
        splitType,
        splits: previewShares,
        category,
        occurredAt: Timestamp.fromDate(new Date(`${recurring ? recurrenceStartDate : occurredAt}T12:00:00`)),
        updatedAt: serverTimestamp(),
      };
      if (!isEditing) {
        expenseData.createdBy = user.uid;
        expenseData.createdAt = serverTimestamp();
      }
      if (recurring) {
        const nextOccurrenceDate = getNextOccurrence(recurrenceStartDate, repeat, recurrenceStartDate);
        const futureActive = Boolean(nextOccurrenceDate && (recurrenceEndType === 'never' || nextOccurrenceDate <= recurrenceEndDate));
        expenseData.recurringExpenseId = recurringRef.id;
        expenseData.occurrenceDate = recurrenceStartDate;
        expenseData.isRecurring = true;
        expenseData.recurringTemplate = {
          groupId: group.id,
          description: description.trim(),
          amountMinor: amountCents,
          currency,
          category,
          paidBy,
          participants,
          splitType,
          splits: previewShares,
          percentages: splitType === 'percentage' ? percentageBasisPoints : null,
          frequency: repeat,
          startDate: recurrenceStartDate,
          nextOccurrenceDate: futureActive ? nextOccurrenceDate : null,
          endType: recurrenceEndType,
          endDate: recurrenceEndType === 'on_date' ? recurrenceEndDate : null,
          active: futureActive,
          stopped: false,
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
      }
      if (splitType === 'percentage') expenseData.percentages = percentageBasisPoints;
      const activityRef = doc(collection(db, 'activities'));
      const action = isEditing ? 'updated' : 'added';
      const batch = writeBatch(db);
      if (recurring) {
        const recurringTemplate = expenseData.recurringTemplate;
        delete expenseData.recurringTemplate;
        batch.set(recurringRef, recurringTemplate);
        if (shouldCreateExpense) batch.set(expenseRef, expenseData);
      } else if (isEditing) batch.update(expenseRef, expenseData);
      else batch.set(expenseRef, expenseData);
      batch.set(activityRef, {
        userId: user.uid,
        groupId: group.id,
        expenseId: shouldCreateExpense ? expenseRef.id : null,
        recurringExpenseId: recurring ? recurringRef.id : null,
        type: recurring ? 'recurring_expense_created' : isEditing ? 'expense_updated' : 'expense_created',
        eventType: recurring ? 'recurring_expense_created' : isEditing ? 'expense_updated' : 'expense_created',
        title: recurring ? 'Recurring expense scheduled' : isEditing ? 'Expense updated' : 'Expense added',
        message: recurring ? `${description.trim()} will repeat ${repeat}.` : `${actorName} ${action} ${description.trim()} — ${formatMoney(amountCents, currency)}.`,
        createdAt: serverTimestamp(),
      });
      await batch.commit();
      if (shouldCreateExpense) {
        try {
          const recipientUids = [...new Set([...(participants || []), ...(expense?.participants || [])])];
          await createNotificationsForUsers({
            ...buildExpenseNotification({ type: isEditing ? 'expense_updated' : 'expense_created', actorName, description: description.trim(), amountCents, currency, groupName: group.name }),
            recipientUids,
            actorId: user.uid,
            groupId: group.id,
            relatedId: expenseRef.id,
          });
        } catch (notificationError) {
          console.error('[SplitIQ] Expense saved, but notifications could not be created:', notificationError);
        }
      }
      onSaved({ action: recurring ? (shouldCreateExpense ? 'added and scheduled' : 'scheduled') : action, description: description.trim() });
      onClose();
    } catch (saveError) {
      console.error('[SplitIQ] Failed to save expense and activity event:', saveError);
      if (saveError.code === 'permission-denied') setError('Firestore denied this expense or recurring schedule. Confirm that you are a group member and that the secure rules are deployed.');
      else if (saveError.code === 'unavailable') setError('Firestore is temporarily unavailable. Check your connection and try again.');
      else setError(`${saveError.code ? `${saveError.code}: ` : ''}We could not save this expense. Check your connection and try again.`);
    } finally {
      setLoading(false);
    }
  };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !loading) onClose(); }}><section className="create-modal expense-modal" role="dialog" aria-modal="true" aria-labelledby="add-expense-title"><div className="modal-heading"><div><p className="eyebrow eyebrow--dark">{isEditing ? 'EDIT EXPENSE' : 'NEW EXPENSE'}</p><h2 id="add-expense-title">{isEditing ? 'Edit expense' : 'Add an expense'}</h2><p>Keep the group ledger clear and current.</p></div><button className="modal-close" type="button" aria-label="Close expense dialog" onClick={onClose} disabled={loading}>×</button></div><form onSubmit={handleSubmit} noValidate><div className="expense-form-grid"><div className="field expense-field--wide"><label htmlFor="expense-description">Description</label><input id="expense-description" type="text" autoFocus maxLength="80" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="e.g. Dinner at Lau Pa Sat" /></div><div className="field"><label htmlFor="expense-amount">Amount</label><input id="expense-amount" type="text" inputMode="decimal" value={amount} onChange={(event) => { if (/^\d*(\.\d{0,2})?$/.test(event.target.value)) setAmount(event.target.value); }} placeholder="0.00" /></div><div className="field"><label htmlFor="expense-currency">Currency</label><select id="expense-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>{SUPPORTED_CURRENCIES.map((option) => <option key={option} value={option}>{option}</option>)}</select></div><div className="field"><label htmlFor="expense-paid-by">Paid by</label><select id="expense-paid-by" value={paidBy} onChange={(event) => setPaidBy(event.target.value)}>{members.map((member) => <option key={member.uid} value={member.uid}>{member.displayName || 'Group member'}{member.uid === user.uid ? ' (You)' : ''}</option>)}</select></div><div className="field"><label htmlFor="expense-category">Category</label><select id="expense-category" value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((option) => <option key={option} value={option}>{option}</option>)}</select></div><div className="field"><label htmlFor="expense-date">Date</label><input id="expense-date" type="date" value={occurredAt} onChange={(event) => setOccurredAt(event.target.value)} /></div></div><fieldset className="participant-field"><legend>Split between</legend><div className="participant-grid">{members.map((member) => <label className="participant-option" key={member.uid}><input type="checkbox" checked={participants.includes(member.uid)} onChange={() => toggleParticipant(member.uid)} /><span className="checkmark">✓</span><UserAvatar profile={member} className="participant-avatar" alt="" /><span>{member.displayName || 'Group member'}{member.uid === user.uid ? ' · You' : ''}</span></label>)}</div></fieldset><fieldset className="split-field"><legend>Split method</legend><div className="split-toggle split-toggle--three"><label className={splitType === 'equal' ? 'is-selected' : ''}><input type="radio" name="split-type" value="equal" checked={splitType === 'equal'} onChange={() => resetSplitValues('equal')} />Equal</label><label className={splitType === 'exact' ? 'is-selected' : ''}><input type="radio" name="split-type" value="exact" checked={splitType === 'exact'} onChange={() => resetSplitValues('exact')} />Exact amounts</label><label className={splitType === 'percentage' ? 'is-selected' : ''}><input type="radio" name="split-type" value="percentage" checked={splitType === 'percentage'} onChange={() => resetSplitValues('percentage')} />Percentage</label></div><div className="share-list">{selectedMembers.map((member) => { const share = previewShares[member.uid] || 0; return <div className="share-row" key={member.uid}><span className="share-person"><UserAvatar profile={member} className="participant-avatar" alt="" /><span>{member.displayName || 'Group member'}{member.uid === user.uid ? ' · You' : ''}</span></span>{splitType === 'exact' ? <div className="share-input"><span>{currency}</span><input aria-label={`Exact amount for ${member.displayName || 'group member'}`} type="text" inputMode="decimal" value={exactAmounts[member.uid] || ''} onChange={(event) => updateExactAmount(member.uid, event.target.value)} placeholder="0.00" /></div> : splitType === 'percentage' ? <div className="share-input"><input aria-label={`Percentage for ${member.displayName || 'group member'}`} type="text" inputMode="decimal" value={percentages[member.uid] || ''} onChange={(event) => updatePercentage(member.uid, event.target.value)} placeholder="0" /><span>%</span></div> : <strong>{formatMoney(share, currency)}</strong>}</div>; })}</div>{splitType === 'exact' && <p className={`split-total ${exactTotalCents === amountCents && amountCents > 0 ? 'split-total--valid' : ''}`}>Remaining: <strong>{formatMoney((amountCents || 0) - exactTotalCents, currency)}</strong></p>}{splitType === 'percentage' && <p className={`split-total ${percentageTotalBasisPoints === 10000 ? 'split-total--valid' : ''}`}>Total: <strong>{(percentageTotalBasisPoints / 100).toFixed(2)}%</strong></p>}<div className="split-preview"><div><p className="page-kicker">SPLIT PREVIEW</p><strong>Paid by {members.find((member) => member.uid === paidBy)?.displayName || 'Group member'}</strong></div>{selectedMembers.map((member) => <div className="split-preview__item" key={member.uid}><UserAvatar profile={member} className="participant-avatar" alt="" /><span>{member.displayName || 'Group member'}</span><strong>{formatMoney(previewShares[member.uid] || 0, currency)}</strong></div>)}</div></fieldset>{!isEditing && <RecurringFields repeat={repeat} setRepeat={setRepeat} startDate={recurrenceStartDate} setStartDate={setRecurrenceStartDate} endType={recurrenceEndType} setEndType={setRecurrenceEndType} endDate={recurrenceEndDate} setEndDate={setRecurrenceEndDate} />}{error && <div className="auth-message auth-message--error" role="alert">{error}</div>}<div className="modal-actions"><button className="button button--ghost" type="button" onClick={onClose} disabled={loading}>Cancel</button><button className="button button--primary" type="submit" disabled={loading}>{loading ? 'Saving…' : isEditing ? 'Save changes' : 'Save expense'}<span aria-hidden="true">→</span></button></div></form></section></div>;
}

export default AddExpenseModal;
