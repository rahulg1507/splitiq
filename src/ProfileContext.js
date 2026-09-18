import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { onSnapshot } from 'firebase/firestore';
import { auth } from './firebase/config';
import { ensureUserProfile, getProfileRefs } from './services/profileService';

const ProfileContext = createContext(null);

export function ProfileProvider({ children }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    let generation = 0;
    let unsubscribeProfile = () => {};

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      const currentGeneration = ++generation;
      unsubscribeProfile();
      unsubscribeProfile = () => {};
      setProfile(null);
      setError('');
      if (!user) {
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        await ensureUserProfile(user);
        if (!active || currentGeneration !== generation) return;
        const { privateRef } = getProfileRefs(user.uid);
        unsubscribeProfile = onSnapshot(privateRef, (snapshot) => {
          if (!active || currentGeneration !== generation) return;
          if (!snapshot.exists()) {
            setError('Your profile is temporarily unavailable.');
            setLoading(false);
            return;
          }
          setProfile({ uid: user.uid, ...snapshot.data() });
          setLoading(false);
        }, (snapshotError) => {
          console.error('[SplitIQ] Failed to listen to the signed-in profile:', snapshotError);
          if (!active || currentGeneration !== generation) return;
          setError('We could not load your profile. Some identity details may be limited.');
          setProfile({ uid: user.uid, displayName: user.displayName || 'SplitIQ member', email: user.email || '', photoURL: user.photoURL || null });
          setLoading(false);
        });
      } catch (profileError) {
        console.error('[SplitIQ] Failed to ensure the signed-in profile:', profileError);
        if (!active || currentGeneration !== generation) return;
        setError('We could not sync your profile right now. You can still use your groups.');
        setProfile({ uid: user.uid, displayName: user.displayName || 'SplitIQ member', email: user.email || '', photoURL: user.photoURL || null });
        setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribeAuth();
      unsubscribeProfile();
    };
  }, []);

  return <ProfileContext.Provider value={{ profile, loading, error }}>{children}</ProfileContext.Provider>;
}

export function useProfile() {
  const context = useContext(ProfileContext);
  if (!context) throw new Error('useProfile must be used inside ProfileProvider');
  return context;
}
