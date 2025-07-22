import { Info } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function SupplierUpdateCascadeInfo() {
  return (
    <Alert className="mb-4">
      <Info className="h-4 w-4" />
      <AlertDescription>
        <strong>Automatic Updates:</strong> When you update supplier information, the changes will automatically appear in:
        <ul className="mt-2 list-disc list-inside space-y-1">
          <li>All existing requisitions linked to this supplier</li>
          <li>All purchase orders created from those requisitions</li>
          <li>The supplier's main depot contact details</li>
          <li>All future documents and emails</li>
        </ul>
        This ensures data consistency across your entire procurement system.
      </AlertDescription>
    </Alert>
  );
}