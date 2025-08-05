import { motion } from "framer-motion";
import { ReactNode } from "react";

interface SlideTransitionProps {
  children: ReactNode;
  direction?: "left" | "right" | "up" | "down";
  delay?: number;
  duration?: number;
  className?: string;
}

export default function SlideTransition({ 
  children, 
  direction = "up",
  delay = 0, 
  duration = 0.4, 
  className = "" 
}: SlideTransitionProps) {
  const getInitialPosition = () => {
    switch (direction) {
      case "left": return { x: -30, opacity: 0 };
      case "right": return { x: 30, opacity: 0 };
      case "up": return { y: 30, opacity: 0 };
      case "down": return { y: -30, opacity: 0 };
      default: return { y: 30, opacity: 0 };
    }
  };

  return (
    <motion.div
      initial={getInitialPosition()}
      animate={{ x: 0, y: 0, opacity: 1 }}
      exit={getInitialPosition()}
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