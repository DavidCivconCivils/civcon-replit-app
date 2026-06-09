
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDate } from "@/lib/utils";
import { Mail, AlertCircle, CheckCircle } from "lucide-react";

interface EmailLog {
  id: number;
  to: string;
  cc?: string;
  subject: string;
  emailType: string;
  relatedId?: number;
  status: string;
  errorMessage?: string;
  sentAt: string;
}

interface EmailLogsDialogProps {
  userId: string;
  userName: string;
  isOpen: boolean;
  onClose: () => void;
}

export default function EmailLogsDialog({ userId, userName, isOpen, onClose }: EmailLogsDialogProps) {
  const { data: emailLogs, isLoading } = useQuery<EmailLog[]>({
    queryKey: [`/api/users/${userId}/email-logs`],
    enabled: isOpen
  });

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'sent':
        return 'bg-green-100 text-green-800';
      case 'failed':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-muted text-foreground';
    }
  };

  const getEmailTypeColor = (type: string) => {
    switch (type) {
      case 'requisition':
        return 'bg-blue-100 text-blue-800';
      case 'purchase_order':
        return 'bg-purple-100 text-purple-800';
      case 'notification':
        return 'bg-yellow-100 text-yellow-800';
      default:
        return 'bg-muted text-foreground';
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-6xl h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Email History - {userName}
          </DialogTitle>
        </DialogHeader>
        
        <ScrollArea className="flex-1">
          {isLoading ? (
            <div className="flex items-center justify-center h-40">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
          ) : emailLogs && emailLogs.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>To</TableHead>
                  <TableHead>CC</TableHead>
                  <TableHead>Subject</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Related ID</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {emailLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-sm">
                      {formatDate(log.sentAt)}
                    </TableCell>
                    <TableCell>
                      <Badge className={getEmailTypeColor(log.emailType)}>
                        {log.emailType.replace('_', ' ')}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-48 truncate" title={log.to}>
                      {log.to}
                    </TableCell>
                    <TableCell className="max-w-48 truncate" title={log.cc || ''}>
                      {log.cc || '-'}
                    </TableCell>
                    <TableCell className="max-w-64 truncate" title={log.subject}>
                      {log.subject}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Badge className={getStatusColor(log.status)}>
                          {log.status === 'sent' ? (
                            <CheckCircle className="h-3 w-3 mr-1" />
                          ) : (
                            <AlertCircle className="h-3 w-3 mr-1" />
                          )}
                          {log.status}
                        </Badge>
                        {log.status === 'failed' && log.errorMessage && (
                          <span 
                            className="text-xs text-red-600 cursor-help max-w-32 truncate" 
                            title={log.errorMessage}
                          >
                            {log.errorMessage}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {log.relatedId || '-'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="flex flex-col items-center justify-center h-40 text-center">
              <Mail className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium text-foreground mb-2">No Email History</h3>
              <p className="text-muted-foreground">No emails have been sent by this user yet.</p>
            </div>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
