import { useEffect, useState } from 'react';
import { getToken, refreshCurrentUser } from '../api/auth';
import { expireSession, ABSOLUTE_EXPIRED_CODE, SESSION_EXPIRED_EVENT, SESSION_UPDATED_EVENT } from '../utils/session';

export function useVerifiedSession({ pathname, navigate }) {
  const token = getToken();
  const [session, setSession] = useState({ loading: Boolean(getToken()), user: null, error: '' });
  const [revision, setRevision] = useState(0);
  const refreshSession = () => setRevision(value => value + 1);
  const loading = session.loading || session.path !== pathname
    || session.revision !== revision || session.token !== token;
  // Rechecking a verified route keeps its work mounted while interaction is blocked.
  const pageVerified = Boolean(session.user && session.path === pathname);
  const verificationBlocked = pageVerified && (loading || Boolean(session.error));

  useEffect(() => {
    const onExpired = () => navigate('/login', { replace: true, state: { sessionExpired: true } });
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [navigate]);

  useEffect(() => {
    const onUpdated = event => {
      const user = event.detail;
      setSession(previous => ({ path: pathname, revision, token: user.token,
        loading: previous.token !== user.token || previous.loading, user, error: '' }));
    };
    const onStorage = event => {
      if (event.key !== 'token') return;
      if (!getToken()) {
        navigate('/login', { replace: true, state: { sessionExpired: true } });
        return;
      }
      // Same-account renewal in another tab preserves this tab's mounted work.
      let user;
      try { user = JSON.parse(localStorage.getItem('currentUser') || 'null'); }
      catch { user = null; }
      if (user && user.user_id === session.user?.user_id) {
        window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT, { detail: { ...user, token: getToken() } }));
      } else navigate('/login', { replace: true });
    };
    window.addEventListener(SESSION_UPDATED_EVENT, onUpdated);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(SESSION_UPDATED_EVENT, onUpdated);
      window.removeEventListener('storage', onStorage);
    };
  }, [pathname, revision, session.user?.user_id, navigate]);

  useEffect(() => {
    if (!token) return undefined;
    const controller = new AbortController();
    const checkedSession = { path: pathname, revision, token };
    refreshCurrentUser(controller.signal).then(user => {
      if (!controller.signal.aborted) setSession({ ...checkedSession, loading: false, user, error: '' });
    }).catch(error => {
      if (controller.signal.aborted || error.code === ABSOLUTE_EXPIRED_CODE) return;
      if (error.status === 401) expireSession(token);
      else setSession(previous => ({ ...checkedSession, loading: false, error: error.message,
        user: previous.path === checkedSession.path ? previous.user : null }));
    });
    return () => controller.abort();
  }, [pathname, revision, navigate, token]);

  return { token, session, loading, pageVerified, verificationBlocked, refreshSession };
}
