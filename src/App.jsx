import React from 'react';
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
