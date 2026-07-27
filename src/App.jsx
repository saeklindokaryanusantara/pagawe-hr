import React, { useEffect } from 'react';
import { Routes, Route, Outlet } from 'react-router-dom';
import TopNavigation from './components/layout/TopNavigation';
import Dashboard from './pages/Dashboard';
import Employees from './pages/Employees';
import EmployeeDetail from './pages/EmployeeDetail';
import Clients from './pages/Clients';
import Projects from './pages/Projects';
import Contracts from './pages/Contracts';
import Payroll from './pages/Payroll';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Login from './pages/Login';
import ProtectedRoute from './components/ProtectedRoute';
// Layout for authenticated users
const MainLayout = () => (
  <div className="app-container">
    <TopNavigation />
    <main className="main-content">
      <Outlet />
    </main>
  </div>
);

function App() {
  // Nominal values may only change by typing. The browser's native stepping on
  // <input type="number"> silently altered amounts: scrolling a long form with
  // the pointer over a focused field, or a stray ArrowUp/ArrowDown, shifted the
  // value by `step`. Both are disabled app-wide (arrows are hidden in index.css).
  useEffect(() => {
    const handleWheel = (e) => {
      const el = e.target;
      if (el instanceof HTMLInputElement && el.type === 'number' && el === document.activeElement) {
        el.blur(); // page keeps scrolling, the value stays put
      }
    };
    const handleKeyDown = (e) => {
      const el = e.target;
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') &&
          el instanceof HTMLInputElement && el.type === 'number') {
        e.preventDefault();
      }
    };
    document.addEventListener('wheel', handleWheel, { passive: true });
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('wheel', handleWheel);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      
      {/* Protected Routes */}
      <Route element={<ProtectedRoute />}>
        <Route element={<MainLayout />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/employees" element={<Employees />} />
          <Route path="/employees/:id" element={<EmployeeDetail />} />
          <Route path="/clients" element={<Clients />} />
          <Route path="/projects" element={<Projects />} />
          <Route path="/contracts" element={<Contracts />} />
          <Route path="/reports" element={<Reports />} />

          {/* Role-restricted modules */}
          <Route element={<ProtectedRoute module="payroll" />}>
            <Route path="/payroll" element={<Payroll />} />
          </Route>
          <Route element={<ProtectedRoute module="settings" />}>
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Route>
      </Route>
    </Routes>
  );
}

export default App;
