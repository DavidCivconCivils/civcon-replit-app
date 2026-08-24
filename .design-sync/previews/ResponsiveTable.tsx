import {
  Badge,
  Button,
  ResponsiveTable,
  ResponsiveTableActions,
  ResponsiveTableBody,
  ResponsiveTableCell,
  ResponsiveTableHeader,
  ResponsiveTableHeaderCell,
  ResponsiveTableRow,
} from "civcon-ui";
import { Eye, Mail } from "lucide-react";

export function PurchaseOrders() {
  return (
    <ResponsiveTable minWidth={640}>
      <ResponsiveTableHeader>
        <ResponsiveTableRow>
          <ResponsiveTableHeaderCell essential>PO #</ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell essential>
            Supplier
          </ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell hideOnMobile>
            Issue date
          </ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell hideOnTablet>
            Project contract
          </ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell essential>Total</ResponsiveTableHeaderCell>
        </ResponsiveTableRow>
      </ResponsiveTableHeader>
      <ResponsiveTableBody>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-mono font-medium">
            PO-2041
          </ResponsiveTableCell>
          <ResponsiveTableCell essential>Hanson Aggregates</ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile>14 May 2025</ResponsiveTableCell>
          <ResponsiveTableCell hideOnTablet className="font-mono">
            CIV-2024-118
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-medium tabular-nums">
            £18,420.00
          </ResponsiveTableCell>
        </ResponsiveTableRow>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-mono font-medium">
            PO-2042
          </ResponsiveTableCell>
          <ResponsiveTableCell essential>Speedy Hire</ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile>16 May 2025</ResponsiveTableCell>
          <ResponsiveTableCell hideOnTablet className="font-mono">
            CIV-2025-004
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-medium tabular-nums">
            £4,975.50
          </ResponsiveTableCell>
        </ResponsiveTableRow>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-mono font-medium">
            PO-2043
          </ResponsiveTableCell>
          <ResponsiveTableCell essential>Travis Perkins</ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile>19 May 2025</ResponsiveTableCell>
          <ResponsiveTableCell hideOnTablet className="font-mono">
            CIV-2025-011
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-medium tabular-nums">
            £2,310.75
          </ResponsiveTableCell>
        </ResponsiveTableRow>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-mono font-medium">
            PO-2044
          </ResponsiveTableCell>
          <ResponsiveTableCell essential>Jewson</ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile>21 May 2025</ResponsiveTableCell>
          <ResponsiveTableCell hideOnTablet className="font-mono">
            CIV-2025-020
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-medium tabular-nums">
            £9,860.00
          </ResponsiveTableCell>
        </ResponsiveTableRow>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-mono font-medium">
            PO-2045
          </ResponsiveTableCell>
          <ResponsiveTableCell essential>
            Aggregate Industries
          </ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile>23 May 2025</ResponsiveTableCell>
          <ResponsiveTableCell hideOnTablet className="font-mono">
            CIV-2024-118
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-medium tabular-nums">
            £31,204.10
          </ResponsiveTableCell>
        </ResponsiveTableRow>
      </ResponsiveTableBody>
    </ResponsiveTable>
  );
}

export function WithStatusAndActions() {
  return (
    <ResponsiveTable minWidth={720}>
      <ResponsiveTableHeader>
        <ResponsiveTableRow>
          <ResponsiveTableHeaderCell essential>
            Requisition #
          </ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell hideOnMobile>
            Raised by
          </ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell essential>
            Status
          </ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell essential>Value</ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell essential className="text-right">
            Actions
          </ResponsiveTableHeaderCell>
        </ResponsiveTableRow>
      </ResponsiveTableHeader>
      <ResponsiveTableBody>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-mono font-medium">
            REQ-1187
          </ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile>Daniel Okafor</ResponsiveTableCell>
          <ResponsiveTableCell essential>
            <Badge variant="secondary">Awaiting FC</Badge>
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-medium tabular-nums">
            £6,120.00
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="text-right">
            <ResponsiveTableActions>
              <Button size="sm" variant="ghost">
                <Eye className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="ghost">
                <Mail className="h-4 w-4" />
              </Button>
            </ResponsiveTableActions>
          </ResponsiveTableCell>
        </ResponsiveTableRow>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-mono font-medium">
            REQ-1188
          </ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile>Megan Ellis</ResponsiveTableCell>
          <ResponsiveTableCell essential>
            <Badge variant="outline">Pending PO</Badge>
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-medium tabular-nums">
            £14,880.40
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="text-right">
            <ResponsiveTableActions>
              <Button size="sm" variant="ghost">
                <Eye className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="ghost">
                <Mail className="h-4 w-4" />
              </Button>
            </ResponsiveTableActions>
          </ResponsiveTableCell>
        </ResponsiveTableRow>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-mono font-medium">
            REQ-1189
          </ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile>Sarah Whitfield</ResponsiveTableCell>
          <ResponsiveTableCell essential>
            <Badge>Approved</Badge>
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-medium tabular-nums">
            £2,455.00
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="text-right">
            <ResponsiveTableActions>
              <Button size="sm" variant="ghost">
                <Eye className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="ghost">
                <Mail className="h-4 w-4" />
              </Button>
            </ResponsiveTableActions>
          </ResponsiveTableCell>
        </ResponsiveTableRow>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-mono font-medium">
            REQ-1190
          </ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile>Ian Brackley</ResponsiveTableCell>
          <ResponsiveTableCell essential>
            <Badge variant="destructive">Rejected</Badge>
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-medium tabular-nums">
            £790.25
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="text-right">
            <ResponsiveTableActions>
              <Button size="sm" variant="ghost">
                <Eye className="h-4 w-4" />
              </Button>
              <Button size="sm" variant="ghost">
                <Mail className="h-4 w-4" />
              </Button>
            </ResponsiveTableActions>
          </ResponsiveTableCell>
        </ResponsiveTableRow>
      </ResponsiveTableBody>
    </ResponsiveTable>
  );
}

export function CompactProjectList() {
  return (
    <ResponsiveTable minWidth={520}>
      <ResponsiveTableHeader>
        <ResponsiveTableRow>
          <ResponsiveTableHeaderCell essential>
            Project name
          </ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell essential>
            Contract #
          </ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell hideOnMobile>
            Start date
          </ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell essential>
            Status
          </ResponsiveTableHeaderCell>
        </ResponsiveTableRow>
      </ResponsiveTableHeader>
      <ResponsiveTableBody>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-semibold">
            Ravenswood Viaduct
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-mono text-muted-foreground">
            CIV-2024-118
          </ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile className="text-muted-foreground">
            04 Nov 2024
          </ResponsiveTableCell>
          <ResponsiveTableCell essential>
            <Badge>Live</Badge>
          </ResponsiveTableCell>
        </ResponsiveTableRow>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-semibold">
            A38 Culvert Renewal
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-mono text-muted-foreground">
            CIV-2025-004
          </ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile className="text-muted-foreground">
            13 Jan 2025
          </ResponsiveTableCell>
          <ResponsiveTableCell essential>
            <Badge>Live</Badge>
          </ResponsiveTableCell>
        </ResponsiveTableRow>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-semibold">
            Tyneside Depot Yard
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-mono text-muted-foreground">
            CIV-2025-011
          </ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile className="text-muted-foreground">
            03 Mar 2025
          </ResponsiveTableCell>
          <ResponsiveTableCell essential>
            <Badge variant="secondary">On hold</Badge>
          </ResponsiveTableCell>
        </ResponsiveTableRow>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-semibold">
            Kirkstall Footbridge
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-mono text-muted-foreground">
            CIV-2025-020
          </ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile className="text-muted-foreground">
            28 Apr 2025
          </ResponsiveTableCell>
          <ResponsiveTableCell essential>
            <Badge variant="outline">Tendering</Badge>
          </ResponsiveTableCell>
        </ResponsiveTableRow>
        <ResponsiveTableRow>
          <ResponsiveTableCell essential className="font-semibold">
            Bristol West Access Road
          </ResponsiveTableCell>
          <ResponsiveTableCell essential className="font-mono text-muted-foreground">
            CIV-2025-027
          </ResponsiveTableCell>
          <ResponsiveTableCell hideOnMobile className="text-muted-foreground">
            19 May 2025
          </ResponsiveTableCell>
          <ResponsiveTableCell essential>
            <Badge>Live</Badge>
          </ResponsiveTableCell>
        </ResponsiveTableRow>
      </ResponsiveTableBody>
    </ResponsiveTable>
  );
}

export function EmptyResult() {
  return (
    <ResponsiveTable minWidth={520}>
      <ResponsiveTableHeader>
        <ResponsiveTableRow>
          <ResponsiveTableHeaderCell essential>
            Supplier
          </ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell essential>
            Category
          </ResponsiveTableHeaderCell>
          <ResponsiveTableHeaderCell hideOnMobile>
            Depot
          </ResponsiveTableHeaderCell>
        </ResponsiveTableRow>
      </ResponsiveTableHeader>
      <ResponsiveTableBody>
        <ResponsiveTableRow>
          <ResponsiveTableCell
            essential
            colSpan={3}
            className="text-center text-muted-foreground"
          >
            No suppliers match the current filters.
          </ResponsiveTableCell>
        </ResponsiveTableRow>
      </ResponsiveTableBody>
    </ResponsiveTable>
  );
}
