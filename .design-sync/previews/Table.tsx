import {
  Badge,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "civcon-ui";

export function PurchaseOrders() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>PO #</TableHead>
          <TableHead>Supplier</TableHead>
          <TableHead>Project</TableHead>
          <TableHead>Issued</TableHead>
          <TableHead className="text-right">Total</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell className="font-mono font-medium">PO-2041</TableCell>
          <TableCell>Hanson Aggregates</TableCell>
          <TableCell>Ravenswood Viaduct</TableCell>
          <TableCell>14 May 2025</TableCell>
          <TableCell className="text-right tabular-nums">£18,420.00</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-mono font-medium">PO-2042</TableCell>
          <TableCell>Speedy Hire</TableCell>
          <TableCell>A38 Culvert Renewal</TableCell>
          <TableCell>16 May 2025</TableCell>
          <TableCell className="text-right tabular-nums">£4,975.50</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-mono font-medium">PO-2043</TableCell>
          <TableCell>Travis Perkins</TableCell>
          <TableCell>Tyneside Depot Yard</TableCell>
          <TableCell>19 May 2025</TableCell>
          <TableCell className="text-right tabular-nums">£2,310.75</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-mono font-medium">PO-2044</TableCell>
          <TableCell>Jewson</TableCell>
          <TableCell>Kirkstall Footbridge</TableCell>
          <TableCell>21 May 2025</TableCell>
          <TableCell className="text-right tabular-nums">£9,860.00</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-mono font-medium">PO-2045</TableCell>
          <TableCell>Aggregate Industries</TableCell>
          <TableCell>Ravenswood Viaduct</TableCell>
          <TableCell>23 May 2025</TableCell>
          <TableCell className="text-right tabular-nums">£31,204.10</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

export function WithStatusColumn() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Requisition #</TableHead>
          <TableHead>Raised by</TableHead>
          <TableHead>Delivery</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="text-right">Value</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell className="font-mono font-medium">REQ-1187</TableCell>
          <TableCell>Daniel Okafor</TableCell>
          <TableCell>02 Jun 2025</TableCell>
          <TableCell>
            <Badge variant="secondary">Awaiting FC</Badge>
          </TableCell>
          <TableCell className="text-right tabular-nums">£6,120.00</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-mono font-medium">REQ-1188</TableCell>
          <TableCell>Megan Ellis</TableCell>
          <TableCell>04 Jun 2025</TableCell>
          <TableCell>
            <Badge variant="outline">Pending PO</Badge>
          </TableCell>
          <TableCell className="text-right tabular-nums">£14,880.40</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-mono font-medium">REQ-1189</TableCell>
          <TableCell>Sarah Whitfield</TableCell>
          <TableCell>06 Jun 2025</TableCell>
          <TableCell>
            <Badge>Approved</Badge>
          </TableCell>
          <TableCell className="text-right tabular-nums">£2,455.00</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-mono font-medium">REQ-1190</TableCell>
          <TableCell>Ian Brackley</TableCell>
          <TableCell>09 Jun 2025</TableCell>
          <TableCell>
            <Badge variant="destructive">Rejected</Badge>
          </TableCell>
          <TableCell className="text-right tabular-nums">£790.25</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}

export function WithFooterAndCaption() {
  return (
    <Table>
      <TableCaption>
        Committed spend against the Ravenswood Viaduct package, May 2025.
      </TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Cost code</TableHead>
          <TableHead>Description</TableHead>
          <TableHead className="text-right">Qty</TableHead>
          <TableHead className="text-right">Net</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell className="font-mono">CC-1200</TableCell>
          <TableCell>C32/40 ready-mix concrete</TableCell>
          <TableCell className="text-right tabular-nums">42 m3</TableCell>
          <TableCell className="text-right tabular-nums">£5,880.00</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-mono">CC-1240</TableCell>
          <TableCell>B500B rebar, 16mm</TableCell>
          <TableCell className="text-right tabular-nums">6.4 t</TableCell>
          <TableCell className="text-right tabular-nums">£4,992.00</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-mono">CC-1310</TableCell>
          <TableCell>Proprietary wall formwork hire</TableCell>
          <TableCell className="text-right tabular-nums">3 wks</TableCell>
          <TableCell className="text-right tabular-nums">£3,150.00</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-mono">CC-1450</TableCell>
          <TableCell>Site consumables and PPE</TableCell>
          <TableCell className="text-right tabular-nums">1 lot</TableCell>
          <TableCell className="text-right tabular-nums">£486.50</TableCell>
        </TableRow>
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell colSpan={3}>Total net</TableCell>
          <TableCell className="text-right tabular-nums">£14,508.50</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}

export function SelectedRow() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Depot</TableHead>
          <TableHead>Site manager</TableHead>
          <TableHead>Open POs</TableHead>
          <TableHead className="text-right">Committed</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableCell className="font-medium">Leeds North</TableCell>
          <TableCell>Daniel Okafor</TableCell>
          <TableCell className="tabular-nums">12</TableCell>
          <TableCell className="text-right tabular-nums">£184,220</TableCell>
        </TableRow>
        <TableRow data-state="selected">
          <TableCell className="font-medium">Tyneside</TableCell>
          <TableCell>Megan Ellis</TableCell>
          <TableCell className="tabular-nums">7</TableCell>
          <TableCell className="text-right tabular-nums">£96,540</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-medium">Derby Central</TableCell>
          <TableCell>Ian Brackley</TableCell>
          <TableCell className="tabular-nums">4</TableCell>
          <TableCell className="text-right tabular-nums">£41,905</TableCell>
        </TableRow>
        <TableRow>
          <TableCell className="font-medium">Bristol West</TableCell>
          <TableCell>Priya Raval</TableCell>
          <TableCell className="tabular-nums">9</TableCell>
          <TableCell className="text-right tabular-nums">£128,760</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  );
}
