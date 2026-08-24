import {
  Button,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Textarea,
} from "civcon-ui";
import { useForm } from "react-hook-form";

export function SupplierDetails() {
  const form = useForm({
    defaultValues: {
      name: "Hanson Aggregates",
      email: "accounts@hanson.example",
      contactPerson: "Rachel Trent",
      address: "Unit 4, Ravenswood Industrial Estate, Leeds LS10 2QP",
    },
  });

  return (
    <Form {...form}>
      <form className="w-80 space-y-4">
        <FormField
          control={form.control}
          name="name"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Supplier name</FormLabel>
              <FormControl>
                <Input placeholder="Enter supplier name" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input type="email" placeholder="supplier@example.com" {...field} />
              </FormControl>
              <FormDescription>
                Purchase orders are emailed to this address.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="address"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Address</FormLabel>
              <FormControl>
                <Textarea className="resize-none" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline">
            Cancel
          </Button>
          <Button type="submit">Save supplier</Button>
        </div>
      </form>
    </Form>
  );
}

export function ValidationErrors() {
  const form = useForm({
    defaultValues: { email: "accounts@hanson", accountNumber: "" },
    errors: {
      email: {
        type: "pattern",
        message:
          "Invalid email format. Please enter a valid email address (e.g. name@example.com)",
      },
      accountNumber: { type: "required", message: "Account number is required" },
    },
  });

  return (
    <Form {...form}>
      <form className="w-80 space-y-4">
        <FormField
          control={form.control}
          name="email"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Email</FormLabel>
              <FormControl>
                <Input type="email" {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="accountNumber"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Account number</FormLabel>
              <FormControl>
                <Input placeholder="e.g. HAN-00412" {...field} />
              </FormControl>
              <FormDescription>
                Shown on every purchase order raised against this supplier.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      </form>
    </Form>
  );
}

export function RequisitionLine() {
  const form = useForm({
    defaultValues: {
      description: "C32/40 ready-mix concrete, 6m3 loads",
      quantity: "12",
      unitPrice: "148.50",
      notes: "Deliver to the north compound gate, 07:00 slot.",
    },
  });

  return (
    <Form {...form}>
      <form className="w-80 space-y-4">
        <FormField
          control={form.control}
          name="description"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Item description</FormLabel>
              <FormControl>
                <Input {...field} />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="quantity"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Quantity</FormLabel>
                <FormControl>
                  <Input type="number" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="unitPrice"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Unit price (£)</FormLabel>
                <FormControl>
                  <Input type="number" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <FormField
          control={form.control}
          name="notes"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Delivery notes</FormLabel>
              <FormControl>
                <Textarea className="resize-none" {...field} />
              </FormControl>
              <FormDescription>Passed through to the supplier PDF.</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      </form>
    </Form>
  );
}
