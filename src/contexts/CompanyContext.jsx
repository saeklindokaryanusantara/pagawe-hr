import React, { createContext, useContext, useEffect, useState } from 'react';
import { insforge } from '../lib/insforge';
import { useAuth } from './AuthContext';

const CompanyContext = createContext({});

export const useCompany = () => useContext(CompanyContext);

const STORAGE_KEY = 'pagawe_active_company';

export const CompanyProvider = ({ children }) => {
  const { user } = useAuth();
  const [companies, setCompanies] = useState([]);
  const [activeCompanyId, setActiveCompanyIdState] = useState(null);
  const [loading, setLoading] = useState(true);

  const setActiveCompanyId = (id) => {
    setActiveCompanyIdState(id);
    if (id) localStorage.setItem(STORAGE_KEY, id);
  };

  const fetchCompanies = async () => {
    try {
      setLoading(true);
      const { data, error } = await insforge.database
        .from('companies')
        .select('*')
        .order('name');
      if (error) throw error;
      const list = data || [];
      setCompanies(list);
      const stored = localStorage.getItem(STORAGE_KEY);
      const valid = stored && list.some(c => String(c.id) === String(stored));
      setActiveCompanyIdState(valid ? stored : (list[0]?.id ?? null));
    } catch (e) {
      console.error('Error fetching companies:', e.message);
      setCompanies([]);
    } finally {
      setLoading(false);
    }
  };

  // (Re)load companies whenever the authenticated user changes (e.g. after login).
  useEffect(() => {
    if (user) {
      fetchCompanies();
    } else {
      setCompanies([]);
      setActiveCompanyIdState(null);
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const activeCompany = companies.find(c => String(c.id) === String(activeCompanyId)) || null;

  const value = {
    companies,
    activeCompany,
    activeCompanyId,
    setActiveCompanyId,
    refreshCompanies: fetchCompanies,
    loadingCompanies: loading
  };

  return (
    <CompanyContext.Provider value={value}>
      {children}
    </CompanyContext.Provider>
  );
};
