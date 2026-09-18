import { useMemo, useState } from 'react';
import { collection, doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import UserAvatar from './UserAvatar';
import { EXPENSE_CATEGORIES, normalizeCategory } from '../utils/categories';
import { calculateEqualSplit, calculateExactSplit, calculatePercentageSplit, formatMoney, parseAmountToCents, parsePercentageToBasisPoints, SUPPORTED_CURRENCIES } from '../utils/expenseCalculations';
import { getNextOccurrence, todayDateKey } from '../utils/recurrence';
import '../expense.css';

function centsInputValue(cents) {
  return Number.isInteger(Number(cents)) ? (Number(cents) / 100).toFixed(2) : '';
}

function RecurringExpenseModal({ template, group, user, members, onClose, onSaved }) {
  const [description, setDescription] = useState(template.description || '');
  const [amount, setAmount] = useState(centsInputValue(template.amountMinor));
  const [currency, setCurrency] = useState(template.currency || 'SGD');
  const [category, setCategory] = useState(normalizeCategory(template.category));
  const [paidBy, setPaidBy] = useState(template.paidBy);
  const [participants, setParticipants] = useState(template.participants || group.members.slice());
  const [splitType, setSplitType] = useState(template.splitType || 'equal');
  const [exactAmounts, setExactAmounts] = useState(Object.fromEntries(Object.entries(template.splits || {}).map(([uid, cents]) => [uid, centsInputValue(cents)])));
  const [percentages, setPercentages] = useState(Object.fromEntries(Object.entries(template.percentages || {}).map(([uid, basisPoints]) => [uid, (Number(basisPoints) / 100).toFixed(2)])));
  const [frequency, setFrequency] = useState(template.frequency || 'monthly');
  const [endType, setEndType] = useState(template.endType || 'never');
  const [endDate, setEndDate] = useState(template.endDate || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const amountCents = parseAmountToCents(amount);
  const exactCents = Object.fromEntries(participants.map((uid) => [uid, parseAmountToCents(exactAmounts[uid] || '') ?? 0]));
  const percentageBasisPoints = Object.fromEntries(participants.map((uid) => [uid, parsePercentageToBasisPoints(percentages[uid] || '') ?? 0]));
  const exactTotal = Object.values(exactCents).reduce((total, value) => total + value, 0);
  const percentageTotal = Object.values(percentageBasisPoints).reduce((total, value) => total + value, 0);
  const shares = useMemo(() => {
    try {
      if (!Number.isInteger(amountCents) || amountCents <= 0 || !participants.length) return {};
      if (splitType === 'equal') return calculateEqualSplit(amountCents, participants);
      if (splitType === 'exact') return calculateExactSplit(amountCents, exactCents);
      return calculatePercentageSplit(amountCents, percentageBasisPoints);
    } catch (calculationError) {
      return {};
    }
  }, [amountCents, exactCents, participants, percentageBasisPoints, splitType]);

  const toggleParticipant = (uid) => setParticipants((current) => current.includes(uid) ? current.filter((item) => item !== uid) : [...current, uid]);
  const validate = () => {
    if (!description.trim()) return 'Add a description for this recurring expense.';
    if (!Number.isInteger(amountCents) || amountCents <= 0) return 'Enter a positive amount with no more than two decimal places.';
    if (!participants.length || !participants.every((uid) => group.members.includes(uid))) return 'Select valid group members.';
    if (!group.members.includes(paidBy)) return 'Choose a valid group member who paid.';
    if (splitType === 'exact' && exactTotal !== amountCents) return `Exact amounts must add up to ${formatMoney(amountCents, currency)}.`;
    if (splitType === 'percentage' && percentageTotal !== 10000) return 'Percentages must add up to exactly 100%.';
    if (!Object.keys(shares).length) return 'Complete the split values before saving.';
    if (endType === 'on_date' && (!endDate || endDate < todayDateKey())) return 'Choose an end date today or later.';
    return '';
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const validationError = validate();
    if (validationError) { setError(validationError); return; }
    setSaving(true);
    setError('');
    try {
      const currentNext = template.nextOccurrenceDate && template.nextOccurrenceDate >= todayDateKey() ? template.nextOccurrenceDate : getNextOccurrence(todayDateKey(), frequency, template.startDate);
      const nextOccurrenceDate = currentNext && (!endDate || currentNext <= endDate) ? currentNext : null;
      const batch = writeBatch(db);
      batch.update(doc(db, 'groups', group.id, 'recurringExpenses', template.id), {
        description: description.trim(), amountMinor: amountCents, currency, category, paidBy, participants, splitType, splits: shares, percentages: splitType === 'percentage' ? percentageBasisPoints : null, frequency, endType, endDate: endType === 'on_date' ? endDate : null, nextOccurrenceDate, active: template.stopped ? false : template.active, updatedAt: serverTimestamp(),
      });
      const activityRef = doc(collection(db, 'activities'));
      batch.set(activityRef, { userId: user.uid, groupId: group.id, recurringExpenseId: template.id, type: 'recurring_expense_updated', eventType: 'recurring_expense_updated', title: 'Recurring expense updated', message: `${description.trim()} was updated. Changes apply to future expenses only.`, createdAt: serverTimestamp() });
      await batch.commit();
      onSaved('Recurring expense updated. Changes apply to future expenses only.');
      onClose();
    } catch (saveError) {
      console.error('[SplitIQ] Failed to update recurring expense:', saveError);
      setError(saveError.code === 'permission-denied' ? 'Firestore denied this update. Only the template creator or group owner can edit it.' : `We could not update this recurring expense${saveError.code ? ` (${saveError.code})` : ''}.`);
    } finally {
      setSaving(false);
    }
  };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) onClose(); }}><section className="create-modal recurring-modal" role="dialog" aria-modal="true" aria-labelledby="recurring-edit-title"><div className="modal-heading"><div><p className="eyebrow eyebrow--dark">RECURRING EXPENSE</p><h2 id="recurring-edit-title">Edit schedule</h2><p>Changes apply to future expenses only.</p></div><button className="modal-close" type="button" onClick={onClose} disabled={saving} aria-label="Close recurring expense dialog">×</button></div><form onSubmit={handleSubmit} noValidate><div className="expense-form-grid"><div className="field expense-field--wide"><label htmlFor="recurring-description">Description</label><input id="recurring-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength="80" /></div><div className="field"><label htmlFor="recurring-amount">Amount</label><input id="recurring-amount" inputMode="decimal" value={amount} onChange={(event) => { if (/^\d*(\.\d{0,2})?$/.test(event.target.value)) setAmount(event.target.value); }} /></div><div className="field"><label htmlFor="recurring-currency">Currency</label><select id="recurring-currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>{SUPPORTED_CURRENCIES.map((item) => <option key={item} value={item}>{item}</option>)}</select></div><div className="field"><label htmlFor="recurring-category">Category</label><select id="recurring-category" value={category} onChange={(event) => setCategory(event.target.value)}>{EXPENSE_CATEGORIES.map(({ label }) => <option key={label} value={label}>{label}</option>)}</select></div><div className="field"><label htmlFor="recurring-paid-by">Paid by</label><select id="recurring-paid-by" value={paidBy} onChange={(event) => setPaidBy(event.target.value)}>{members.map((member) => <option key={member.uid} value={member.uid}>{member.displayName}</option>)}</select></div></div><fieldset className="participant-field"><legend>Split between</legend><div className="participant-grid">{members.map((member) => <label className="participant-option" key={member.uid}><input type="checkbox" checked={participants.includes(member.uid)} onChange={() => toggleParticipant(member.uid)} /><span className="checkmark">✓</span><UserAvatar profile={member} className="participant-avatar" alt="" /><span>{member.displayName}</span></label>)}</div></fieldset><fieldset className="split-field"><legend>Split method</legend><div className="split-toggle split-toggle--three"><label className={splitType === 'equal' ? 'is-selected' : ''}><input type="radio" name="recurring-split" checked={splitType === 'equal'} onChange={() => setSplitType('equal')} />Equal</label><label className={splitType === 'exact' ? 'is-selected' : ''}><input type="radio" name="recurring-split" checked={splitType === 'exact'} onChange={() => setSplitType('exact')} />Exact amounts</label><label className={splitType === 'percentage' ? 'is-selected' : ''}><input type="radio" name="recurring-split" checked={splitType === 'percentage'} onChange={() => setSplitType('percentage')} />Percentage</label></div><div className="share-list">{participants.map((uid) => { const member = members.find((item) => item.uid === uid) || { uid, displayName: 'Group member' }; return <div className="share-row" key={uid}><span className="share-person"><UserAvatar profile={member} className="participant-avatar" alt="" /><span>{member.displayName}</span></span>{splitType === 'exact' ? <input aria-label={`Exact amount for ${member.displayName}`} value={exactAmounts[uid] || ''} onChange={(event) => { if (/^\d*(\.\d{0,2})?$/.test(event.target.value)) setExactAmounts((current) => ({ ...current, [uid]: event.target.value })); }} /> : splitType === 'percentage' ? <input aria-label={`Percentage for ${member.displayName}`} value={percentages[uid] || ''} onChange={(event) => { if (/^\d*(\.\d{0,2})?$/.test(event.target.value)) setPercentages((current) => ({ ...current, [uid]: event.target.value })); }} /> : <strong>{formatMoney(shares[uid] || 0, currency)}</strong>}</div>; })}</div></fieldset><div className="recurring-schedule-grid"><div className="field"><label htmlFor="recurring-frequency">Frequency</label><select id="recurring-frequency" value={frequency} onChange={(event) => setFrequency(event.target.value)}><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></div><div className="field"><label htmlFor="recurring-end-date">End date</label><select id="recurring-end-date" value={endType} onChange={(event) => setEndType(event.target.value)}><option value="never">Never</option><option value="on_date">On date</option></select>{endType === 'on_date' && <input type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} aria-label="Recurring expense end date" />}</div></div>{error && <div className="auth-message auth-message--error" role="alert">{error}</div>}<div className="modal-actions"><button className="button button--ghost" type="button" onClick={onClose} disabled={saving}>Cancel</button><button className="button button--primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}<span aria-hidden="true">→</span></button></div></form></section></div>;
}

export default RecurringExpenseModal;
