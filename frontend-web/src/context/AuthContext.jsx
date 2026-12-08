import { createContext, useContext, useState, useEffect } from 'react';
import { PROVIDER_TOKEN_KEY, PROVIDER_ROLE_KEY, restoreProviderSession } from '../utils/providerSession';
import {
  loginProvider,
  registerProvider,
  getProviderMe,
  logoutSession,
} from '../utils/api';

const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = restoreProviderSession(localStorage);

    if (!token) {
      setLoading(false);
      return;
    }

    getProviderMe()
      .then((res) => {
        setUser(res.data);
        setRole('medical');
      })
      .catch(() => {
        localStorage.removeItem(PROVIDER_TOKEN_KEY);
        localStorage.removeItem(PROVIDER_ROLE_KEY);
      })
      .finally(() => setLoading(false));
  }, []);

  const applyAuth = (res) => {
    localStorage.setItem(PROVIDER_TOKEN_KEY, res.data.access_token);
    localStorage.setItem(PROVIDER_ROLE_KEY, res.data.role);
    setUser(res.data.user);
    setRole(res.data.role);
    return res.data;
  };

  const login = async (email, password) => {
    const res = await loginProvider({ email, password });
    return applyAuth(res);
  };

  // Registration no longer signs in: the provider must verify their email first.
  const register = async (full_name, email, password) => {
    const res = await registerProvider({ full_name, email, password });
    return res.data;
  };

  const logout = async () => {
    // Record the sign-out in the audit trail while the token is still valid; never block on it.
    await logoutSession().catch(() => {});
    try {
      localStorage.removeItem(PROVIDER_TOKEN_KEY);
      localStorage.removeItem(PROVIDER_ROLE_KEY);
      // Retire the old provider keys so a refresh cannot revive a logged-out session.
      // A mobile patient session under the legacy keys must remain untouched.
      if (localStorage.getItem('role') === 'medical') {
        localStorage.removeItem('token');
        localStorage.removeItem('role');
      }
    } catch (err) {
      console.error('Logout storage error:', err);
      setUser(null);
      setRole(null);
      return {
        success: false,
        message: 'Could not clear browser storage. You have been signed out on this page.',
      };
    }
    setUser(null);
    setRole(null);
    return { success: true };
  };

  return (
    <AuthContext.Provider value={{ user, role, login, register, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
