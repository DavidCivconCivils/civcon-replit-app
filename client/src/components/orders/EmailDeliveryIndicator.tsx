import { CheckCircle, AlertCircle, Mail, Clock } from "lucide-react";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { formatDistanceToNow } from "date-fns";

interface EmailDeliveryStatus {
  status: 'sent' | 'failed' | 'pending';
  lastSentAt?: Date;
  recipient?: string;
  messageId?: string;
  errorMessage?: string;
}

interface EmailDeliveryIndicatorProps {
  purchaseOrderId: number;
  emailStatus?: EmailDeliveryStatus;
  className?: string;
}

export function EmailDeliveryIndicator({ purchaseOrderId, emailStatus, className = "" }: EmailDeliveryIndicatorProps) {
  if (!emailStatus) {
    return (
      <div className={`flex items-center space-x-1 ${className}`}>
        <Mail className="h-4 w-4 text-gray-400" />
        <span className="text-sm text-gray-500">No email sent</span>
      </div>
    );
  }

  const getStatusIcon = () => {
    switch (emailStatus.status) {
      case 'sent':
        return <CheckCircle className="h-4 w-4 text-green-600" />;
      case 'failed':
        return <AlertCircle className="h-4 w-4 text-red-600" />;
      case 'pending':
        return <Clock className="h-4 w-4 text-yellow-600" />;
      default:
        return <Mail className="h-4 w-4 text-gray-400" />;
    }
  };

  const getStatusColor = () => {
    switch (emailStatus.status) {
      case 'sent':
        return 'text-green-600';
      case 'failed':
        return 'text-red-600';
      case 'pending':
        return 'text-yellow-600';
      default:
        return 'text-gray-500';
    }
  };

  const getStatusText = () => {
    switch (emailStatus.status) {
      case 'sent':
        return 'Email delivered';
      case 'failed':
        return 'Email failed';
      case 'pending':
        return 'Email pending';
      default:
        return 'Unknown status';
    }
  };

  const getTooltipContent = () => {
    let content = `Status: ${getStatusText()}`;
    
    if (emailStatus.recipient) {
      content += `\nRecipient: ${emailStatus.recipient}`;
    }
    
    if (emailStatus.lastSentAt) {
      const timeAgo = formatDistanceToNow(new Date(emailStatus.lastSentAt), { addSuffix: true });
      content += `\nSent: ${timeAgo}`;
    }
    
    if (emailStatus.messageId) {
      content += `\nMessage ID: ${emailStatus.messageId}`;
    }
    
    if (emailStatus.errorMessage) {
      content += `\nError: ${emailStatus.errorMessage}`;
    }
    
    return content;
  };

  return (
    <div className={`flex items-center space-x-1 ${className}`}>
      {getStatusIcon()}
      <span className={`text-sm ${getStatusColor()}`}>
        {getStatusText()}
      </span>
      <HelpTooltip content={getTooltipContent()} />
    </div>
  );
}