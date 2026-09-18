import { escapeCsvValue, rowsToCsv, safeFilenamePart } from './csv';

describe('CSV utilities', () => {
  test('escapes commas, quotes, line breaks, Unicode, and empty values', () => {
    expect(escapeCsvValue('John, Jr.')).toBe('"John, Jr."');
    expect(escapeCsvValue('He said "hello"')).toBe('"He said ""hello"""');
    expect(escapeCsvValue('Line 1\nLine 2')).toBe('"Line 1\nLine 2"');
    expect(escapeCsvValue('Rahul Ganesh')).toBe('Rahul Ganesh');
    expect(escapeCsvValue('')).toBe('');
    expect(escapeCsvValue(null)).toBe('');
  });

  test('creates a CRLF CSV with headers and rows', () => {
    expect(rowsToCsv(['Name', 'Amount'], [['Dinner, SG', '90.00']])).toBe('Name,Amount\r\n"Dinner, SG",90.00\r\n');
  });

  test('sanitizes filename parts', () => {
    expect(safeFilenamePart('../Weekend in SG!')).toBe('weekend-in-sg');
  });
});
