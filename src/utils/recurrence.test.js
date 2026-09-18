import { getDateForTimestamp, getDueOccurrences, getNextOccurrence, getOccurrenceId } from './recurrence';

test('calculates weekly, monthly, and yearly occurrences using local calendar dates', () => {
  expect(getNextOccurrence('2026-09-18', 'weekly', '2026-09-18')).toBe('2026-09-25');
  expect(getNextOccurrence('2026-09-18', 'monthly', '2026-09-18')).toBe('2026-10-18');
  expect(getNextOccurrence('2026-09-18', 'yearly', '2026-09-18')).toBe('2027-09-18');
});

test('uses the last valid day for short months while preserving the anchor day', () => {
  expect(getNextOccurrence('2027-01-31', 'monthly', '2027-01-31')).toBe('2027-02-28');
  expect(getNextOccurrence('2027-02-28', 'monthly', '2027-01-31')).toBe('2027-03-31');
  expect(getNextOccurrence('2028-02-29', 'yearly', '2028-02-29')).toBe('2029-02-28');
  expect(getNextOccurrence('2029-02-28', 'yearly', '2028-02-29')).toBe('2030-02-28');
});

test('returns only due occurrences and caps old backlog deterministically', () => {
  const template = { active: true, frequency: 'weekly', startDate: '2026-09-01', nextOccurrenceDate: '2026-09-15' };
  expect(getDueOccurrences(template, '2026-09-30')).toEqual(['2026-09-15', '2026-09-22', '2026-09-29']);
  expect(getDueOccurrences({ ...template, nextOccurrenceDate: '2026-01-01' }, '2026-12-31', 2)).toHaveLength(2);
  expect(getDueOccurrences({ ...template, active: false }, '2026-09-30')).toEqual([]);
});

test('creates stable occurrence IDs and local timestamps', () => {
  expect(getOccurrenceId('recurring-a', '2026-10-01')).toBe('recurring-a_2026-10-01');
  expect(getDateForTimestamp('2026-09-18').getHours()).toBe(12);
});
