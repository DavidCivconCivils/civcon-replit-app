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
import { usePermissions } from "@/hooks/usePermissions";
import { AuthProvider } from "@/providers/AuthProvider";
import { SessionTimeoutProvider } from "@/components/SessionTimeoutProvider";

function ProtectedRoute({ component: Component, requires, ...rest }: { component: React.ComponentType<any>, requires?: string[], [key: string]: any }) {
  const { isAuthenticated, isLoading } = useAuth();
  const { canAny, isLoading: permissionsLoading } = usePermissions();

  if (isLoading || (isAuthenticated && requires && permissionsLoading)) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (!isAuthenticated) {
    return <Redirect to="/" />; // Redirect to the login page which is now the root
  }

  // `requires` lists the permissions that grant access to the page (any one is enough)
  if (requires && !canAny(...requires)) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center gap-2 text-center p-6" data-testid="no-access">
        <h1 className="text-xl font-semibold text-foreground">You don't have access to this page</h1>
        <p className="text-sm text-muted-foreground">Ask an administrator if you think you should.</p>
        <a href="/dashboard" className="text-sm text-primary underline mt-2">Back to the dashboard</a>
      </div>
    );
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
          <ProtectedRoute component={Dashboard} requires={["dashboard.view"]} />
        </MainLayout>
      </Route>

      <Route path="/projects">
        <MainLayout>
          <ProtectedRoute component={Projects} requires={["projects.view"]} />
        </MainLayout>
      </Route>

      <Route path="/projects/:id">
        <MainLayout>
          <ProtectedRoute component={Projects} requires={["projects.view"]} />
        </MainLayout>
      </Route>

      <Route path="/suppliers">
        <MainLayout>
          <ProtectedRoute component={Suppliers} requires={["suppliers.view"]} />
        </MainLayout>
      </Route>

      <Route path="/supplier-items">
        <MainLayout>
          <ProtectedRoute component={SupplierItems} requires={["suppliers.view"]} />
        </MainLayout>
      </Route>

      <Route path="/catalog">
        <MainLayout>
          <ProtectedRoute component={Catalog} requires={["catalog.view"]} />
        </MainLayout>
      </Route>

      <Route path="/subcontractors">
        <MainLayout>
          <ProtectedRoute component={Subcontractors} requires={["subcontractors.view"]} />
        </MainLayout>
      </Route>

      <Route path="/requisitions">
        <MainLayout>
          <ProtectedRoute component={Requisitions} requires={["requisitions.view_own", "requisitions.view_all"]} />
        </MainLayout>
      </Route>

      <Route path="/awaiting-fc">
        <MainLayout>
          <ProtectedRoute component={AwaitingFC} requires={["requisitions.approve_financial"]} />
        </MainLayout>
      </Route>

      <Route path="/orders">
        <MainLayout>
          <ProtectedRoute component={Orders} requires={["purchase_orders.view", "purchase_orders.email"]} />
        </MainLayout>
      </Route>

      <Route path="/reports">
        <MainLayout>
          <ProtectedRoute component={Reports} requires={["reports.view"]} />
        </MainLayout>
      </Route>

      <Route path="/email-tracking">
        <MainLayout>
          <ProtectedRoute component={EmailTracking} requires={["email_tracking.view"]} />
        </MainLayout>
      </Route>

      <Route path="/users">
        <MainLayout>
          <ProtectedRoute component={UsersPage} requires={["users.view"]} />
        </MainLayout>
      </Route>

      <Route path="/training-matrix">
        <MainLayout>
          <ProtectedRoute component={TrainingMatrix} requires={["training.view"]} />
        </MainLayout>
      </Route>

      <Route path="/fleet">
        <MainLayout>
          <ProtectedRoute component={FleetPage} requires={["vehicles.view"]} />
        </MainLayout>
      </Route>

      <Route path="/compliance">
        <MainLayout>
          <ProtectedRoute component={Compliance} requires={["compliance.view"]} />
        </MainLayout>
      </Route>

      <Route path="/management-calendar">
        <MainLayout>
          <ProtectedRoute component={ManagementCalendar} requires={["calendar.view"]} />
        </MainLayout>
      </Route>

      <Route path="/settings">
        <MainLayout>
          <ProtectedRoute component={Settings} requires={["company_settings.manage", "companies.manage", "quickbooks.view", "permissions.manage", "report_settings.manage"]} />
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