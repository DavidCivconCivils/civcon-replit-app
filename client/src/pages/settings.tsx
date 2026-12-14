import { useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";
import CompanyDetails from "@/components/settings/CompanyDetails";
import QuickBooksPanel from "@/components/settings/QuickBooksPanel";
import RolesPermissions from "@/components/settings/RolesPermissions";
import ReportEmails from "@/components/settings/ReportEmails";
import RequisitionTurnaround from "@/components/settings/RequisitionTurnaround";
import CompanyManager from "@/components/admin/CompanyManager";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { isDeveloper } from "@shared/permissions";

export default function Settings() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const canViewQuickBooks = can("quickbooks.view");
  const canEditCompany = can("company_settings.manage");
  const canManagePermissions = can("permissions.manage");
  const canManageReports = can("report_settings.manage");
  const canManageCompanies = can("companies.manage");

  // Only the tabs this person can use. Coming back from QuickBooks opens its tab.
  const tabs = [
    { value: "company", label: "Company", show: canEditCompany || canManageCompanies },
    { value: "quickbooks", label: "QuickBooks", show: canViewQuickBooks },
    { value: "access", label: "People & access", show: canManagePermissions },
    { value: "emails", label: "Email reports", show: canManageReports },
    { value: "speed", label: "Team speed", show: isDeveloper(user?.role) },
  ].filter((t) => t.show);
  const [chosenTab, setChosenTab] = useState(() =>
    new URLSearchParams(window.location.search).has("quickbooks") ? "quickbooks" : "",
  );
  const activeTab = tabs.some((t) => t.value === chosenTab) ? chosenTab : tabs[0]?.value ?? "";
  // Kept mounted when hidden, so switching tabs doesn't throw away unsaved edits.
  const keep = { forceMount: true as const, className: "space-y-6 data-[state=inactive]:hidden" };

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
      <h1 className="text-3xl font-extrabold text-foreground">Settings</h1>

      <Tabs value={activeTab} onValueChange={setChosenTab} className="space-y-4">
        <TabsList className="flex h-auto w-full flex-wrap gap-1 rounded-2xl p-1.5">
          {tabs.map((t) => (
            <TabsTrigger key={t.value} value={t.value} className="min-h-[44px] flex-[1_1_8rem] rounded-xl font-bold" data-testid={`tab-settings-${t.value}`}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="company" {...keep}>
          {canManageCompanies && <CompanyManager />}
          {canEditCompany && <CompanyDetails />}
        </TabsContent>

        <TabsContent value="quickbooks" {...keep}>
          {canViewQuickBooks && <QuickBooksPanel />}
        </TabsContent>

        <TabsContent value="access" {...keep}>
          {canManagePermissions && <RolesPermissions />}
        </TabsContent>

        <TabsContent value="emails" {...keep}>
          {canManageReports && <ReportEmails />}
        </TabsContent>

        {/* Not kept mounted: the figures are only fetched when the tab is opened. */}
        <TabsContent value="speed">
          {isDeveloper(user?.role) && <RequisitionTurnaround />}
        </TabsContent>
      </Tabs>
    </div>
  );
}
