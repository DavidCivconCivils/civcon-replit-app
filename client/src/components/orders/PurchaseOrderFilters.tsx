import { Project, Supplier } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export interface PurchaseOrderFilterValues {
  status: string;
  supplier: string;
  project: string;
  approvedBy: string;
  worksType: string;
  quickbooks: string;
}

export const EMPTY_PO_FILTERS: PurchaseOrderFilterValues = {
  status: "all",
  supplier: "all",
  project: "all",
  approvedBy: "all",
  worksType: "all",
  quickbooks: "all",
};

interface PurchaseOrderFiltersProps {
  values: PurchaseOrderFilterValues;
  onChange: (values: PurchaseOrderFilterValues) => void;
  onClear: () => void;
  suppliers: Supplier[];
  projects: Project[];
  approvers: { id: string; name: string }[];
}

function FilterSelect({
  id,
  label,
  value,
  onValueChange,
  children,
}: {
  id: string;
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-foreground mb-1">
        {label}
      </label>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger id={id}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}

export default function PurchaseOrderFilters({ values, onChange, onClear, suppliers, projects, approvers }: PurchaseOrderFiltersProps) {
  const set = (key: keyof PurchaseOrderFilterValues) => (value: string) => onChange({ ...values, [key]: value });
  return (
    <div className="border-t pt-4 mt-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <FilterSelect id="po-filter-status" label="Status" value={values.status} onValueChange={set("status")}>
          <SelectItem value="all">All Statuses</SelectItem>
          <SelectItem value="pending">Pending</SelectItem>
          <SelectItem value="issued">Issued</SelectItem>
          <SelectItem value="cancelled">Cancelled</SelectItem>
        </FilterSelect>

        <FilterSelect id="po-filter-supplier" label="Supplier" value={values.supplier} onValueChange={set("supplier")}>
          <SelectItem value="all">All Suppliers</SelectItem>
          {suppliers.map((supplier) => (
            <SelectItem key={supplier.id} value={supplier.id.toString()}>
              {supplier.name}
            </SelectItem>
          ))}
        </FilterSelect>

        <FilterSelect id="po-filter-project" label="Project" value={values.project} onValueChange={set("project")}>
          <SelectItem value="all">All Projects</SelectItem>
          {projects.map((project) => (
            <SelectItem key={project.id} value={project.id.toString()}>
              {project.contractNumber ? `${project.contractNumber} - ${project.name}` : project.name}
            </SelectItem>
          ))}
        </FilterSelect>

        <FilterSelect id="po-filter-approved-by" label="Approved By" value={values.approvedBy} onValueChange={set("approvedBy")}>
          <SelectItem value="all">All Users</SelectItem>
          {approvers.map((approver) => (
            <SelectItem key={approver.id} value={approver.id}>
              {approver.name}
            </SelectItem>
          ))}
        </FilterSelect>

        <FilterSelect id="po-filter-works-type" label="Works Type" value={values.worksType} onValueChange={set("worksType")}>
          <SelectItem value="all">All Works Types</SelectItem>
          <SelectItem value="normal_works">Normal Works</SelectItem>
          <SelectItem value="ce">CE</SelectItem>
        </FilterSelect>

        <FilterSelect id="po-filter-quickbooks" label="QuickBooks" value={values.quickbooks} onValueChange={set("quickbooks")}>
          <SelectItem value="all">Any</SelectItem>
          <SelectItem value="attention">Needs attention</SelectItem>
          <SelectItem value="in">In QuickBooks</SelectItem>
        </FilterSelect>

        <div className="flex items-end">
          <Button variant="outline" onClick={onClear}>
            Clear Filters
          </Button>
        </div>
      </div>
    </div>
  );
}
