import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

// `module` is optional: without it the route only needs a logged-in user, with
// it the user's role also has to allow that module (see lib/permissions.js).
const ProtectedRoute = ({ module }) => {
  const { user, can } = useAuth();

  if (!user) {
    // Redirect to the login page if not authenticated
    return <Navigate to="/login" replace />;
  }

  if (module && !can(module)) {
    // Logged in, but this module is not theirs — send them somewhere they can see.
    return <Navigate to="/" replace />;
  }

  // If authenticated, render the child routes (Outlet)
  return <Outlet />;
};

export default ProtectedRoute;
