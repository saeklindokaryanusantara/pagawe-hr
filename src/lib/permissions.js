// Role-based access, mirrored by the RLS policies in
// migrations/phase14_role_based_access.sql. Keep both in sync: the UI hides
// what a role cannot use, the database is what actually enforces it.

export const ROLES = {
  SYSTEM_ADMIN: 'System Admin',
  HR_ADMIN: 'HR Admin',
  FINANCE_ADMIN: 'Finance Admin',
};

// Only the restricted modules are listed. Anything absent (Dashboard,
// Employees, Clients, Projects, Contracts, Reports) is open to every user with
// a profile.
const MODULE_ROLES = {
  payroll: [ROLES.SYSTEM_ADMIN, ROLES.FINANCE_ADMIN],
  settings: [ROLES.SYSTEM_ADMIN],
};

export const canAccess = (role, module) => {
  const allowedRoles = MODULE_ROLES[module];
  if (!allowedRoles) return true;
  return allowedRoles.includes(role);
};
