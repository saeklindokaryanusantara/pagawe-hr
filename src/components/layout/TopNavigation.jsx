import React from 'react';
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
  LogOut
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useCompany } from '../../contexts/CompanyContext';
import './TopNavigation.css';

const TopNavigation = () => {
  const { user, signOut } = useAuth();
  const { companies, activeCompanyId, setActiveCompanyId } = useCompany();

  const handleLogout = async () => {
    await signOut();
  };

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
            <NavLink to="/payroll" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <Wallet size={18} />
              Payroll
            </NavLink>
            <NavLink to="/reports" className={({isActive}) => isActive ? "nav-link active" : "nav-link"}>
              <BarChart3 size={18} />
              Reports
            </NavLink>
          </div>
        </div>

        <div className="nav-right">
          <NavLink
            to="/settings"
            className={({isActive}) => isActive ? "nav-icon-action active" : "nav-icon-action"}
            title="Settings"
            aria-label="Settings"
          >
            <Settings size={20} />
          </NavLink>

          {companies.length > 0 && (
            <div className="nav-company" title={`Active company: ${user?.email || ''}`}>
              <Building2 size={18} />
              <select
                className="company-switcher"
                value={activeCompanyId || ''}
                onChange={(e) => setActiveCompanyId(e.target.value)}
                aria-label="Active company"
              >
                {companies.map(c => (
                  <option key={c.id} value={c.id}>{c.code}</option>
                ))}
              </select>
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
