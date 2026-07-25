import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { insforge } from '../lib/insforge';
import { canAccess } from '../lib/permissions';

const AuthContext = createContext({});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [role, setRole] = useState(null);
  const [loading, setLoading] = useState(true);

  // The role lives in `profiles`, not in the JWT, so it has to be resolved
  // before the routes render — otherwise reloading /payroll would bounce a
  // Finance Admin back to the dashboard while the role is still unknown.
  const loadRole = useCallback(async (currentUser) => {
    if (!currentUser) {
      setRole(null);
      return;
    }

    const { data, error } = await insforge.database
      .from('profiles')
      .select('role')
      .eq('id', currentUser.id)
      .single();

    setRole(error ? null : (data?.role ?? null));
  }, []);

  useEffect(() => {
    insforge.auth.getUser()
      .then(async ({ data: { user } }) => {
        setUser(user);
        await loadRole(user);
      })
      .catch(() => {
        setUser(null);
        setRole(null);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [loadRole]);

  const value = {
    user,
    role,
    can: (module) => canAccess(role, module),
    signInWithPassword: async (credentials) => {
      try {
        const res = await insforge.auth.signInWithPassword(credentials);
        if (res.error) throw res.error;
        if (res.data?.session?.user) {
          setUser(res.data.session.user);
          await loadRole(res.data.session.user);
        }
        return res;
      } catch (err) {
        throw err;
      }
    },
    signUp: async (credentials) => {
      try {
        const res = await insforge.auth.signUp(credentials);
        if (res.error) throw res.error;
        return res;
      } catch (err) {
        throw err;
      }
    },
    resetPassword: async (email) => {
      try {
        const res = await insforge.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (res.error) throw res.error;
        return res;
      } catch (err) {
        throw err;
      }
    },
    signOut: async () => {
      localStorage.removeItem('mock_user');
      try {
        await insforge.auth.signOut();
      } catch (e) {
        // Ignore error
      }
      setUser(null);
      setRole(null);
    },
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
