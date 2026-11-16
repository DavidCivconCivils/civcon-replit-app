import React from "react";
import { Switch, Route, useLocation, Redirect } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useWebSocket } from "@/hooks/useWebSocket";
import { UpdateNotice } from "@/components/layout/UpdateNotice";
import { clientErrorLogger } from "@/lib/errorLogger";

import Login from "@/pages/login";
import ResetPassword from "@/pages/reset-password";

import MainLayout from "./components/layout/MainLayout";
import { useAuth } from "./hooks/useAuth";
import { AuthProvider } from "@/providers/AuthProvider";
import { SessionTimeoutProvider } from "@/components/SessionTimeoutProvider";
import { usePermissions } from "@/hooks/usePermissions";
import { ShieldAlert } from "lucide-react";

// Pages load on first visit, so the initial download stays small.
const Dashboard = React.lazy(() => import("@/pages/dashboard"));
const MyWork = React.lazy(() => import("@/pages/my-work"));
const Projects = React.lazy(() => import("@/pages/projects"));
const Suppliers = React.lazy(() => import("@/pages/suppliers"));
const SupplierItems = React.lazy(() => import("@/pages/supplier-items"));
const Catalog = React.lazy(() => import("@/pages/catalog"));
const Subcontractors = React.lazy(() => import("@/pages/subcontractors"));
const Requisitions = React.lazy(() => import("@/pages/requisitions"));
const AwaitingFC = React.lazy(() => import("@/pages/awaiting-fc"));
const Orders = React.lazy(() => import("@/pages/orders"));
const Reports = React.lazy(() => import("@/pages/reports"));
const EmailTracking = React.lazy(() => import("@/pages/email-tracking"));
const UsersPage = React.lazy(() => import("@/pages/users"));
const SettingsPage = React.lazy(() => import("@/pages/settings"));
const TrainingMatrix = React.lazy(() => import("@/pages/training-matrix"));
const FleetPage = React.lazy(() => import("@/pages/fleet"));
const Compliance = React.lazy(() => import("@/pages/compliance"));
const ManagementCalendar = React.lazy(() => import("@/pages/management-calendar"));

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

// `requires` lists the permissions that grant access to the page (any one is enough).
function ProtectedRoute({ component: Component, requires, ...rest }: { component: React.ComponentType<any>, requires?: string[], [key: string]: any }) {
  const { isAuthenticated, isLoading } = useAuth();
  const { canAny, isLoading: permissionsLoading } = usePermissions();

  if (isLoading || (isAuthenticated && requires && permissionsLoading)) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  if (!isAuthenticated) {
    return <Redirect to="/" />; // Redirect to the login page which is now the root
  }

  if (requires && !canAny(...requires)) {
    return <AccessDenied />;
  }

  return (
    <React.Suspense fallback={<div className="flex items-center justify-center py-16 text-muted-foreground">Loading...</div>}>
      <Component {...rest} />
    </React.Suspense>
  );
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

      <Route path="/my-work">
        <MainLayout>
          <ProtectedRoute component={MyWork} />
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

      <Route path="/settings">
        <MainLayout>
          <ProtectedRoute component={SettingsPage} requires={["company_settings.manage", "quickbooks.view", "permissions.manage", "report_settings.manage"]} />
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
            <UpdateNotice />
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

  // Initialize error logger
  React.useEffect(() => {
    clientErrorLogger.initialize();
  }, []);

  return null; // Just establishes the connection, no UI needed
}

export default App;