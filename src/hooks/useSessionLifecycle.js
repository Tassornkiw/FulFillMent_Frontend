import { useEffect, useRef, useState } from 'react';
import { getToken, getCurrentUser, logout, expireInactiveSession, recordActivity, reauthenticate } from '../api/auth';
import { formatSessionDuration } from '../utils/sessionPresentation';
import {
  ABSOLUTE_EXPIRED_CODE, getSessionTiming, requiresReauthentication,
  SESSION_EXPIRED_EVENT, SESSION_REAUTH_EVENT, SESSION_TIMING_EVENT,
} from '../utils/session';

const ACTIVITY_INTERVAL = 60_000;
const inputEvents = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
function savedActivity(token) {
  try {
    const activity = JSON.parse(localStorage.getItem('sessionActivity'));
    return activity?.token === token && Number.isFinite(activity.at) ? activity.at : null;
  } catch { return null; }
}
function idleDeadline(timing, token) {
  const activity = savedActivity(token);
  const localDeadline = activity === null ? timing.idle : activity + timing.offset + timing.idleTimeout;
  // Local input alone cannot renew a deadline the server has not acknowledged.
  return Math.min(localDeadline, timing.idle);
}

export function useSessionLifecycle(token) {
  const [notice, setNotice] = useState(null);
  const [remaining, setRemaining] = useState(0);
  const [idleRemaining, setIdleRemaining] = useState(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const dismissedAbsolute = useRef(null);
  const noticeRef = useRef(null);

  useEffect(() => { noticeRef.current = notice; }, [notice]);

  useEffect(() => {
    let lastSent = -Infinity;
    let pending = false;
    let inFlight = false;
    let stopped = false;
    const sendActivity = async () => {
      if (inFlight || getToken() !== token || requiresReauthentication(token)) return;
      inFlight = true;
      pending = false;
      lastSent = Date.now();
      try {
        await recordActivity();
        if (!stopped && noticeRef.current?.type !== 'absolute') setError('');
      }
      catch (failure) {
        if (!stopped && failure.status !== 401 && failure.name !== 'AbortError') {
          setError(failure.message);
        }
      } finally { inFlight = false; }
    };
    const evaluate = () => {
      if (stopped || getToken() !== token) return;
      const timing = getSessionTiming();
      if (!timing) return;
      const now = Date.now() + timing.offset;
      const idleLeft = idleDeadline(timing, token) - now;
      if (idleLeft <= 0) {
        expireInactiveSession(token);
        return;
      }
      const absoluteLeft = timing.absolute - now;
      const required = requiresReauthentication(token);
      setIdleRemaining(idleLeft <= timing.idleWarning ? Math.ceil(idleLeft / 1000) : null);
      if (required || (absoluteLeft <= timing.absoluteWarning && dismissedAbsolute.current !== timing.absolute)) {
        setNotice(previous => previous?.type === 'absolute' && previous.required === required
          ? previous : { type: 'absolute', required });
        setRemaining(Math.ceil(Math.max(absoluteLeft, 0) / 60_000));
      } else if (idleLeft <= timing.idleWarning) {
        setNotice(previous => previous?.type === 'idle' ? previous : { type: 'idle' });
        setRemaining(Math.ceil(idleLeft / 1000));
      } else if (noticeRef.current) setNotice(null);
      if (pending && Date.now() - lastSent >= ACTIVITY_INTERVAL && !required) void sendActivity();
    };
    const onInput = () => {
      if (document.visibilityState === 'hidden' || getToken() !== token) return;
      const timing = getSessionTiming();
      if (!timing) return;
      // A click after suspension must not revive a session that already timed out.
      if (idleDeadline(timing, token) <= Date.now() + timing.offset) { evaluate(); return; }
      if (noticeRef.current?.type === 'idle') return;
      localStorage.setItem('sessionActivity', JSON.stringify({ token, at: Date.now() }));
      pending = true;
      evaluate();
    };
    const onStorage = event => {
      if (event.key === 'token') { setPassword(''); setError(''); }
      if (event.key === 'sessionActivity' || event.key === 'sessionInfo' || event.key === 'reauthenticationToken') evaluate();
    };
    inputEvents.forEach(event => document.addEventListener(event, onInput, { passive: true }));
    document.addEventListener('visibilitychange', evaluate);
    window.addEventListener('focus', evaluate);
    window.addEventListener('storage', onStorage);
    window.addEventListener(SESSION_TIMING_EVENT, evaluate);
    window.addEventListener(SESSION_REAUTH_EVENT, evaluate);
    const timer = window.setInterval(evaluate, 1000);
    evaluate();
    return () => {
      stopped = true;
      window.clearInterval(timer);
      inputEvents.forEach(event => document.removeEventListener(event, onInput));
      document.removeEventListener('visibilitychange', evaluate);
      window.removeEventListener('focus', evaluate);
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(SESSION_TIMING_EVENT, evaluate);
      window.removeEventListener(SESSION_REAUTH_EVENT, evaluate);
    };
  }, [token]);

  const continueSession = async () => {
    if (busy || !notice) return;
    setBusy(true); setError('');
    try {
      if (notice.type === 'absolute') await reauthenticate(password);
      else {
        const timing = getSessionTiming();
        if (!timing || idleDeadline(timing, token) <= Date.now() + timing.offset) { expireInactiveSession(token); return; }
        localStorage.setItem('sessionActivity', JSON.stringify({ token, at: Date.now() }));
        await recordActivity();
      }
      setPassword(''); setNotice(null);
    } catch (failure) {
      if (failure.name !== 'AbortError' && failure.code !== ABSOLUTE_EXPIRED_CODE) setError(failure.message);
    } finally { setBusy(false); }
  };

  const dismissNotice = () => {
    if (notice?.type !== 'absolute' || notice.required || busy) return;
    dismissedAbsolute.current = getSessionTiming()?.absolute;
    setNotice(null);
    setPassword('');
    setError('');
  };

  const endSession = () => {
    logout();
    window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
  };

  const timing = getSessionTiming();
  return {
    notice, remaining, idleRemaining, password, setPassword, error, busy,
    idleDuration: formatSessionDuration(timing?.idleTimeout / 1000),
    absoluteDuration: formatSessionDuration(timing?.absoluteTimeout / 1000),
    username: notice?.type === 'absolute' ? getCurrentUser()?.username : undefined,
    continueSession, dismissNotice, endSession,
  };
}
