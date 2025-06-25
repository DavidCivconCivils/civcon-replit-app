
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen bg-neutral flex flex-col items-center justify-center p-4">
      <div className="text-center">
        <h1 className="text-9xl font-bold text-primary/20 mb-4">404</h1>
        <h2 className="text-2xl font-bold text-neutral-text mb-4">Page Not Found</h2>
        <p className="text-neutral-textLight mb-8 max-w-md">
          The page you are looking for doesn't exist or you don't have permission to access it.
        </p>
        <Button 
          onClick={() => setLocation("/")}
          className="mr-4"
        >
          Go to Login
        </Button>
      </div>
    </div>
  );
}
