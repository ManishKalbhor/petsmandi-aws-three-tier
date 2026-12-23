import { createContext, useCallback, useEffect, useState } from 'react';
import axios from 'axios';

export const AuthContext = createContext();

function readStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('user')) || null;
  } catch {
    return null;
  }
}

function readStoredToken() {
  try {
    return localStorage.getItem('token') || '';
  } catch {
    return '';
  }
}

// Set the header immediately so the very first requests are authenticated.
const initialToken = readStoredToken();
if (initialToken) axios.defaults.headers.common.Authorization = `Bearer ${initialToken}`;

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => (initialToken ? readStoredUser() : null));
  const [token, setToken] = useState(initialToken);
  const [sessionExpired, setSessionExpired] = useState(false);

  const logout = useCallback(() => {
    setUser(null);
    setToken('');
    try {
      localStorage.removeItem('user');
      localStorage.removeItem('token');
    } catch { /* storage unavailable */ }
    delete axios.defaults.headers.common.Authorization;
  }, []);

  const login = useCallback((data) => {
    setUser(data.user);
    setToken(data.token);
    setSessionExpired(false);
    try {
      localStorage.setItem('user', JSON.stringify(data.user));
      localStorage.setItem('token', data.token);
    } catch { /* storage unavailable */ }
    axios.defaults.headers.common.Authorization = `Bearer ${data.token}`;
  }, []);

  // Refresh the stored profile (name, role) once per load, so changes such as
  // being made an admin show up without logging out and in again.
  useEffect(() => {
    if (!token) return;
    axios.get('/api/auth/me')
      .then(({ data }) => {
        setUser(data.user);
        try { localStorage.setItem('user', JSON.stringify(data.user)); } catch { /* storage unavailable */ }
      })
      .catch(() => {});
  }, [token]);

  // If the server says the session is no longer valid (expired token,
  // password changed elsewhere), log out so the UI doesn't pretend otherwise.
  useEffect(() => {
    const id = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        const headers = error.config?.headers;
        const sentToken = typeof headers?.get === 'function'
          ? headers.get('Authorization')
          : headers?.Authorization;
        if (error.response?.status === 401 && sentToken) {
          logout();
          setSessionExpired(true);
        }
        return Promise.reject(error);
      }
    );
    return () => axios.interceptors.response.eject(id);
  }, [logout]);

  return (
    <AuthContext.Provider value={{ user, token, login, logout, sessionExpired }}>
      {children}
    </AuthContext.Provider>
  );
};
