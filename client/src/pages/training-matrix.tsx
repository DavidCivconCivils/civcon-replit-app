import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { LoadingCardGrid } from "@/components/ui/loading-skeletons";
import AddEmployeeModal from "@/components/training/AddEmployeeModal";
import AddCertificationModal from "@/components/training/AddCertificationModal";
import EmployeeDetailsPanel from "@/components/training/EmployeeDetailsPanel";
import CertificationDetailsPanel from "@/components/training/CertificationDetailsPanel";
import EditCertificationModal from "@/components/training/EditCertificationModal";
import ImportCertificationsModal from "@/components/training/ImportCertificationsModal";
import { PageHeader } from "@/components/training/TrainingMatrixHeader";
import { DashboardView } from "@/components/training/TrainingDashboardView";
import { EmployeesView } from "@/components/training/TrainingEmployeesView";
import { CertificationsView } from "@/components/training/TrainingCertificationsView";
import { computeTrainingStats } from "@/components/training/trainingStats";
import type { ActiveView, CertificationType, Employee, EmployeeCertification } from "@/components/training/trainingTypes";
import { usePermissions } from "@/hooks/usePermissions";
import { useMediaQuery } from "@/hooks/useMediaQuery";

// Wide screens show the selected employee / certification beside the list; narrower ones open a drawer.
const WIDE_QUERY = "(min-width: 1024px)";

function DetailPlaceholder({ text }: { text: string }) {
  return (
    <div className="glass-panel px-6 py-16 text-center text-sm text-muted-foreground">{text}</div>
  );
}

export default function TrainingMatrix() {
  const { can } = usePermissions();
  const canManage = can("training.manage");
  const isWide = useMediaQuery(WIDE_QUERY);
  const [activeView, setActiveView] = useState<ActiveView>("dashboard");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  // Inactive employees are hidden everywhere in the matrix unless this is on.
  const [showInactive, setShowInactive] = useState(false);
  const [isAddEmployeeModalOpen, setIsAddEmployeeModalOpen] = useState(false);
  const [isAddCertificationModalOpen, setIsAddCertificationModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null);
  const [isEmployeeDrawerOpen, setIsEmployeeDrawerOpen] = useState(false);
  const [selectedCertTypeId, setSelectedCertTypeId] = useState<number | null>(null);
  const [isCertDrawerOpen, setIsCertDrawerOpen] = useState(false);
  const [editCertTypeId, setEditCertTypeId] = useState<number | null>(null);

  const { data: employees = [], isLoading: isLoadingEmployees } = useQuery<Employee[]>({
    queryKey: ["/api/training/employees"],
  });

  const { data: certifications = [], isLoading: isLoadingCerts } = useQuery<EmployeeCertification[]>({
    queryKey: ["/api/training/certifications"],
  });

  const { data: certificationTypes = [], isLoading: isLoadingTypes } = useQuery<CertificationType[]>({
    queryKey: ["/api/training/certification-types"],
  });

  const isLoading = isLoadingEmployees || isLoadingCerts || isLoadingTypes;
  const stats = useMemo(
    () => computeTrainingStats(employees, certifications, certificationTypes),
    [employees, certifications, certificationTypes],
  );

  // Looked up from the live lists so a refetch (status switch, edits) shows straight away.
  const selectedEmployee = employees.find(e => e.id === selectedEmployeeId) ?? null;
  const selectedCertType = certificationTypes.find(t => t.id === selectedCertTypeId) ?? null;
  const editCertType = certificationTypes.find(t => t.id === editCertTypeId) ?? null;
  // On the dashboard the middle pane starts on whoever needs attention first.
  const detailEmployee = selectedEmployee
    ?? (activeView === "dashboard" ? employees.find(e => e.id === stats.firstAttentionEmployeeId) ?? null : null);

  const openEmployee = (employee: Employee) => {
    setSelectedEmployeeId(employee.id);
    setIsEmployeeDrawerOpen(true);
  };
  const closeEmployee = () => {
    setIsEmployeeDrawerOpen(false);
    setSelectedEmployeeId(null);
  };

  const employeeDetail = isWide
    ? detailEmployee
      ? (
        <EmployeeDetailsPanel
          inline
          employee={detailEmployee}
          certifications={certifications}
          isOpen
          onClose={closeEmployee}
        />
      )
      : <DetailPlaceholder text="Select an employee to see their certificates." />
    : undefined;

  const certDetail = isWide
    ? selectedCertType
      ? (
        <CertificationDetailsPanel
          inline
          certificationType={selectedCertType}
          isOpen
          onClose={() => setSelectedCertTypeId(null)}
        />
      )
      : <DetailPlaceholder text="Select a certification to see who holds it." />
    : undefined;

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4 md:p-8">
      <PageHeader
        activeView={activeView}
        setActiveView={setActiveView}
        onAddTraining={canManage ? () => setIsAddCertificationModalOpen(true) : undefined}
        onAddEmployee={canManage ? () => setIsAddEmployeeModalOpen(true) : undefined}
        onImport={canManage ? () => setIsImportModalOpen(true) : undefined}
        onViewEmployees={(filter) => {
          setActiveView("employees");
          setStatusFilter(filter);
        }}
        employees={employees}
        certifications={certifications}
        stats={stats}
      />

      <div className="mt-6">
        {isLoading ? (
          <div className="glass-panel p-6">
            <div className="hidden md:block">
              <LoadingCardGrid cardCount={6} />
            </div>
            <div className="block md:hidden">
              <LoadingCardGrid cardCount={3} />
            </div>
          </div>
        ) : (
          <>
            {activeView === "dashboard" && (
              <DashboardView
                employees={employees}
                certificationTypes={certificationTypes}
                stats={stats}
                selectedEmployeeId={detailEmployee?.id ?? null}
                detail={employeeDetail}
                onAddTraining={canManage ? () => setIsAddCertificationModalOpen(true) : undefined}
                onEmployeeClick={openEmployee}
              />
            )}
            {activeView === "employees" && (
              <EmployeesView
                employees={employees}
                certifications={certifications}
                certificationTypes={certificationTypes}
                showInactive={showInactive}
                setShowInactive={setShowInactive}
                searchTerm={searchTerm}
                setSearchTerm={setSearchTerm}
                statusFilter={statusFilter}
                setStatusFilter={setStatusFilter}
                onAddEmployee={canManage ? () => setIsAddEmployeeModalOpen(true) : undefined}
                onEmployeeClick={openEmployee}
                selectedId={selectedEmployeeId}
                detail={employeeDetail}
              />
            )}
            {activeView === "certifications" && (
              <CertificationsView
                certificationTypes={certificationTypes}
                certifications={certifications}
                showInactive={showInactive}
                setShowInactive={setShowInactive}
                onCertTypeClick={(certType) => {
                  setSelectedCertTypeId(certType.id);
                  setIsCertDrawerOpen(true);
                }}
                onEditCertType={canManage ? (certType) => setEditCertTypeId(certType.id) : undefined}
                selectedTypeId={selectedCertTypeId}
                detail={certDetail}
              />
            )}
          </>
        )}
      </div>

      <AddEmployeeModal
        isOpen={isAddEmployeeModalOpen}
        onClose={() => setIsAddEmployeeModalOpen(false)}
      />

      <AddCertificationModal
        isOpen={isAddCertificationModalOpen}
        onClose={() => setIsAddCertificationModalOpen(false)}
      />

      <ImportCertificationsModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
      />

      {/* Drawers: only below the wide breakpoint, where there is no room for the inline panels. */}
      <EmployeeDetailsPanel
        employee={selectedEmployee}
        certifications={certifications}
        isOpen={isEmployeeDrawerOpen && !isWide}
        onClose={closeEmployee}
      />

      <CertificationDetailsPanel
        certificationType={selectedCertType}
        isOpen={isCertDrawerOpen && !isWide}
        onClose={() => {
          setIsCertDrawerOpen(false);
          setSelectedCertTypeId(null);
        }}
      />

      <EditCertificationModal
        certificationType={editCertType}
        isOpen={!!editCertType}
        onClose={() => setEditCertTypeId(null)}
      />
    </div>
  );
}
