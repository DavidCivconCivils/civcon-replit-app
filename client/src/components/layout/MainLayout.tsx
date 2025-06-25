import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { useAuth } from "@/hooks/useAuth";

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

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center" style={{ backgroundColor: 'var(--bg)' }}>
        <div className="flex flex-col items-center gap-4">
          <div className="h-16 w-16 animate-spin rounded-full border-4 border-t-transparent" style={{ borderColor: 'var(--primary-custom)', borderTopColor: 'transparent' }}></div>
          <p style={{ color: 'var(--text-muted)' }}>Loading...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center" style={{ backgroundColor: 'var(--bg)' }}>
        <div className="p-8 rounded-lg shadow-md" style={{ backgroundColor: 'var(--bg-light)', border: '2px solid var(--border-custom)' }}>
          <h2 className="text-2xl font-bold mb-4" style={{ color: 'var(--text)' }}>Authentication Required</h2>
          <p className="mb-4" style={{ color: 'var(--text-muted)' }}>You need to be logged in to access this page.</p>
          <a 
            href="/api/login"
            className="inline-flex items-center justify-center px-4 py-2 rounded-md"
            style={{ backgroundColor: 'var(--primary-custom)', color: 'var(--text)' }}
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
        className="fixed top-4 left-4 z-50 block md:hidden p-2 rounded-md text-white bg-primary"
      >
        <span className="material-icons">{isSidebarOpen ? 'close' : 'menu'}</span>
      </button>
      
      {/* Sidebar */}
      <Sidebar isOpen={isSidebarOpen} />
      
      {/* Main Content */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <Header />
        
        {/* Main content container */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8" style={{ backgroundColor: 'var(--bg)' }}>
          {children}
        </main>
      </div>
    </div>
  );
}
