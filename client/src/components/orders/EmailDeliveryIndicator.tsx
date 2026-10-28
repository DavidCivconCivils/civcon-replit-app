import { CheckCircle, AlertCircle, Mail, Clock, MailCheck, MailX, Eye } from "lucide-react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDistanceToNow } from "date-fns";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";

interface EmailDeliveryStatus {
  status: 'sent' | 'failed' | 'pending';
  lastSentAt?: Date;
  recipient?: string;
  messageId?: string;
  errorMessage?: string;
}

interface EmailTrackingData {
  hasEmails: boolean;
  latestEmailSentAt?: Date;
  hasBeenViewed?: boolean;
  viewedAt?: Date;
  primaryRecipient?: string;
  viewCount?: number;
}

interface EmailDeliveryIndicatorProps {
  purchaseOrderId: number;
  emailStatus?: EmailDeliveryStatus;
  className?: string;
}

export function EmailDeliveryIndicator({ purchaseOrderId, emailStatus, className = "" }: EmailDeliveryIndicatorProps) {
  // Get email tracking data for this purchase order - disabled for performance
  // Only fetches on-demand to prevent 100+ simultaneous API calls on page load
  const { data: trackingData } = useQuery<EmailTrackingData>({
    queryKey: [`/api/purchase-orders/${purchaseOrderId}/email-tracking`],
    enabled: false, // Disabled - prevents massive API overhead on page load
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 30 * 60 * 1000, // 30 minutes
  });

  if (!emailStatus) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <div tabIndex={0} role="img" aria-label="Email not sent" className={cn("inline-flex items-center justify-center p-1.5 rounded-full bg-muted border border-border cursor-help", className)}>
              <Mail className="h-4 w-4 text-muted-foreground" />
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
    const hasBeenViewed = trackingData?.hasBeenViewed || false;
    
    switch (emailStatus.status) {
      case 'sent':
        if (hasBeenViewed) {
          return {
            icon: <Eye className="h-3.5 w-3.5" />,
            text: 'Viewed',
            bgColor: 'bg-blue-50',
            textColor: 'text-blue-700',
            borderColor: 'border-blue-200',
            iconColor: 'text-blue-600'
          };
        } else {
          return {
            icon: <Mail className="h-3.5 w-3.5" />,
            text: 'Delivered',
            bgColor: 'bg-green-50',
            textColor: 'text-green-700',
            borderColor: 'border-green-200',
            iconColor: 'text-green-600'
          };
        }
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
          bgColor: 'bg-muted',
          textColor: 'text-foreground',
          borderColor: 'border-border',
          iconColor: 'text-muted-foreground'
        };
    }
  };

  const getTooltipContent = () => {
    const statusText = getStatusConfig().text;
    let content = `Email Status: ${statusText}`;
    
    if (emailStatus.recipient || trackingData?.primaryRecipient) {
      const recipient = emailStatus.recipient || trackingData?.primaryRecipient;
      content += `\nRecipient: ${recipient}`;
    }
    
    if (emailStatus.lastSentAt || trackingData?.latestEmailSentAt) {
      const sentAt = emailStatus.lastSentAt || trackingData?.latestEmailSentAt;
      if (sentAt) {
        const timeAgo = formatDistanceToNow(new Date(sentAt), { addSuffix: true });
        content += `\nSent: ${timeAgo}`;
      }
    }
    
    // Add viewed information for sent emails
    if (emailStatus.status === 'sent' && trackingData?.hasBeenViewed) {
      if (trackingData.viewedAt) {
        const viewedTimeAgo = formatDistanceToNow(new Date(trackingData.viewedAt), { addSuffix: true });
        content += `\nViewed: ${viewedTimeAgo}`;
      }
      if (trackingData.viewCount && trackingData.viewCount > 1) {
        content += ` (${trackingData.viewCount} times)`;
      }
    } else if (emailStatus.status === 'sent' && trackingData?.hasEmails) {
      content += '\nNot yet viewed';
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
          <div tabIndex={0} role="img" aria-label={`Email status: ${statusConfig.text}`} className={cn(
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