import { createContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

export const AuthContext = createContext();

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [institution, setInstitution] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(true);

  const clearSessionState = useCallback(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    delete api.defaults.headers.common['Authorization'];
    setUser(null);
    setInstitution(null);
    setSubscription(null);
  }, []);

  const logout = useCallback(() => {
    clearSessionState();
  }, [clearSessionState]);

  const updateUser = useCallback((partialOrFullUser) => {
    setUser((prev) => {
      const nextUser =
        typeof partialOrFullUser === 'function'
          ? partialOrFullUser(prev)
          : { ...(prev || {}), ...partialOrFullUser };

      if (nextUser && Object.keys(nextUser).length > 0) {
        localStorage.setItem('user', JSON.stringify(nextUser));
      }
      return nextUser;
    });
  }, []);

  const fetchInstitutionData = useCallback(async (currentRole, forceChange = false) => {
    if (
      !currentRole ||
      currentRole === 'SUPER_ADMIN' ||
      currentRole === 'NETWORK_ADMIN' ||
      forceChange
    ) {
      setInstitution(null);
      setSubscription(null);
      return;
    }

    try {
      const response = await api.get('/api/institutions/me');
      if (response.data?.success) {
        setInstitution(response.data.data.institution);
        setSubscription(response.data.data.subscription);
      }
    } catch (err) {
      if (err.response?.status !== 403 && err.response?.status !== 401) {
        console.error('Erro ao buscar instituição:', err);
      }
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      clearSessionState();
      setLoading(false);
      return null;
    }

    api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

    try {
      const meResponse = await api.get('/api/auth/me');
      if (meResponse.data?.success && meResponse.data?.data) {
        const freshUser = meResponse.data.data.user || meResponse.data.data;
        localStorage.setItem('user', JSON.stringify(freshUser));
        setUser(freshUser);

        await fetchInstitutionData(
          freshUser.role,
          Boolean(freshUser.forcePasswordChange)
        );
        return freshUser;
      }

      clearSessionState();
      return null;
    } catch (err) {
      if (err.response?.status === 401 || err.response?.status === 403) {
        clearSessionState();
      } else {
        // Fallback seguro apenas se houver falha momentânea de rede e dados válidos em cache
        try {
          const savedUser = localStorage.getItem('user');
          if (savedUser) {
            const parsedUser = JSON.parse(savedUser);
            setUser(parsedUser);
          } else {
            clearSessionState();
          }
        } catch {
          clearSessionState();
        }
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSessionState, fetchInstitutionData]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  // Sincroniza logout e alteração de sessão entre abas abertas (LGPD / computadores compartilhados)
  useEffect(() => {
    const handleStorageChange = (event) => {
      if (event.key === 'token' && !event.newValue) {
        clearSessionState();
      }
    };

    const handleUnauthorized = () => {
      clearSessionState();
    };

    const handleForcePasswordChange = () => {
      setUser((prev) => (prev ? { ...prev, forcePasswordChange: true } : prev));
    };

    window.addEventListener('storage', handleStorageChange);
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    window.addEventListener('auth:force-password-change', handleForcePasswordChange);

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
      window.removeEventListener('auth:force-password-change', handleForcePasswordChange);
    };
  }, [clearSessionState]);

  const login = useCallback(async (email, password) => {
    try {
      const response = await api.post('/api/auth/login', {
        email: String(email || '').trim().toLowerCase(),
        password
      });

      if (response.data?.success) {
        const {
          token,
          user: userData,
          institution: instData,
          subscription: subData
        } = response.data.data;

        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(userData));

        api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

        setUser(userData);
        setInstitution(instData || null);
        setSubscription(subData || null);

        return userData;
      }

      throw new Error('Resposta inválida do servidor ao autenticar.');
    } catch (err) {
      if (!err.response) {
        throw new Error('Não foi possível conectar ao servidor. Verifique sua conexão.');
      }
      throw new Error(err.response?.data?.message || 'E-mail ou senha incorretos.');
    }
  }, []);

  const register = useCallback(async (data) => {
    try {
      const response = await api.post('/api/auth/register', data);

      if (response.data?.success) {
        const {
          token,
          user: userData,
          institution: instData,
          subscription: subData
        } = response.data.data;

        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(userData));

        api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

        setUser(userData);
        setInstitution(instData || null);
        setSubscription(subData || null);

        return userData;
      }

      throw new Error('Resposta inválida do servidor ao cadastrar.');
    } catch (err) {
      if (!err.response) {
        throw new Error('Não foi possível conectar ao servidor. Verifique sua conexão.');
      }
      throw new Error(err.response?.data?.message || 'Erro ao realizar o cadastro.');
    }
  }, []);

  const isAuthenticated = Boolean(user);
  const isSuperAdmin = user?.role === 'SUPER_ADMIN';
  const isNetworkAdmin = user?.role === 'NETWORK_ADMIN';
  const isAdmin = user?.role === 'ADMIN';
  const isSecretary = user?.role === 'SECRETARY';
  const isTeacher = user?.role === 'TEACHER';
  const isStudent = user?.role === 'STUDENT';

  return (
    <AuthContext.Provider
      value={{
        user,
        institution,
        subscription,
        loading,
        isAuthenticated,
        isSuperAdmin,
        isNetworkAdmin,
        isAdmin,
        isSecretary,
        isTeacher,
        isStudent,
        login,
        register,
        logout,
        updateUser,
        refreshSession,
        fetchInstitutionData
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}