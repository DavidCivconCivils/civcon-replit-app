import { UseFormReturn } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { HelpTooltip, HELP_CONTENT } from "@/components/ui/help-tooltip";
import { deliveryDisplay } from "@shared/delivery";
import { FormValues } from "./requisitionFormSchema";
import { ProjectAddressPicker } from "./ProjectAddressPicker";

interface RequisitionDeliveryFieldsProps {
  form: UseFormReturn<FormValues>;
  projects: any[];
  watchedProjectId: number | undefined;
  watchedDeliveryMethod: FormValues["deliveryMethod"];
}

export function RequisitionDeliveryFields({
  form,
  projects,
  watchedProjectId,
  watchedDeliveryMethod,
}: RequisitionDeliveryFieldsProps) {
  const display = deliveryDisplay(watchedDeliveryMethod);

  return (
    <div className="mt-6">
      <h4 className="text-md font-medium text-foreground mb-2">Delivery Information</h4>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormField
          control={form.control}
          name="deliveryMethod"
          render={({ field }) => (
            <FormItem>
              <div className="flex items-center gap-2">
                <FormLabel>Delivery Method <span className="text-red-500">*</span></FormLabel>
                <HelpTooltip 
                  content={HELP_CONTENT.fields.deliveryMethod}
                  side="right"
                />
              </div>
              <Select 
                onValueChange={field.onChange} 
                value={field.value}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select delivery method" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="delivered">Delivered</SelectItem>
                  <SelectItem value="collected">Collected</SelectItem>
                  <SelectItem value="issue_po">Issue of PO</SelectItem>
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="deliveryDate"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                {display.dateLabel} 
                <span className="text-red-500">*</span>
              </FormLabel>
              <FormControl>
                <Input type="date" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        {display.hasAddress && (
          <FormField
            control={form.control}
            name="deliveryAddress"
            render={({ field }) => (
              <FormItem className="md:col-span-2">
                <FormLabel>Delivery Address <span className="text-red-500">*</span></FormLabel>
                <ProjectAddressPicker
                  project={projects.find((p: any) => p.id === watchedProjectId)}
                  address={field.value ?? ""}
                  locationId={form.watch("projectDeliveryAddressId")}
                  onSelect={({ locationId, address, instructions }) => {
                    // Instructions that came from the previous location don't carry over
                    if (form.getValues("projectDeliveryAddressId")) form.setValue("deliveryInstructions", "");
                    if (instructions) form.setValue("deliveryInstructions", instructions);
                    form.setValue("projectDeliveryAddressId", locationId, { shouldDirty: true });
                    form.setValue("deliveryAddress", address, { shouldDirty: true, shouldValidate: true });
                  }}
                />
                <FormMessage />
              </FormItem>
            )}
          />
        )}

        <div className="md:col-span-2">
          <FormField
            control={form.control}
            name="deliveryInstructions"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {display.instructionsLabel}
                </FormLabel>
                <FormControl>
                  <Textarea rows={3} {...field} value={field.value ?? ""} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      </div>
    </div>
  );
}
