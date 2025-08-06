import { CheckCircle, AlertCircle, Mail, Clock, MailCheck, MailX } from "lucide-react";
import { HelpTooltip } from "@/components/ui/help-tooltip";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";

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
      <div className={cn("inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-gray-50 border border-gray-200", className)}>
        <Mail className="h-3.5 w-3.5 text-gray-400" />
        <span className="text-xs font-medium text-gray-500">Not Sent</span>
      </div>
    );
  }

  const getStatusConfig = () => {
    switch (emailStatus.status) {
      case 'sent':
        return {
          icon: <MailCheck className="h-3.5 w-3.5" />,
          text: 'Delivered',
          bgColor: 'bg-green-50',
          textColor: 'text-green-700',
          borderColor: 'border-green-200',
          iconColor: 'text-green-600'
        };
      case 'failed':
        return {
          icon: <MailX className="h-3.5 w-3.5" />,
          text: 'Failed',
          bgColor: 'bg-red-50',
          textColor: 'text-red-700',
          borderColor: 'border-red-200',
          iconColor: 'text-red-600'
        };
      case 'pending':
        return {
          icon: <Clock className="h-3.5 w-3.5 animate-pulse" />,
          text: 'Sending',
          bgColor: 'bg-amber-50',
          textColor: 'text-amber-700',
          borderColor: 'border-amber-200',
          iconColor: 'text-amber-600'
        };
      default:
        return {
          icon: <Mail className="h-3.5 w-3.5" />,
          text: 'Unknown',
          bgColor: 'bg-gray-50',
          textColor: 'text-gray-700',
          borderColor: 'border-gray-200',
          iconColor: 'text-gray-600'
        };
    }
  };

  const getTooltipContent = () => {
    const statusText = getStatusConfig().text;
    let content = `Email Status: ${statusText}`;
    
    if (emailStatus.recipient) {
      content += `\nRecipient: ${emailStatus.recipient}`;
    }
    
    if (emailStatus.lastSentAt) {
      const timeAgo = formatDistanceToNow(new Date(emailStatus.lastSentAt), { addSuffix: true });
      content += `\nSent: ${timeAgo}`;
    }
    
    if (emailStatus.messageId) {
      content += `\nMessage ID: ${emailStatus.messageId.substring(0, 20)}...`;
    }
    
    if (emailStatus.errorMessage) {
      content += `\nError: ${emailStatus.errorMessage}`;
    }
    
    return content;
  };

  const statusConfig = getStatusConfig();

  return (
    <div className={cn("group relative", className)}>
      <div className={cn(
        "inline-flex items-center gap-2 px-2.5 py-1 rounded-full border transition-all duration-200 hover:shadow-sm",
        statusConfig.bgColor,
        statusConfig.borderColor
      )}>
        <span className={cn(statusConfig.iconColor)}>
          {statusConfig.icon}
        </span>
        <span className={cn("text-xs font-medium", statusConfig.textColor)}>
          {statusConfig.text}
        </span>
      </div>
      
      {/* Clock icon tooltip */}
      <div className="absolute -top-1 -right-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
        <div className="relative">
          <Clock className="h-3 w-3 text-gray-400 hover:text-gray-600" />
          <HelpTooltip content={getTooltipContent()} side="top" />
        </div>
      </div>
    </div>
  );
}