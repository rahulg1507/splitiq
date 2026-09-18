import { formatMoney } from '../utils/expenseCalculations';
import { getCategoryMeta } from '../utils/categories';

function formatDate(value) {
  if (!value) return 'No future date';
  const date = new Date(`${value}T12:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function RecurringExpenseCard({ template, members, canManage, onEdit, onPause, onResume, onStop }) {
  const payer = members.find((member) => member.uid === template.paidBy);
  const stopped = template.stopped === true;
  const status = stopped ? 'Stopped' : template.active ? 'Active' : 'Paused';
  return <article className={`recurring-card recurring-card--${status.toLowerCase()}`}><div className="recurring-card__icon" aria-hidden="true">{getCategoryMeta(template.category).icon}</div><div className="recurring-card__main"><div className="recurring-card__heading"><div><h3>{template.description}</h3><p>{formatMoney(template.amountMinor, template.currency)} · {template.frequency?.replace('_', ' ')}</p></div><span className="recurring-status">{status}</span></div><p className="recurring-card__details">Paid by {payer?.displayName || 'Group member'} · Next {formatDate(template.nextOccurrenceDate)}</p></div>{canManage && <div className="recurring-card__actions"><button className="text-link-button" type="button" onClick={() => onEdit(template)}>Edit</button>{!stopped && (template.active ? <button className="text-link-button" type="button" onClick={() => onPause(template)}>Pause</button> : <button className="text-link-button" type="button" onClick={() => onResume(template)}>Resume</button>)}{!stopped && <button className="text-link-button recurring-stop" type="button" onClick={() => onStop(template)}>Stop</button>}</div>}</article>;
}

export default RecurringExpenseCard;
