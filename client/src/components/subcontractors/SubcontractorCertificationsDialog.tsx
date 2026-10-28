import { useQuery } from "@tanstack/react-query";
import { Subcontractor, SubcontractorCertification } from "@shared/schema";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { daysUntil, formatDate } from "@/lib/utils";

interface SubcontractorCertificationsDialogProps {
  subcontractor: Subcontractor | null;
  onClose: () => void;
}

export function SubcontractorCertificationsDialog({ subcontractor: viewCertificationsFor, onClose }: SubcontractorCertificationsDialogProps) {
  const { data: certifications, isLoading: certificationsLoading } = useQuery<SubcontractorCertification[]>({
    queryKey: [`/api/subcontractors/${viewCertificationsFor?.id}/certifications`],
    enabled: !!viewCertificationsFor?.id,
  });

  return (
    <Dialog open={!!viewCertificationsFor} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            Certifications for {viewCertificationsFor?.name}
          </DialogTitle>
        </DialogHeader>
        
        {certificationsLoading ? (
          <div className="text-center py-8">
            <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-primary border-r-transparent"></div>
            <p className="mt-2 text-muted-foreground">Loading certifications...</p>
          </div>
        ) : certifications && certifications.length > 0 ? (
          <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Certification Name</TableHead>
                <TableHead>Certification ID</TableHead>
                <TableHead>Expiry Date</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {certifications.map((cert) => {
                const getExpiryStatus = (expiryDate: string | null) => {
                  if (!expiryDate) return { status: "unknown", daysUntilExpiry: 0, variant: "secondary" as const };
                  
                  const daysUntilExpiry = daysUntil(expiryDate) ?? 0;

                  if (daysUntilExpiry < 0) {
                    return { status: "expired", daysUntilExpiry, variant: "destructive" as const };
                  } else if (daysUntilExpiry <= 30) {
                    return { status: "expiring", daysUntilExpiry, variant: "outline" as const };
                  } else {
                    return { status: "valid", daysUntilExpiry, variant: "default" as const };
                  }
                };

                const status = cert.expiryDate ? getExpiryStatus(cert.expiryDate.toString()) : { status: 'unknown', daysUntilExpiry: 0, variant: 'default' as const };

                return (
                  <TableRow key={cert.id}>
                    <TableCell className="font-medium">{cert.certificationName}</TableCell>
                    <TableCell>{cert.certificationId}</TableCell>
                    <TableCell>{cert.expiryDate ? formatDate(cert.expiryDate.toString()) : 'N/A'}</TableCell>
                    <TableCell>
                      <Badge variant={status.variant} className="text-xs">
                        {status.status === "expired" ? "EXPIRED" :
                         status.status === "expiring" ? `EXPIRES IN ${status.daysUntilExpiry} ${status.daysUntilExpiry === 1 ? 'DAY' : 'DAYS'}` :
                         status.status === "valid" ? "VALID" : "UNKNOWN"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          </div>
        ) : (
          <div className="text-center py-8">
            <div className="text-muted-foreground">No certifications found for this subcontractor.</div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
