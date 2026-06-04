import { motion } from "framer-motion";
export default function FadeTransition({ children, delay = 0, duration = 0.3, className = "" }) {
    return (<motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{
            duration,
            delay,
            ease: "easeOut"
        }} className={className}>
      {children}
    </motion.div>);
}
