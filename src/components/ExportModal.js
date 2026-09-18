import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { downloadCsv, safeFilenamePart } from '../utils/csv';
import { buildBalanceExportRows, buildCsvFile, buildExpenseExportRows, buildSettlementExportRows } from '../utils/report';
import '../export.css';

const EXPORT_OPTIONS = [
  { value: 'expenses', label: 'Expenses CSV', description: 'A spreadsheet of the group’s recorded expenses, participants, split methods, and recurring status.' },
  { value: 'settlements', label: 'Settlements CSV', description: 'Recorded settlement history only. Suggested payments are not included as completed payments.' },
  { value: 'balances', label: 'Balances CSV', description: 'Current balances by member and currency, calculated after recorded settlements.' },
  { value: 'report', label: 'Group report', description: 'A print-friendly summary with balances, suggested payments, categories, expenses, and settlement history.' },
];

function localDateKey() {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function ExportModal({ group, expenses = [], settlements = [], members = [], recurringTemplates = [], onClose, onNotice }) {
  const navigate = useNavigate();
  const [selected, setSelected] = useState('expenses');
  const [error, setError] = useState('');
  const selectedOption = EXPORT_OPTIONS.find((option) => option.value === selected);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleExport = () => {
    try {
      const groupPart = safeFilenamePart(group.name);
      const datePart = localDateKey();
      if (selected === 'report') {
        onClose();
        navigate(`/groups/${group.id}/report`);
        return;
      }

      const builders = {
        expenses: () => buildExpenseExportRows(expenses, members, recurringTemplates),
        settlements: () => buildSettlementExportRows(settlements, members),
        balances: () => buildBalanceExportRows(expenses, settlements, members),
      };
      const exportData = builders[selected]();
      downloadCsv(`splitiq-${groupPart}-${selected}-${datePart}.csv`, buildCsvFile(exportData));
      onClose();
      onNotice(`${selectedOption.label} downloaded.`);
    } catch (exportError) {
      console.error('[SplitIQ] Failed to create export:', exportError);
      setError('We could not create this export. Please try again.');
    }
  };

  return <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="create-modal export-modal" role="dialog" aria-modal="true" aria-labelledby="export-title"><div className="modal-heading"><div><p className="eyebrow eyebrow--dark">GROUP EXPORTS</p><h2 id="export-title">Export {group.name}</h2><p>Everything is generated locally from data you can already access.</p></div><button className="modal-close" type="button" aria-label="Close export dialog" onClick={onClose}>×</button></div><fieldset className="export-options"><legend>Choose an export</legend>{EXPORT_OPTIONS.map((option) => <label className={`export-option${selected === option.value ? ' is-selected' : ''}`} key={option.value}><input type="radio" name="export-type" value={option.value} checked={selected === option.value} onChange={() => { setSelected(option.value); setError(''); }} /><span><strong>{option.label}</strong><small>{option.description}</small></span></label>)}</fieldset>{error && <div className="auth-message auth-message--error" role="alert">{error}</div>}<div className="export-privacy-note">All group data is exported; analytics date and currency filters are not applied. No UIDs, passwords, tokens, or data uploads are included. Currencies remain separate.</div><div className="modal-actions"><button className="button button--ghost" type="button" onClick={onClose}>Cancel</button><button className="button button--primary" type="button" onClick={handleExport}>{selected === 'report' ? 'Open report' : `Download ${selectedOption.label}`}<span aria-hidden="true">→</span></button></div></section></div>;
}

export default ExportModal;
