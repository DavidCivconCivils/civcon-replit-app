// Disabled all animations for maximum performance - instant page switches
export default function PageTransition({ children, className = "" }) {
    return (<div className={`w-full ${className}`}>
      {children}
    </div>);
}
