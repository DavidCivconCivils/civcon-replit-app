import { CheckCircle, AlertCircle, Mail, Clock, MailCheck, MailX } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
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
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <div className={cn("inline-flex items-center justify-center p-1.5 rounded-full bg-gray-50 border border-gray-200 cursor-help", className)}>
              <Mail className="h-4 w-4 text-gray-400" />
            </div>
          </TooltipTrigger>
          <TooltipContent>
            <p>Email not sent</p>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  const getStatusConfig = () => {
    switch (emailStatus.status) {
      case 'sent':
        return {
          icon: <Mail className="h-3.5 w-3.5" />,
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
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={cn(
            "inline-flex items-center justify-center p-1.5 rounded-full border transition-all duration-200 hover:shadow-sm cursor-help",
            statusConfig.bgColor,
            statusConfig.borderColor,
            className
          )}>
            <span className={cn(statusConfig.iconColor)}>
              {statusConfig.icon}
            </span>
          </div>
        </TooltipTrigger>
        <TooltipContent>
          <p className="text-sm whitespace-pre-line">{getTooltipContent()}</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}