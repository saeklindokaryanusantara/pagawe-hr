import React, { useEffect, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Users,
  LayoutDashboard,
  Building2,
  Briefcase,
  FileText,
  BarChart3,
  Wallet,
  Settings,
  LogOut,
  Check
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useCompany } from '../../contexts/CompanyContext';
import './TopNavigation.css';

const TopNavigation = () => {
  const { signOut, can } = useAuth();
  const { companies, activeCompany, activeCompanyId, setActiveCompanyId } = useCompany();
  const [companyMenuOpen, setCompanyMenuOpen] = useState(false);
  const companyMenuRef = useRef(null);

  const handleLogout = async () => {
    await signOut();
  };

  // Close the company popover on outside click or Escape.
  useEffect(() => {
    if (!companyMenuOpen) return;

    const handlePointerDown = (e) => {
      if (companyMenuRef.current && !companyMenuRef.current.contains(e.target)) {
        setCompanyMenuOpen(false);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setCompanyMenuOpen(false);
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [companyMenuOpen]);

  return (
    <nav className="nav-container">
      <div className="nav-content">
        <div className="nav-left">
          <div className="logo-container">
            <img src="/logo.png" alt="Pagawe Logo" style={{ height: '36px', objectFit: 'contain' }} />
          </div>

          <div className="nav-links">
            <NavLink to="/" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <LayoutDashboard size={18} />
              Dashboard
            </NavLink>
            <NavLink to="/employees" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <Users size={18} />
              Employees
            </NavLink>
            <NavLink to="/clients" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <Building2 size={18} />
              Clients
            </NavLink>
            <NavLink to="/projects" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <Briefcase size={18} />
              Projects
            </NavLink>
            <NavLink to="/contracts" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <FileText size={18} />
              Contracts
            </NavLink>
            {can('payroll') && (
              <NavLink to="/payroll" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
                <Wallet size={18} />
                Payroll
              </NavLink>
            )}
            <NavLink to="/reports" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <BarChart3 size={18} />
              Reports
            </NavLink>
          </div>
        </div>

        <div className="nav-right">
          {can('settings') && (
            <NavLink
              to="/settings"
              className={({isActive}) => isActive ? "nav-icon-action active" : "nav-icon-action"}
              title="Settings"
              aria-label="Settings"
            >
              <Settings size={20} />
            </NavLink>
          )}

          {companies.length > 0 && (
            <div className="nav-company" ref={companyMenuRef}>
              <button
                type="button"
                className={companyMenuOpen ? 'nav-icon-action active' : 'nav-icon-action'}
                onClick={() => setCompanyMenuOpen(open => !open)}
                title={`Active company: ${activeCompany?.name || activeCompany?.code || '-'}`}
                aria-label="Switch company"
                aria-haspopup="menu"
                aria-expanded={companyMenuOpen}
              >
                <Building2 size={20} />
              </button>

              {companyMenuOpen && (
                <div className="company-popover" role="menu">
                  <div className="company-popover-title">Entitas</div>
                  {companies.map(c => {
                    const isActive = String(c.id) === String(activeCompanyId);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={isActive}
                        className={isActive ? 'company-option active' : 'company-option'}
                        onClick={() => {
                          setActiveCompanyId(c.id);
                          setCompanyMenuOpen(false);
                        }}
                      >
                        <span className="company-option-text">
                          <span className="company-option-code">{c.code}</span>
                          {c.name && <span className="company-option-name">{c.name}</span>}
                        </span>
                        {isActive && <Check size={16} className="company-option-check" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="nav-right-divider"></div>

          <button className="nav-icon-action" onClick={handleLogout} title="Logout" aria-label="Logout">
            <LogOut size={20} />
          </button>
        </div>
      </div>
    </nav>
  );
};

export default TopNavigation;
