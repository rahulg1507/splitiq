import { deriveDisplayName, getInitials, profileFallback } from './identity';

test('derives a readable temporary name without exposing the full email', () => {
  expect(deriveDisplayName({ email: 'rahul.ganesh42@example.com' })).toBe('Rahul Ganesh');
});

test('prefers the authenticated display name', () => {
  expect(deriveDisplayName({ displayName: 'Aayan Pandey', email: 'aayan@example.com' })).toBe('Aayan Pandey');
});

test('creates initials from first and last names', () => {
  expect(getInitials('Rahul Ganesh')).toBe('RG');
  expect(getInitials('Rahul')).toBe('R');
});

test('uses a safe fallback profile for missing member documents', () => {
  expect(profileFallback('uid-123')).toEqual({ uid: 'uid-123', displayName: 'Group member', photoURL: null });
});
