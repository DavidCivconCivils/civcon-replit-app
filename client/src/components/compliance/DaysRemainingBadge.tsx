import { Badge } from "@/components/ui/badge";
import { getDaysRemaining } from "./complianceTypes";

export function DaysRemainingBadge({ expiryDate, replaced = false }: { expiryDate: string; replaced?: boolean }) {
  const days = getDaysRemaining(expiryDate);

  if (replaced && days < 0) {
    return <Badge variant="secondary" title="A newer document of this type has replaced it">Replaced</Badge>;
  }

  if (days < 0) {
    return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">Expired</Badge>;
  }
  if (days === 0) {
    return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">Today</Badge>;
  }
  if (days <= 30) {
    return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">{days}d</Badge>;
  }
  if (days <= 60) {
    return (
      <Badge className="bg-yellow-100 text-yellow-800 hover:bg-yellow-100">
        {days}d
      </Badge>
    );
  }
  return (
    <Badge className="bg-green-100 text-green-800 hover:bg-green-100">
      {days}d
    </Badge>
  );
}
