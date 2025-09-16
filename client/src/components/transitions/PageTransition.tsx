import { ReactNode } from "react";

interface PageTransitionProps {
  children: ReactNode;
  className?: string;
}

// Disabled all animations for maximum performance - instant page switches
export default function PageTransition({ children, className = "" }: PageTransitionProps) {
  return (
    <div className={`w-full ${className}`}>
      {children}
    </div>
  );
}