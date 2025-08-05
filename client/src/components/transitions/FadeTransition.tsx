import { motion } from "framer-motion";
import { ReactNode } from "react";

interface FadeTransitionProps {
  children: ReactNode;
  delay?: number;
  duration?: number;
  className?: string;
}

export default function FadeTransition({ 
  children, 
  delay = 0, 
  duration = 0.3, 
  className = "" 
}: FadeTransitionProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -10 }}
      transition={{
        duration,
        delay,
        ease: "easeOut"
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}