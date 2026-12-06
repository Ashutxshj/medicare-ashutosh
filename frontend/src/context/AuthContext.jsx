import { createContext, useContext, useEffect, useMemo, useState } from 'react';

const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('medicare_user') || 'null'); } catch { return null; }
  });
  const [token, setToken] = useState(() => localStorage.getItem('medicare_token'));
  useEffect(() => {
    const clear = () => { setUser(null); setToken(null); };
    window.addEventListener('medicare:unauthorized', clear);
    return () => window.removeEventListener('medicare:unauthorized', clear);
  }, []);
  const value = useMemo(() => ({
    user, token,
    signIn(data) { localStorage.setItem('medicare_token', data.token); localStorage.setItem('medicare_user', JSON.stringify(data.user)); setToken(data.token); setUser(data.user); },
    updateUser(next) { localStorage.setItem('medicare_user', JSON.stringify(next)); setUser(next); },
    signOut() { localStorage.removeItem('medicare_token'); localStorage.removeItem('medicare_user'); setToken(null); setUser(null); },
  }), [user, token]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
