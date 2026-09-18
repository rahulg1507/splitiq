import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { deriveDisplayName } from '../utils/identity';

function profileRefs(uid) {
  return {
    privateRef: doc(db, 'users', uid),
    publicRef: doc(db, 'publicProfiles', uid),
  };
}

export async function ensureUserProfile(user) {
  if (!user?.uid) throw new Error('A signed-in user is required to create a profile.');

  const { privateRef, publicRef } = profileRefs(user.uid);
  const existingSnapshot = await getDoc(privateRef);
  const existing = existingSnapshot.exists() ? existingSnapshot.data() : {};
  const displayName = existing.displayName?.trim() || deriveDisplayName(user);
  const privateProfile = {
    uid: user.uid,
    displayName,
    email: user.email || existing.email || '',
    photoURL: user.photoURL || existing.photoURL || null,
    updatedAt: serverTimestamp(),
  };
  if (!existingSnapshot.exists() || !existing.createdAt) privateProfile.createdAt = serverTimestamp();
  await setDoc(privateRef, privateProfile, { merge: true });
  await setDoc(publicRef, {
    uid: user.uid,
    displayName,
    photoURL: user.photoURL || existing.photoURL || null,
    updatedAt: serverTimestamp(),
  }, { merge: true });
  return { ...existing, ...privateProfile, displayName };
}

export async function updateUserProfile(user, displayName) {
  if (!user?.uid) throw new Error('A signed-in user is required to update a profile.');
  const { privateRef, publicRef } = profileRefs(user.uid);
  const fields = {
    uid: user.uid,
    displayName,
    email: user.email || '',
    photoURL: user.photoURL || null,
    updatedAt: serverTimestamp(),
  };
  await setDoc(privateRef, fields, { merge: true });
  await setDoc(publicRef, {
    uid: user.uid,
    displayName,
    photoURL: user.photoURL || null,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export function getProfileRefs(uid) {
  return profileRefs(uid);
}
