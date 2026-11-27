import { UseFormReturn } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { HelpTooltip, HELP_CONTENT } from "@/components/ui/help-tooltip";
import { FormValues, buildProjectAddress } from "./requisitionFormSchema";

interface RequisitionDeliveryFieldsProps {
  form: UseFormReturn<FormValues>;
  projects: any[];
  projectDeliveryAddresses: any[];
  watchedProjectId: number | undefined;
  watchedDeliveryMethod: FormValues["deliveryMethod"];
}

export function RequisitionDeliveryFields({
  form,
  projects,
  projectDeliveryAddresses,
  watchedProjectId,
  watchedDeliveryMethod,
}: RequisitionDeliveryFieldsProps) {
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
                {watchedDeliveryMethod === "issue_po" ? "Required By" : watchedDeliveryMethod === "collected" ? "Collection Date" : "Delivery Date"} 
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

      {/* Project Delivery Address Selection - Only show for delivered method */}
      {watchedProjectId && watchedDeliveryMethod === "delivered" && (
        <div className="mt-4">
          <FormField
            control={form.control}
            name="projectDeliveryAddressId"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Delivery Location</FormLabel>
                <Select 
                  onValueChange={(value) => {
                    const addressId = value ? parseInt(value) : undefined;
                    field.onChange(addressId);

                    // Update delivery address based on selection
                    if (addressId) {
                      if (addressId === -1) {
                        // Project main address selected
                        const selectedProject = projects.find((p: any) => p.id === watchedProjectId);
                        if (selectedProject) {
                          form.setValue("deliveryAddress", buildProjectAddress(selectedProject) || selectedProject.address || "");
                          form.setValue("deliveryInstructions", "");
                        }
                      } else {
                        // Phase-specific address selected
                        const selectedAddress = projectDeliveryAddresses.find((addr: any) => addr.id === addressId);
                        if (selectedAddress) {
                          const addressParts = [];
                          if (selectedAddress.address) {
                            addressParts.push(selectedAddress.address);
                          }
                          if (selectedAddress.what3words) {
                            addressParts.push(`What3Words: ${selectedAddress.what3words}`);
                          }
                          // Carry this location's own site contact, as the main-project address does.
                          const contactParts = [
                            selectedAddress.siteContactName && `Contact: ${selectedAddress.siteContactName}`,
                            selectedAddress.siteContactPhone && `Phone: ${selectedAddress.siteContactPhone}`,
                          ].filter(Boolean);
                          if (contactParts.length) addressParts.push(contactParts.join(", "));
                          form.setValue("deliveryAddress", addressParts.join(", "));

                          // Set delivery instructions if available
                          if ((selectedAddress as any).deliveryInstructions) {
                            form.setValue("deliveryInstructions", (selectedAddress as any).deliveryInstructions);
                          }
                        }
                      }
                    }
                  }}
                  value={field.value?.toString()}
                >
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="Select delivery location/phase" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    {/* Project main address as first option */}
                    {(() => {
                      const selectedProject = projects.find((p: any) => p.id === watchedProjectId);
                      return selectedProject ? (
                        <SelectItem key="main-address" value="-1">
                          <div className="flex flex-col">
                            <span className="font-medium">Main Project Address</span>
                            <span className="text-sm text-muted-foreground">
                              {selectedProject.name} - {selectedProject.address}
                            </span>
                          </div>
                        </SelectItem>
                      ) : null;
                    })()}

                    {/* Phase-specific addresses (excluding collection addresses) */}
                    {projectDeliveryAddresses
                      .filter((addr: any) => addr.isActive !== false && !addr.isCollection)
                      .sort((a: any, b: any) => (a.sortOrder || 0) - (b.sortOrder || 0))
                      .map((address: any) => (
                      <SelectItem key={address.id} value={address.id.toString()}>
                        <div className="flex flex-col">
                          <span className="font-medium">{address.name}</span>
                          {address.description && (
                            <span className="text-sm text-muted-foreground">{address.description}</span>
                          )}
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
        {watchedDeliveryMethod !== "issue_po" && (
          <FormField
            control={form.control}
            name="deliveryAddress"
            render={({ field }) => (
              <FormItem>
                <FormLabel>
                  {watchedDeliveryMethod === "collected" ? "Collection Address" : "Delivery Address"} 
                  <span className="text-red-500">*</span>
                </FormLabel>
                <FormControl>
                  <Input 
                    {...field} 
                    readOnly={watchedDeliveryMethod === "collected"}
                    className={watchedDeliveryMethod === "collected" ? "bg-muted" : ""}
                    placeholder={watchedDeliveryMethod === "delivered" ? "Project address will be prefilled, but you can edit it" : "Collection address"}
                  />
                </FormControl>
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
                  {watchedDeliveryMethod === "issue_po" ? "Notes" : watchedDeliveryMethod === "collected" ? "Collection Instructions" : "Delivery Instructions"}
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
