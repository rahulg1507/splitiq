import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { auth } from '../firebase/config';
import '../auth.css';

const firebaseErrorMessages = {
  'auth/email-already-in-use': 'An account already exists with this email. Try signing in instead.',
  'auth/invalid-credential': 'The email or password is incorrect. Please try again.',
  'auth/invalid-email': 'Enter a valid email address.',
  'auth/weak-password': 'Use a stronger password with at least six characters.',
  'auth/user-disabled': 'This account has been disabled. Please contact support.',
  'auth/too-many-requests': 'Too many attempts. Please wait a moment and try again later.',
  'auth/popup-closed-by-user': 'The Google sign-in window was closed before completion.',
  'auth/popup-blocked': 'Your browser blocked the sign-in popup. Allow popups and try again.',
  'auth/invalid-phone-number': 'Enter a valid international phone number in E.164 format, such as +6593951581.',
  'auth/operation-not-allowed': 'Phone authentication is not enabled for this Firebase project. Enable it in Firebase Console.',
  'auth/captcha-check-failed': 'The security check failed. Complete reCAPTCHA again and retry.',
  'auth/invalid-verification-code': 'That code is not correct. Check the SMS and try again.',
  'auth/code-expired': 'That code expired. Request a new verification code.',
  'auth/unauthorized-domain': 'This domain is not authorized for phone authentication. Test real SMS on an authorized deployed domain; localhost may not support it.',
  'auth/quota-exceeded': 'SMS sending is temporarily unavailable. Please try again later.',
};

function readableError(error) {
  return firebaseErrorMessages[error?.code] || 'Something went wrong. Please try again.';
}

function normalizePhoneNumber(value) {
  return value.replace(/[\s()-]/g, '');
}

function isE164PhoneNumber(value) {
  return /^\+[1-9]\d{7,14}$/.test(value);
}

function Login({ user, authLoading }) {
  const navigate = useNavigate();
  const [mode, setMode] = useState('signin');
  const [method, setMethod] = useState('email');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [verificationCode, setVerificationCode] = useState('');
  const [phoneStep, setPhoneStep] = useState('phone');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [recaptchaVersion, setRecaptchaVersion] = useState(0);
  const recaptchaVerifierRef = useRef(null);
  const confirmationResultRef = useRef(null);

  useEffect(() => {
    if (!authLoading && user) navigate('/dashboard', { replace: true });
  }, [authLoading, navigate, user]);

  const clearRecaptcha = useCallback(() => {
    if (recaptchaVerifierRef.current) {
      recaptchaVerifierRef.current.clear();
      recaptchaVerifierRef.current = null;
    }
  }, []);

  const recreateRecaptcha = useCallback(() => {
    clearRecaptcha();
    setRecaptchaVersion((version) => version + 1);
  }, [clearRecaptcha]);

  useEffect(() => {
    if (method !== 'phone') return undefined;

    const container = document.getElementById('recaptcha-container');
    if (!container) return undefined;

    let disposed = false;
    const setupRecaptcha = async () => {
      clearRecaptcha();
      try {
        const verifier = new RecaptchaVerifier(auth, container, {
          size: 'normal',
          callback: () => setError(''),
          'expired-callback': () => {
            setError('The reCAPTCHA expired. Complete the security check again.');
            if (!disposed) {
              setPhoneStep('phone');
              recreateRecaptcha();
            }
          },
        });
        recaptchaVerifierRef.current = verifier;
        await verifier.render();
      } catch (recaptchaError) {
        if (!disposed) setError('Unable to load the security check. Refresh the page and try again.');
      }
    };

    setupRecaptcha();
    return () => {
      disposed = true;
      clearRecaptcha();
    };
  }, [clearRecaptcha, method, recaptchaVersion, recreateRecaptcha]);

  const clearMessages = () => {
    setError('');
    setNotice('');
  };

  const resetPhoneFlow = ({ keepNumber = true } = {}) => {
    confirmationResultRef.current = null;
    setVerificationCode('');
    setPhoneStep('phone');
    if (!keepNumber) setPhoneNumber('');
    recreateRecaptcha();
  };

  const changeMethod = (nextMethod) => {
    clearMessages();
    confirmationResultRef.current = null;
    clearRecaptcha();
    setPhoneStep('phone');
    setMethod(nextMethod);
  };

  const changeMode = (nextMode) => {
    clearMessages();
    setMode(nextMode);
  };

  const handleEmailSubmit = async (event) => {
    event.preventDefault();
    clearMessages();
    if (!email.trim() || !password) {
      setError('Enter your email and password to continue.');
      return;
    }
    if (mode === 'signup' && !displayName.trim()) {
      setError('Enter your name so your group knows who you are.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateProfile(result.user, { displayName: displayName.trim() });
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
      navigate('/dashboard', { replace: true });
    } catch (authError) {
      setError(readableError(authError));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    clearMessages();
    setLoading(true);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
      navigate('/dashboard', { replace: true });
    } catch (authError) {
      setError(readableError(authError));
    } finally {
      setLoading(false);
    }
  };

  const getRecaptcha = () => {
    if (!recaptchaVerifierRef.current) {
      setError('Complete the reCAPTCHA before requesting an SMS code.');
      return null;
    }
    return recaptchaVerifierRef.current;
  };

  const getNormalizedPhone = () => {
    const normalizedPhone = normalizePhoneNumber(phoneNumber.trim());
    if (!isE164PhoneNumber(normalizedPhone)) {
      setError('Enter a valid international phone number in E.164 format, such as +6593951581.');
      return null;
    }
    return normalizedPhone;
  };

  const handlePhoneSubmit = async (event) => {
    event.preventDefault();
    clearMessages();
    const normalizedPhone = getNormalizedPhone();
    if (!normalizedPhone) return;
    const verifier = getRecaptcha();
    if (!verifier) return;

    setLoading(true);
    try {
      confirmationResultRef.current = await signInWithPhoneNumber(auth, normalizedPhone, verifier);
      setPhoneNumber(normalizedPhone);
      setPhoneStep('code');
      setNotice(`A six-digit code was sent to ${normalizedPhone}.`);
    } catch (authError) {
      setError(readableError(authError));
      recreateRecaptcha();
    } finally {
      setLoading(false);
    }
  };

  const handleCodeSubmit = async (event) => {
    event.preventDefault();
    clearMessages();
    if (!/^\d{6}$/.test(verificationCode)) {
      setError('Enter the six-digit verification code from your SMS.');
      return;
    }
    if (!confirmationResultRef.current) {
      setError('Your verification session expired. Request a new code.');
      resetPhoneFlow();
      return;
    }

    setLoading(true);
    try {
      await confirmationResultRef.current.confirm(verificationCode);
      clearRecaptcha();
      confirmationResultRef.current = null;
      navigate('/dashboard', { replace: true });
    } catch (authError) {
      setError(readableError(authError));
      resetPhoneFlow();
    } finally {
      setLoading(false);
    }
  };

  const resendCode = async () => {
    clearMessages();
    const normalizedPhone = getNormalizedPhone();
    if (!normalizedPhone) return;
    const verifier = getRecaptcha();
    if (!verifier) return;

    setLoading(true);
    try {
      confirmationResultRef.current = await signInWithPhoneNumber(auth, normalizedPhone, verifier);
      setNotice(`A new code was sent to ${normalizedPhone}.`);
    } catch (authError) {
      setError(readableError(authError));
      resetPhoneFlow();
    } finally {
      setLoading(false);
    }
  };

  const changePhoneNumber = () => {
    clearMessages();
    resetPhoneFlow({ keepNumber: false });
  };

  const handleForgotPassword = async () => {
    clearMessages();
    if (!email.trim()) {
      setError('Enter your email address first, then choose forgot password.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('Password reset instructions have been sent to your email.');
    } catch (authError) {
      setError(readableError(authError));
    } finally {
      setLoading(false);
    }
  };

  if (authLoading || user) return <main className="route-loading" aria-live="polite">Checking your session…</main>;

  return (
    <main className="auth-page">
      <section className="auth-brand-panel" aria-label="About SplitIQ">
        <Link className="auth-brand" to="/"><span className="brand-mark" aria-hidden="true">ϟ</span>SplitIQ</Link>
        <div className="auth-brand-copy"><p className="eyebrow">WELCOME TO SIMPLER SPENDING</p><h1>Keep the group<br /><em>together.</em></h1><p>Track shared expenses, settle balances, and keep every plan moving forward.</p></div>
        <div className="auth-brand-stat"><span>✦</span><div><strong>Spend less time settling up.</strong><small>More time enjoying the moment.</small></div></div>
      </section>
      <section className="auth-form-panel"><div className="auth-form-wrap">
        <div className="auth-mobile-brand"><Link className="auth-brand" to="/"><span className="brand-mark" aria-hidden="true">ϟ</span>SplitIQ</Link></div>
        <div className="auth-heading"><p className="eyebrow eyebrow--dark">YOUR MONEY, IN SYNC</p><h2>{mode === 'signin' ? 'Welcome back.' : 'Create your account.'}</h2><p>{mode === 'signin' ? 'Sign in to pick up where you left off.' : 'Start making shared spending feel easy.'}</p></div>
        <div className="auth-tabs" role="tablist" aria-label="Account access"><button type="button" className={mode === 'signin' ? 'is-active' : ''} onClick={() => changeMode('signin')} role="tab" aria-selected={mode === 'signin'}>Sign In</button><button type="button" className={mode === 'signup' ? 'is-active' : ''} onClick={() => changeMode('signup')} role="tab" aria-selected={mode === 'signup'}>Sign Up</button></div>
        <div className="method-picker" role="group" aria-label="Sign-in method"><button className={method === 'email' ? 'is-active' : ''} onClick={() => changeMethod('email')} type="button"><span aria-hidden="true">@</span>Email</button><button className={method === 'google' ? 'is-active' : ''} onClick={() => changeMethod('google')} type="button"><span aria-hidden="true">G</span>Google</button><button className={method === 'phone' ? 'is-active' : ''} onClick={() => changeMethod('phone')} type="button"><span aria-hidden="true">⌕</span>Phone</button></div>
        {error && <div className="auth-message auth-message--error" role="alert">{error}</div>}
        {notice && <div className="auth-message auth-message--notice" role="status">{notice}</div>}
        {method === 'google' && <div className="social-method"><p>Use your Google account to securely continue to SplitIQ.</p><button className="google-button" type="button" onClick={handleGoogleSignIn} disabled={loading}><span className="google-icon" aria-hidden="true">G</span>{loading ? 'Connecting…' : 'Continue with Google'}</button></div>}
        {method === 'email' && <form className="auth-form" onSubmit={handleEmailSubmit} noValidate>{mode === 'signup' && <div className="field"><label htmlFor="display-name">Display name</label><input id="display-name" type="text" autoComplete="name" value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="How should we call you?" /></div>}<div className="field"><label htmlFor="email">Email address</label><input id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></div><div className="field"><div className="field-label-row"><label htmlFor="password">Password</label>{mode === 'signin' && <button className="forgot-button" type="button" onClick={handleForgotPassword} disabled={loading}>Forgot password?</button>}</div><input id="password" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" /></div><button className="button button--primary auth-submit" type="submit" disabled={loading}>{loading ? 'Please wait…' : mode === 'signin' ? 'Sign in to SplitIQ' : 'Create my account'}<span aria-hidden="true">→</span></button></form>}
        {method === 'phone' && <div className="phone-method"><div id="recaptcha-container" className={`recaptcha-container${phoneStep === 'code' ? ' recaptcha-container--hidden' : ''}`}></div>{phoneStep === 'phone' ? <form className="auth-form" onSubmit={handlePhoneSubmit} noValidate><div className="field"><label htmlFor="phone-number">Phone number</label><input id="phone-number" type="tel" autoComplete="tel" value={phoneNumber} onChange={(event) => setPhoneNumber(event.target.value)} placeholder="+6593951581" /><small className="field-help">Use international E.164 format. SMS rates may apply.</small></div><button className="button button--primary auth-submit" type="submit" disabled={loading}>{loading ? 'Sending code…' : 'Send verification code'}<span aria-hidden="true">→</span></button></form> : <form className="auth-form" onSubmit={handleCodeSubmit} noValidate><div className="field"><label htmlFor="verification-code">Six-digit verification code</label><input id="verification-code" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength="6" value={verificationCode} onChange={(event) => setVerificationCode(event.target.value.replace(/\D/g, ''))} placeholder="000000" /></div><button className="button button--primary auth-submit" type="submit" disabled={loading}>{loading ? 'Verifying…' : 'Verify code'}<span aria-hidden="true">→</span></button><div className="phone-actions"><button type="button" onClick={resendCode} disabled={loading}>Resend code</button><button type="button" onClick={changePhoneNumber} disabled={loading}>Change phone number</button></div></form>}</div>}
        <p className="auth-footer-copy">By continuing, you agree to SplitIQ’s <a href="mailto:hello@splitiq.app">terms and privacy policy.</a></p>
      </div></section>
    </main>
  );
}

export default Login;
