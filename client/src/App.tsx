import React from "react";
import { Switch, Route, useLocation, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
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
import SettingsPage from "@/pages/settings";
import TrainingMatrix from "@/pages/training-matrix";
import FleetPage from "@/pages/fleet";
import Compliance from "@/pages/compliance";
import ManagementCalendar from "@/pages/management-calendar";

import MainLayout from "./components/layout/MainLayout";
import { useAuth } from "./hooks/useAuth";
import { AuthProvider } from "@/providers/AuthProvider";
import { SessionTimeoutProvider } from "@/components/SessionTimeoutProvider";
import { can, type Capability } from "@shared/permissions";
import { ShieldAlert } from "lucide-react";

function AccessDenied() {
  return (
    <div className="flex flex-col items-center justify-center text-center py-16 px-4" role="alert">
      <ShieldAlert className="h-10 w-10 text-muted-foreground mb-3" aria-hidden="true" />
      <h1 className="text-lg font-semibold text-foreground">You don't have access to this page</h1>
      <p className="text-sm text-muted-foreground mt-1 max-w-sm">
        Ask an administrator if you need access.
      </p>
    </div>
  );
}

function ProtectedRoute({ component: Component, capability, ...rest }: { component: React.ComponentType<any>, capability?: Capability, [key: string]: any }) {
  const { isAuthenticated, isLoading, user } = useAuth();

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (!isAuthenticated) {
    return <Redirect to="/" />; // Redirect to the login page which is now the root
  }

  if (capability && !can(user?.role, capability)) {
    return <AccessDenied />;
  }

  return <Component {...rest} />;
}

function Router() {
  return (
    <Switch>
      {/* Public routes */}
      <Route path="/" component={Login} />
      <Route path="/login" component={Login} />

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
          <ProtectedRoute component={AwaitingFC} capability="approveFinancialController" />
        </MainLayout>
      </Route>

      <Route path="/orders">
        <MainLayout>
          <ProtectedRoute component={Orders} />
        </MainLayout>
      </Route>

      <Route path="/reports">
        <MainLayout>
          <ProtectedRoute component={Reports} capability="viewReports" />
        </MainLayout>
      </Route>

      <Route path="/email-tracking">
        <MainLayout>
          <ProtectedRoute component={EmailTracking} capability="viewEmailTracking" />
        </MainLayout>
      </Route>

      <Route path="/users">
        <MainLayout>
          <ProtectedRoute component={UsersPage} capability="admin" />
        </MainLayout>
      </Route>

      <Route path="/settings">
        <MainLayout>
          <ProtectedRoute component={SettingsPage} capability="admin" />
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
  );
}

// One live-update socket per tab, open only while signed in.
function WebSocketProvider() {
  const { isAuthenticated } = useAuth();
  useWebSocket(isAuthenticated);
  useDeploymentReload();

  // Initialize error logger
  React.useEffect(() => {
    clientErrorLogger.initialize();
  }, []);

  return null; // Just establishes the connection, no UI needed
}

export default App;