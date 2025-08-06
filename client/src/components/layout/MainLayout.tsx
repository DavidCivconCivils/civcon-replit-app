import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { useAuth } from "@/hooks/useAuth";
import { Menu, X } from "lucide-react";
import PageTransition from "@/components/transitions/PageTransition";
import { clientErrorLogger } from '@/lib/errorLogger';

interface MainLayoutProps {
  children: React.ReactNode;
}

export default function MainLayout({ children }: MainLayoutProps) {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const { isAuthenticated, isLoading } = useAuth();
  const [location] = useLocation();

  // Close sidebar on route change
  useEffect(() => {
    setIsSidebarOpen(false);
  }, [location]);

  // Add error boundary effect
  useEffect(() => {
    const handleError = (error: ErrorEvent) => {
      clientErrorLogger.logError(error.error || error.message, {
        url: window.location.href,
        userAgent: navigator.userAgent,
        timestamp: new Date().toISOString(),
      });
    };

    window.addEventListener('error', handleError);
    return () => window.removeEventListener('error', handleError);
  }, []);


  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-neutral">
        <div className="flex flex-col items-center gap-4">
          <div className="h-16 w-16 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
          <p className="text-neutral-text">Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-neutral px-4">
        <div className="bg-white p-6 sm:p-8 rounded-lg shadow-md max-w-md w-full">
          <h2 className="text-xl sm:text-2xl font-bold mb-4">Authentication Required</h2>
          <p className="mb-4 text-sm sm:text-base">You need to be logged in to access this page.</p>
          <a 
            href="/api/login"
            className="inline-flex items-center justify-center px-4 py-2 bg-primary text-primary-foreground rounded-md w-full sm:w-auto"
          >
            Log In
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Mobile menu button */}
      <button 
        onClick={() => setIsSidebarOpen(!isSidebarOpen)}
        className="fixed top-2 left-2 z-50 block md:hidden p-2 rounded-md text-white bg-primary shadow-lg transition-all duration-200 hover:bg-primary-dark"
        aria-label="Toggle menu"
      >
        {isSidebarOpen ? <X className="h-4 w-4 sm:h-5 sm:w-5" /> : <Menu className="h-4 w-4 sm:h-5 sm:w-5" />}
      </button>

      {/* Mobile overlay */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-black bg-opacity-50 z-30 md:hidden transition-opacity duration-200"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <Sidebar isOpen={isSidebarOpen} />

      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />

        {/* Main content container with responsive padding */}
        <main className="flex-1 overflow-y-auto bg-neutral p-2 xs:p-3 sm:p-4 md:p-6 lg:p-8 xl:p-10">
          <div className="max-w-full mx-auto">
            <PageTransition>
              {children}
            </PageTransition>
          </div>
        </main>
      </div>
    </div>
  );
}