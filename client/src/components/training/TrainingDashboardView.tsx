import { Users, AlertCircle, XCircle } from "lucide-react";
import { getCertificationStatus } from "@/lib/utils";
import type { CertificationType, Employee, EmployeeCertification } from "./trainingTypes";

export function DashboardView({ employees, certifications, certificationTypes, onAddEmployee, onAddTraining, onViewExpired }: { 
  employees: Employee[]; 
  certifications: EmployeeCertification[];
  certificationTypes: CertificationType[];
  onAddEmployee?: () => void;
  onAddTraining?: () => void;
  onViewExpired: () => void;
}) {
  // Only count active employees for stats and alerts
  const activeEmployees = employees.filter(emp => emp.status === 'active');
  const activeEmployeeIds = new Set(activeEmployees.map(emp => emp.id));
  const activeCertifications = certifications.filter(cert => activeEmployeeIds.has(cert.employeeId));
  
  const stats = {
    totalEmployees: activeEmployees.length,
    expiringSoon: activeCertifications.filter(cert => getCertificationStatus(cert) === 'Expiring Soon').length,
    expired: activeCertifications.filter(cert => {
      const status = getCertificationStatus(cert);
      return status === 'Expired' || status === 'Revoked' || status === 'Suspended';
    }).length,
  };

  return (
    <div className="space-y-8">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        <MetricCard
          title="Total Employees"
          value={stats.totalEmployees}
          icon={<Users className="h-8 w-8" />}
          status="neutral"
          subtitle="In training matrix"
        />
        <MetricCard
          title="Expiring Soon"
          value={stats.expiringSoon}
          icon={<AlertCircle className="h-8 w-8" />}
          status="warning"
          subtitle="Within 30 days"
        />
        <MetricCard
          title="Expired"
          value={stats.expired}
          icon={<XCircle className="h-8 w-8" />}
          status="danger"
          subtitle="Need immediate renewal"
          showAction={stats.expired > 0}
          onAction={onViewExpired}
        />
      </div>

      <div className="bg-white dark:bg-muted rounded-2xl border-2 border-border dark:border-border shadow-sm p-8">
        <h2 className="text-2xl font-bold text-foreground dark:text-white mb-6">Certification Overview</h2>
        {certificationTypes.length === 0 ? (
          <EmptyState
            icon="🎓"
            title="No certification types configured"
            description="Get started by adding the certification types your employees need to track. You can customize validity periods and requirements for each role."
            actionLabel={onAddTraining ? "Add Certification" : undefined}
            onAction={onAddTraining}
          />
        ) : (
          <div className="text-center py-12 text-muted-foreground dark:text-muted-foreground">
            <p className="text-lg">Certification breakdown will be displayed here based on {certificationTypes.length} certification types.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function MetricCard({ title, value, icon, status, subtitle, showAction, onAction }: { 
  title: string; 
  value: number; 
  icon: React.ReactNode; 
  status: 'neutral' | 'warning' | 'danger';
  subtitle: string;
  showAction?: boolean;
  onAction?: () => void;
}) {
  const styles = {
    neutral: {
      card: 'bg-white dark:bg-muted border-border dark:border-border',
      iconBg: 'bg-blue-500',
      iconRing: 'ring-blue-100 dark:ring-blue-900/50',
      iconShadow: 'shadow-blue-500/30',
      number: 'text-foreground dark:text-white'
    },
    warning: {
      card: 'bg-gradient-to-br from-orange-50 via-orange-50/50 to-white dark:from-orange-900/20 dark:to-gray-800 border-orange-300 dark:border-orange-700 ring-2 ring-orange-100 dark:ring-orange-900/50',
      iconBg: 'bg-orange-500',
      iconRing: 'ring-orange-100 dark:ring-orange-900/50',
      iconShadow: 'shadow-orange-500/30',
      number: 'text-orange-900 dark:text-orange-200'
    },
    danger: {
      card: 'bg-gradient-to-br from-red-50 via-red-50/50 to-white dark:from-red-900/20 dark:to-gray-800 border-red-300 dark:border-red-700 ring-2 ring-red-100 dark:ring-red-900/50',
      iconBg: 'bg-red-500',
      iconRing: 'ring-red-100 dark:ring-red-900/50',
      iconShadow: 'shadow-red-500/30',
      number: 'text-red-900 dark:text-red-200'
    }
  };

  const style = styles[status];

  return (
    <div className={`
      rounded-2xl border-2 p-5 shadow-md
      ${style.card}
    `}>
      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center mb-4 shadow-md ${style.iconBg}`}>
        <div className="text-white">
          {icon}
        </div>
      </div>
      
      <p className="text-xs font-bold text-muted-foreground dark:text-muted-foreground uppercase tracking-wider mb-2">
        {title}
      </p>
      
      <p className={`text-6xl font-black tracking-tighter leading-none mb-2 ${style.number}`}>
        {value}
      </p>
      
      <p className="text-sm text-muted-foreground dark:text-muted-foreground font-medium mb-3">
        {subtitle}
      </p>

      {showAction && onAction && (
        <button 
          onClick={onAction}
          className="w-full mt-2 px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-semibold rounded-lg shadow-sm"
          data-testid="button-view-expired-details"
        >
          View Details
        </button>
      )}
    </div>
  );
}

export function EmptyState({ 
  icon, 
  title, 
  description, 
  actionLabel, 
  onAction 
}: {
  icon: string;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-4">
      <div className="mb-8">
        <div className="w-32 h-32 rounded-full bg-blue-100 dark:bg-blue-900/40 flex items-center justify-center shadow-md">
          <span className="text-6xl">{icon}</span>
        </div>
      </div>
      
      <h3 className="text-2xl font-bold text-foreground dark:text-white mb-3">
        {title}
      </h3>
      
      <p className="text-base text-muted-foreground dark:text-muted-foreground text-center max-w-md mb-8 leading-relaxed">
        {description}
      </p>
      
      {actionLabel && onAction && (
      <button 
        onClick={onAction}
        className="px-8 py-3.5 border-2 border-border dark:border-border text-foreground dark:text-muted-foreground hover:border-border dark:hover:border-border hover:bg-muted dark:hover:bg-muted/50 rounded-xl font-semibold text-lg"
      >
        {actionLabel}
      </button>
      )}
    </div>
  );
}
