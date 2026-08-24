import { Calendar } from "civcon-ui";

const MAY_2025 = new Date(2025, 4, 1);
const DELIVERY_DATE = new Date(2025, 4, 21);

export function Basic() {
  return (
    <Calendar
      mode="single"
      selected={DELIVERY_DATE}
      defaultMonth={MAY_2025}
      today={new Date(2025, 4, 15)}
      className="rounded-lg border border-border"
    />
  );
}

export function DeliveryWindow() {
  return (
    <Calendar
      mode="range"
      selected={{ from: new Date(2025, 4, 19), to: new Date(2025, 4, 23) }}
      defaultMonth={MAY_2025}
      today={new Date(2025, 4, 15)}
      className="rounded-lg border border-border"
    />
  );
}

export function WithDisabledDays() {
  return (
    <Calendar
      mode="single"
      selected={new Date(2025, 4, 20)}
      defaultMonth={MAY_2025}
      today={new Date(2025, 4, 15)}
      disabled={[{ dayOfWeek: [0, 6] }, { before: new Date(2025, 4, 15) }]}
      className="rounded-lg border border-border"
    />
  );
}

export function TwoMonths() {
  return (
    <Calendar
      mode="range"
      numberOfMonths={2}
      selected={{ from: new Date(2025, 4, 27), to: new Date(2025, 5, 6) }}
      defaultMonth={MAY_2025}
      today={new Date(2025, 4, 15)}
      className="rounded-lg border border-border"
    />
  );
}
