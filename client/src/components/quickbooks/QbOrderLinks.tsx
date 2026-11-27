// The two links QuickBooks needs before it takes a PO: the supplier and the project.
import ProjectCustomerPicker from "@/components/requisitions/ProjectCustomerPicker";
import type { QbOrderCoding } from "@/hooks/useQbOrderCoding";
import { PROJECT_FIELD_ID, type SupplierChoice } from "@/lib/qbLineCoding";
import QbSupplierChoice from "./QbSupplierChoice";

interface Props {
  qb: QbOrderCoding;
  projectId: number;
  choice: SupplierChoice;
  onChoice: (choice: SupplierChoice) => void;
  orderWord: string;
}

export default function QbOrderLinks({ qb, projectId, choice, onChoice, orderWord }: Props) {
  return (
    <div className="mb-4 grid gap-3">
      <QbSupplierChoice supplier={qb.supplier} choice={choice} onChange={onChoice} orderWord={orderWord} />
      {qb.projectNeedsLink && (
        <div id={PROJECT_FIELD_ID} className="rounded-lg">
          <ProjectCustomerPicker key={projectId} projectId={projectId} />
        </div>
      )}
    </div>
  );
}
