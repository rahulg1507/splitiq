export const EXPENSE_CATEGORIES = [
  { id: 'food-dining', label: 'Food & Dining', icon: '♨', legacy: ['Food', 'Food & Dining'] },
  { id: 'transport', label: 'Transport', icon: '↗', legacy: ['Transport'] },
  { id: 'accommodation', label: 'Accommodation', icon: '⌂', legacy: ['Accommodation'] },
  { id: 'shopping', label: 'Shopping', icon: '◇', legacy: ['Shopping'] },
  { id: 'entertainment', label: 'Entertainment', icon: '✦', legacy: ['Entertainment'] },
  { id: 'bills-utilities', label: 'Bills & Utilities', icon: '▣', legacy: ['Bills & Utilities'] },
  { id: 'groceries', label: 'Groceries', icon: '▤', legacy: ['Groceries'] },
  { id: 'travel', label: 'Travel', icon: '✈', legacy: ['Travel'] },
  { id: 'health', label: 'Health', icon: '＋', legacy: ['Health'] },
  { id: 'education', label: 'Education', icon: '▥', legacy: ['Education'] },
  { id: 'other', label: 'Other', icon: '◌', legacy: ['Other'] },
];

const categoryLookup = EXPENSE_CATEGORIES.reduce((lookup, category) => {
  category.legacy.forEach((value) => { lookup[value.trim().toLowerCase()] = category; });
  return lookup;
}, {});

export function normalizeCategory(value) {
  return categoryLookup[String(value || '').trim().toLowerCase()]?.label || 'Other';
}

export function getCategoryMeta(value) {
  const label = normalizeCategory(value);
  return EXPENSE_CATEGORIES.find((category) => category.label === label) || EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
}
