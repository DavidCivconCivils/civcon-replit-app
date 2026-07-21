import React from "react";
import { Switch, Route, useLocation, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useDeploymentReload } from "@/hooks/useDeploymentReload";
import { clientErrorLogger } from "@/lib/errorLogger";

import Dashboard from "@/pages/dashboard";
import Projects from "@/pages/projects";
import Suppliers from "@/pages/suppliers";
import SupplierItems from "@/pages/supplier-items";
import Catalog from "@/pages/catalog";
import Subcontractors from "@/pages/subcontractors";
import Requisitions from "@/pages/requisitions";
import AwaitingFC from "@/pages/awaiting-fc";
import Orders from "@/pages/orders";
import Reports from "@/pages/reports";
import EmailTracking from "@/pages/email-tracking";
import Login from "@/pages/login";
import UsersPage from "@/pages/users";
import TrainingMatrix from "@/pages/training-matrix";
import FleetPage from "@/pages/fleet";
import Compliance from "@/pages/compliance";
import ManagementCalendar from "@/pages/management-calendar";
import Settings from "@/pages/settings";
import ResetPassword from "@/pages/reset-password";

import MainLayout from "./components/layout/MainLayout";
import { useAuth } from "./hooks/useAuth";
import { AuthProvider } from "@/providers/AuthProvider";
import { SessionTimeoutProvider } from "@/components/SessionTimeoutProvider";

function ProtectedRoute({ component: Component, ...rest }: { component: React.ComponentType<any>, [key: string]: any }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (!isAuthenticated) {
    return <Redirect to="/" />; // Redirect to the login page which is now the root
  }

  return <Component {...rest} />;
}

function Router() {
  return (
    <Switch>
      {/* Public routes */}
      <Route path="/" component={Login} />
      <Route path="/login" component={Login} />
      <Route path="/reset-password" component={ResetPassword} />

      {/* Protected routes */}
      <Route path="/dashboard">
        <MainLayout>
          <ProtectedRoute component={Dashboard} />
        </MainLayout>
      </Route>

      <Route path="/projects">
        <MainLayout>
          <ProtectedRoute component={Projects} />
        </MainLayout>
      </Route>

      <Route path="/projects/:id">
        <MainLayout>
          <ProtectedRoute component={Projects} />
        </MainLayout>
      </Route>

      <Route path="/suppliers">
        <MainLayout>
          <ProtectedRoute component={Suppliers} />
        </MainLayout>
      </Route>

      <Route path="/supplier-items">
        <MainLayout>
          <ProtectedRoute component={SupplierItems} />
        </MainLayout>
      </Route>

      <Route path="/catalog">
        <MainLayout>
          <ProtectedRoute component={Catalog} />
        </MainLayout>
      </Route>

      <Route path="/subcontractors">
        <MainLayout>
          <ProtectedRoute component={Subcontractors} />
        </MainLayout>
      </Route>

      <Route path="/requisitions">
        <MainLayout>
          <ProtectedRoute component={Requisitions} />
        </MainLayout>
      </Route>

      <Route path="/awaiting-fc">
        <MainLayout>
          <ProtectedRoute component={AwaitingFC} />
        </MainLayout>
      </Route>

      <Route path="/orders">
        <MainLayout>
          <ProtectedRoute component={Orders} />
        </MainLayout>
      </Route>

      <Route path="/reports">
        <MainLayout>
          <ProtectedRoute component={Reports} />
        </MainLayout>
      </Route>

      <Route path="/email-tracking">
        <MainLayout>
          <ProtectedRoute component={EmailTracking} />
        </MainLayout>
      </Route>

      <Route path="/users">
        <MainLayout>
          <ProtectedRoute component={UsersPage} />
        </MainLayout>
      </Route>

      <Route path="/training-matrix">
        <MainLayout>
          <ProtectedRoute component={TrainingMatrix} />
        </MainLayout>
      </Route>

      <Route path="/fleet">
        <MainLayout>
          <ProtectedRoute component={FleetPage} />
        </MainLayout>
      </Route>

      <Route path="/compliance">
        <MainLayout>
          <ProtectedRoute component={Compliance} />
        </MainLayout>
      </Route>

      <Route path="/management-calendar">
        <MainLayout>
          <ProtectedRoute component={ManagementCalendar} />
        </MainLayout>
      </Route>

      <Route path="/settings">
        <MainLayout>
          <ProtectedRoute component={Settings} />
        </MainLayout>
      </Route>

      {/* Catch-all route redirects to login */}
      <Route>
        <Redirect to="/login" />
      </Route>
    </Switch>
  );
}

function SessionTimeoutWrapper({ children }: { children: React.ReactNode }) {
  const { isAuthenticated } = useAuth();
  return (
    <SessionTimeoutProvider isAuthenticated={isAuthenticated}>
      {children}
    </SessionTimeoutProvider>
  );
}

function App() {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <SessionTimeoutWrapper>
            <TooltipProvider>
              <WebSocketProvider />
              <Toaster />
              <Router />
            </TooltipProvider>
          </SessionTimeoutWrapper>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

// WebSocket provider component
function WebSocketProvider() {
  const { isConnected } = useWebSocket();
  useDeploymentReload();

  // Initialize error logger
  React.useEffect(() => {
    clientErrorLogger.initialize();
  }, []);

  return null; // Just establishes the connection, no UI needed
}

export default App;