import { useEffect } from "react";
import { useToast } from "@/hooks/use-toast";

export function SessionExpiredHandler() {
  const { toast } = useToast();

  useEffect(() => {
    // Check if user was redirected due to session expiry
    const urlParams = new URLSearchParams(window.location.search);
    const sessionExpired = urlParams.get('session_expired');
    
    if (sessionExpired === 'true') {
      toast({
        title: "Session Expired",
        description: "Your session expired due to a system update. Please log in again.",
        variant: "default",
        duration: 6000,
      });
      
      // Clean up the URL parameter
      const newUrl = new URL(window.location.href);
      newUrl.searchParams.delete('session_expired');
      window.history.replaceState({}, '', newUrl.toString());
    }
  }, [toast]);

  return null; // This component doesn't render anything
}