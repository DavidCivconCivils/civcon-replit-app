import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Textarea,
} from "civcon-ui";

export function Confirm() {
  return (
    <Dialog open>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Send PO-1187 to Hanson Aggregates?</DialogTitle>
          <DialogDescription>
            The purchase order PDF will be emailed to accounts@hanson.example and
            the order marked as issued. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="po-note">Note to supplier (optional)</Label>
            <Textarea
              id="po-note"
              defaultValue="Please confirm the delivery slot for the 21st."
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="po-cc">CC</Label>
            <Input id="po-cc" defaultValue="site.manager@civcon.example" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline">Cancel</Button>
          <Button>Send order</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
