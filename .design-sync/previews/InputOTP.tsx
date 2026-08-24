import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
  Label,
} from "civcon-ui";

export function Basic() {
  return (
    <InputOTP maxLength={6} value="481920" onChange={() => {}}>
      <InputOTPGroup>
        <InputOTPSlot index={0} />
        <InputOTPSlot index={1} />
        <InputOTPSlot index={2} />
        <InputOTPSlot index={3} />
        <InputOTPSlot index={4} />
        <InputOTPSlot index={5} />
      </InputOTPGroup>
    </InputOTP>
  );
}

export function Empty() {
  return (
    <div className="space-y-3">
      <Label htmlFor="approval-code">Approval code</Label>
      <InputOTP id="approval-code" maxLength={6} value="" onChange={() => {}}>
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
          <InputOTPSlot index={3} />
          <InputOTPSlot index={4} />
          <InputOTPSlot index={5} />
        </InputOTPGroup>
      </InputOTP>
      <p className="text-sm text-muted-foreground">
        Enter the six-digit code emailed to the Financial Controller to release
        purchase order PO-1187.
      </p>
    </div>
  );
}

export function Grouped() {
  return (
    <InputOTP maxLength={6} value="4819" onChange={() => {}}>
      <InputOTPGroup>
        <InputOTPSlot index={0} />
        <InputOTPSlot index={1} />
        <InputOTPSlot index={2} />
      </InputOTPGroup>
      <InputOTPSeparator />
      <InputOTPGroup>
        <InputOTPSlot index={3} />
        <InputOTPSlot index={4} />
        <InputOTPSlot index={5} />
      </InputOTPGroup>
    </InputOTP>
  );
}

export function Disabled() {
  return (
    <div className="space-y-3">
      <Label htmlFor="expired-code">Approval code (expired)</Label>
      <InputOTP
        id="expired-code"
        maxLength={6}
        value="4819"
        onChange={() => {}}
        disabled
      >
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
          <InputOTPSlot index={3} />
          <InputOTPSlot index={4} />
          <InputOTPSlot index={5} />
        </InputOTPGroup>
      </InputOTP>
      <p className="text-sm text-destructive">
        This code has expired. Request a new one from Finance.
      </p>
    </div>
  );
}
