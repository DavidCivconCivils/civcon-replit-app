import { useState } from "react";
import { usePermissions } from "@/hooks/usePermissions";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { formatDate } from "@/lib/utils";
import { Search, Eye, Calendar, User, Edit, Plus, Trash2, ArrowUpDown } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";

interface SupplierAuditEntry {
  id: number;
  supplierId: number;
  userId: string;
  action: string;
  fieldChanged: string | null;
  oldValue: string | null;
  newValue: string | null;
  changeReason: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  timestamp: string;
  user: {
    name: string;
    email: string;
  };
  supplier: {
    name: string;
  };
}

export default function SupplierAuditTrail() {
  const { user } = useAuth();
  const { can } = usePermissions();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedSupplier, setSelectedSupplier] = useState<string>("all");
  const [selectedAction, setSelectedAction] = useState<string>("all");

  // Check if user has access (admin or finance)
  const hasAccess = can('suppliers.audit_trail');

  const { data: auditTrail = [], isLoading } = useQuery<SupplierAuditEntry[]>({
    queryKey: ['/api/suppliers/audit-trail'],
    enabled: hasAccess,
    staleTime: 1 * 60 * 1000, // 1 minute cache
    gcTime: 5 * 60 * 1000, // 5 minutes in memory
  });

  const { data: suppliers = [] } = useQuery<{ id: number; name: string }[]>({
    queryKey: ['/api/suppliers'],
    enabled: hasAccess,
    select: (data: any[]) => data.map(s => ({ id: s.id, name: s.name })),
  });

  if (!hasAccess) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <p className="text-muted-foreground">Access denied. Admin or finance role required.</p>
        </div>
      </div>
    );
  }

  // Filter audit trail
  const filteredAuditTrail = auditTrail.filter(entry => {
    const matchesSearch = !searchTerm || 
      entry.supplier.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      entry.user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      entry.user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (entry.fieldChanged && entry.fieldChanged.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (entry.oldValue && entry.oldValue.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (entry.newValue && entry.newValue.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesSupplier = selectedSupplier === "all" || entry.supplierId.toString() === selectedSupplier;
    const matchesAction = selectedAction === "all" || entry.action === selectedAction;

    return matchesSearch && matchesSupplier && matchesAction;
  });

  const getActionIcon = (action: string) => {
    switch (action) {
      case 'created': return <Plus className="h-4 w-4" />;
      case 'updated': return <Edit className="h-4 w-4" />;
      case 'deleted': return <Trash2 className="h-4 w-4" />;
      case 'merged': return <ArrowUpDown className="h-4 w-4" />;
      default: return <Edit className="h-4 w-4" />;
    }
  };

  const getActionColor = (action: string) => {
    switch (action) {
      case 'created': return 'bg-green-100 text-green-800';
      case 'updated': return 'bg-blue-100 text-blue-800';
      case 'deleted': return 'bg-red-100 text-red-800';
      case 'merged': return 'bg-purple-100 text-purple-800';
      default: return 'bg-muted text-foreground';
    }
  };

  const formatFieldName = (field: string) => {
    if (!field) return '';
    return field.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          <p className="mt-2 text-muted-foreground">Loading audit trail...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="flex-1">
          <Label htmlFor="search">Search</Label>
          <div className="relative">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              id="search"
              placeholder="Search by supplier, user, field, or value..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>
        
        <div className="w-full sm:w-48">
          <Label htmlFor="supplier-filter">Supplier</Label>
          <Select value={selectedSupplier} onValueChange={setSelectedSupplier}>
            <SelectTrigger id="supplier-filter">
              <SelectValue placeholder="All suppliers" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All suppliers</SelectItem>
              {suppliers.map(supplier => (
                <SelectItem key={supplier.id} value={supplier.id.toString()}>
                  {supplier.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        
        <div className="w-full sm:w-32">
          <Label htmlFor="action-filter">Action</Label>
          <Select value={selectedAction} onValueChange={setSelectedAction}>
            <SelectTrigger id="action-filter">
              <SelectValue placeholder="All actions" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All actions</SelectItem>
              <SelectItem value="created">Created</SelectItem>
              <SelectItem value="updated">Updated</SelectItem>
              <SelectItem value="deleted">Deleted</SelectItem>
              <SelectItem value="merged">Merged</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="text-sm text-muted-foreground">
        Showing {filteredAuditTrail.length} of {auditTrail.length} audit entries
      </div>

      <div className="rounded-md border overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Timestamp</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Field</TableHead>
              <TableHead>Old Value</TableHead>
              <TableHead>New Value</TableHead>
              <TableHead>User</TableHead>
              <TableHead>Reason</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredAuditTrail.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                  No audit entries found matching your criteria
                </TableCell>
              </TableRow>
            ) : (
              filteredAuditTrail.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="font-mono text-sm">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      {formatDate(entry.timestamp)}
                    </div>
                  </TableCell>
                  <TableCell className="font-medium">
                    {entry.supplier.name}
                  </TableCell>
                  <TableCell>
                    <Badge className={`${getActionColor(entry.action)} flex items-center gap-1 w-fit`}>
                      {getActionIcon(entry.action)}
                      {entry.action}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {entry.fieldChanged ? formatFieldName(entry.fieldChanged) : '-'}
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <div className="truncate" title={entry.oldValue || ''}>
                      {entry.oldValue || '-'}
                    </div>
                  </TableCell>
                  <TableCell className="max-w-xs">
                    <div className="truncate" title={entry.newValue || ''}>
                      {entry.newValue || '-'}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <div className="font-medium text-sm">{entry.user.name}</div>
                        <div className="text-xs text-muted-foreground">{entry.user.email}</div>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {entry.changeReason || '-'}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}