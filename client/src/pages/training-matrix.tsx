import { useState } from "react";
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
import type { ActiveView, CertificationType, Employee, EmployeeCertification } from "@/components/training/trainingTypes";
import { useAuth } from "@/hooks/useAuth";
import { usePermissions } from "@/hooks/usePermissions";

export default function TrainingMatrix() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const canManage = can("training.manage");
  const [activeView, setActiveView] = useState<ActiveView>("dashboard");
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  // Inactive employees are hidden everywhere in the matrix unless this is on.
  const [showInactive, setShowInactive] = useState(false);
  const [isAddEmployeeModalOpen, setIsAddEmployeeModalOpen] = useState(false);
  const [isAddCertificationModalOpen, setIsAddCertificationModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [isEmployeeDetailsOpen, setIsEmployeeDetailsOpen] = useState(false);
  const [selectedCertType, setSelectedCertType] = useState<CertificationType | null>(null);
  const [isCertDetailsOpen, setIsCertDetailsOpen] = useState(false);
  const [isEditCertModalOpen, setIsEditCertModalOpen] = useState(false);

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

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-900 dark:to-gray-800 p-4 md:p-8">
      <PageHeader 
        activeView={activeView} 
        setActiveView={setActiveView}
        onAddTraining={canManage ? () => setIsAddCertificationModalOpen(true) : undefined}
        onAddEmployee={canManage ? () => setIsAddEmployeeModalOpen(true) : undefined}
        onImport={canManage ? () => setIsImportModalOpen(true) : undefined}
        employees={employees}
        certifications={certifications}
      />
      
      <div className="mt-8">
        {isLoading ? (
          <div className="bg-white dark:bg-muted rounded-lg shadow p-6">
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
                certifications={certifications}
                certificationTypes={certificationTypes}
                onAddTraining={canManage ? () => setIsAddCertificationModalOpen(true) : undefined}
                onViewEmployees={(filter) => {
                  setActiveView("employees");
                  setStatusFilter(filter);
                }}
                onEmployeeClick={(employee) => {
                  setSelectedEmployee(employee);
                  setIsEmployeeDetailsOpen(true);
                }}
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
                onEmployeeClick={(employee) => {
                  setSelectedEmployee(employee);
                  setIsEmployeeDetailsOpen(true);
                }}
              />
            )}
            {activeView === "certifications" && (
              <CertificationsView 
                certificationTypes={certificationTypes}
                certifications={certifications}
                showInactive={showInactive}
                setShowInactive={setShowInactive}
                onCertTypeClick={(certType) => {
                  setSelectedCertType(certType);
                  setIsCertDetailsOpen(true);
                }}
                onEditCertType={canManage ? (certType) => {
                  setSelectedCertType(certType);
                  setIsEditCertModalOpen(true);
                } : undefined}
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

      <EmployeeDetailsPanel
        employee={selectedEmployee}
        certifications={certifications}
        isOpen={isEmployeeDetailsOpen}
        onClose={() => {
          setIsEmployeeDetailsOpen(false);
          setSelectedEmployee(null);
        }}
      />

      <CertificationDetailsPanel
        certificationType={selectedCertType}
        isOpen={isCertDetailsOpen}
        onClose={() => {
          setIsCertDetailsOpen(false);
          setSelectedCertType(null);
        }}
      />

      <EditCertificationModal
        certificationType={selectedCertType}
        isOpen={isEditCertModalOpen}
        onClose={() => {
          setIsEditCertModalOpen(false);
          setSelectedCertType(null);
        }}
      />
    </div>
  );
}
