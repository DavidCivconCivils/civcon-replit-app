import { UseFormReturn } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Checkbox } from "@/components/ui/checkbox";
import { formatCurrency } from "@/lib/utils";
import { ArrowLeft, Send } from "lucide-react";
import { deliveryDisplay } from "@shared/delivery";
import { FormValues } from "./requisitionFormSchema";

interface RequisitionReviewStepProps {
  form: UseFormReturn<FormValues>;
  user: any;
  projects: any[];
  filteredSuppliers: any[];
  isPending: boolean;
  onBack: () => void;
  onSubmitAndEmail: () => void;
}

export function RequisitionReviewStep({
  form,
  user,
  projects,
  filteredSuppliers,
  isPending,
  onBack,
  onSubmitAndEmail,
}: RequisitionReviewStepProps) {
  return (
    <>
      <h3 className="text-lg font-medium text-foreground">Review & Submit</h3>

      <div className="bg-background p-4 rounded-md shadow-sm border">
        <h4 className="text-md font-medium mb-2">Requisition Summary</h4>
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h5 className="text-sm font-medium mb-1">Project</h5>
              <p className="text-sm">
                {projects.find(p => p.id === form.getValues("projectId"))?.name || "Not selected"}
              </p>
            </div>
            <div>
              <h5 className="text-sm font-medium mb-1">Supplier</h5>
              <p className="text-sm">
                {filteredSuppliers.find(s => s.id === form.getValues("supplierId"))?.name || "Not selected"}
              </p>
            </div>
            <div>
              <h5 className="text-sm font-medium mb-1">Request Date</h5>
              <p className="text-sm">{form.getValues("requestDate")}</p>
            </div>
            <div>
              <h5 className="text-sm font-medium mb-1">{deliveryDisplay(form.getValues("deliveryMethod")).dateLabel}</h5>
              <p className="text-sm">{form.getValues("deliveryDate")}</p>
            </div>
            <div>
              <h5 className="text-sm font-medium mb-1">
                {deliveryDisplay(form.getValues("deliveryMethod")).hasAddress ? "Delivery Address" : "Delivery Method"}
              </h5>
              <p className="text-sm">
                {deliveryDisplay(form.getValues("deliveryMethod")).hasAddress ? form.getValues("deliveryAddress") : deliveryDisplay(form.getValues("deliveryMethod")).methodLabel}
              </p>
            </div>
            <div>
              <h5 className="text-sm font-medium mb-1">Requester</h5>
              <p className="text-sm">
                {user?.firstName && user?.lastName
                  ? `${user.firstName} ${user.lastName}`
                  : user?.email || "Unknown"}
              </p>
            </div>
            <div>
              <h5 className="text-sm font-medium mb-1">Works Type</h5>
              <p className="text-sm">
                {form.getValues("worksType") === "ce" ? "CE (Compensation Event)" :
                 form.getValues("worksType") === "normal_works" ? "Normal Works" : "Not selected"}
              </p>
            </div>
          </div>

          <div>
            <h5 className="text-sm font-medium mb-1">Items</h5>

            {/* Desktop Table View */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="min-w-full border border-border">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-2 py-1 text-left text-xs">#</th>
                    <th className="px-2 py-1 text-left text-xs">Description</th>
                    <th className="px-2 py-1 text-left text-xs">Quantity</th>
                    <th className="px-2 py-1 text-left text-xs">Unit</th>
                    <th className="px-2 py-1 text-left text-xs">Unit Price</th>
                    <th className="px-2 py-1 text-left text-xs">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {form.getValues("items").map((item, idx) => (
                    <tr key={idx} className="border-b border-border">
                      <td className="px-2 py-1 text-xs">{idx + 1}</td>
                      <td className="px-2 py-1 text-xs">{item.description}</td>
                      <td className="px-2 py-1 text-xs">{item.quantity}</td>
                      <td className="px-2 py-1 text-xs">{item.unit}</td>
                      <td className="px-2 py-1 text-xs">{formatCurrency(Number(item.unitPrice))}</td>
                      <td className="px-2 py-1 text-xs">{formatCurrency(Number(item.totalPrice))}</td>
                    </tr>
                  ))}
                  <tr>
                    <td colSpan={5} className="px-2 py-1 text-right text-xs font-medium">Total:</td>
                    <td className="px-2 py-1 text-xs font-medium">
                      {formatCurrency(parseFloat(form.getValues("totalAmount")))}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="sm:hidden space-y-3">
              {form.getValues("items").map((item, idx) => (
                <div key={idx} className="bg-card border border-border rounded-lg p-3">
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-sm font-medium text-muted-foreground">Item #{idx + 1}</span>
                    <span className="text-sm font-medium text-foreground">
                      {formatCurrency(Number(item.totalPrice))}
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-medium text-foreground">{item.description}</div>
                    <div className="text-xs text-muted-foreground">
                      {item.quantity} × {item.unit} @ {formatCurrency(Number(item.unitPrice))}
                    </div>
                  </div>
                </div>
              ))}

              <div className="bg-muted border border-border rounded-lg p-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm font-semibold text-foreground">Total:</span>
                  <span className="text-sm font-semibold text-foreground">
                    {formatCurrency(parseFloat(form.getValues("totalAmount")))}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <FormField
        control={form.control}
        name="terms"
        render={({ field }) => (
          <FormItem className="flex flex-row items-start space-x-3 space-y-0 mt-6">
            <FormControl>
              <Checkbox 
                checked={field.value} 
                onCheckedChange={field.onChange} 
              />
            </FormControl>
            <div className="space-y-1 leading-none">
              <FormLabel>
                I agree to the terms and conditions <span className="text-red-500">*</span>
              </FormLabel>
              <p className="text-sm text-muted-foreground">
                By submitting this requisition, I confirm that all details are accurate and the items are required for the specified project.
              </p>
            </div>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="flex flex-col sm:flex-row sm:justify-between gap-3 mt-6">
        <Button 
          type="button" 
          variant="outline" 
          onClick={onBack}
          className="w-full sm:w-auto order-3 sm:order-1"
        >
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Items
        </Button>
        <div className="flex flex-col sm:flex-row gap-3 order-1 sm:order-2">
          <Button 
            type="submit" 
            variant="outline"
            disabled={isPending}
            className="w-full sm:w-auto"
          >
            {isPending ? (
              <>Submitting...</>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" />
                Submit Requisition
              </>
            )}
          </Button>
          <Button 
            type="button" 
            onClick={onSubmitAndEmail}
            disabled={isPending}
            className="bg-blue-600 hover:bg-blue-700 w-full sm:w-auto"
          >
            {isPending ? (
              <>Submitting...</>
            ) : (
              <>
                <Send className="mr-2 h-4 w-4" />
                Submit & Email to Finance
              </>
            )}
          </Button>
        </div>
      </div>
    </>
  );
}
