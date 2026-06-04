import { motion } from "framer-motion";
export default function StaggeredTransition({ children, staggerDelay = 0.1, className = "" }) {
    const containerVariants = {
        hidden: { opacity: 0 },
        visible: {
            opacity: 1,
            transition: {
                staggerChildren: staggerDelay,
            }
        }
    };
    const itemVariants = {
        hidden: {
            opacity: 0,
            y: 20,
            scale: 0.95
        },
        visible: {
            opacity: 1,
            y: 0,
            scale: 1,
            transition: {
                duration: 0.5,
                ease: "easeOut"
            }
        }
    };
    return (<motion.div variants={containerVariants} initial="hidden" animate="visible" className={className}>
      {children.map((child, index) => (<motion.div key={index} variants={itemVariants}>
          {child}
        </motion.div>))}
    </motion.div>);
}
