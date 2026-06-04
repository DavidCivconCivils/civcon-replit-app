import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
export function DropdownPortal({ isOpen, onClose, triggerRef, children, className = "", maxHeight = "18rem" // 72 in Tailwind (max-h-72)
 }) {
    const dropdownRef = useRef(null);
    const [position, setPosition] = useState({ top: 0, left: 0, width: 0 });
    // Calculate position relative to trigger element
    useEffect(() => {
        if (isOpen && triggerRef.current) {
            const updatePosition = () => {
                const triggerRect = triggerRef.current.getBoundingClientRect();
                const scrollTop = window.pageYOffset || document.documentElement.scrollTop;
                const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;
                setPosition({
                    top: triggerRect.bottom + scrollTop + 4, // 4px gap (mt-1)
                    left: triggerRect.left + scrollLeft,
                    width: triggerRect.width
                });
            };
            updatePosition();
            // Update position on scroll/resize
            window.addEventListener('scroll', updatePosition, true);
            window.addEventListener('resize', updatePosition);
            return () => {
                window.removeEventListener('scroll', updatePosition, true);
                window.removeEventListener('resize', updatePosition);
            };
        }
    }, [isOpen, triggerRef]);
    // Handle clicks outside to close dropdown
    useEffect(() => {
        if (isOpen) {
            const handleClickOutside = (event) => {
                if (dropdownRef.current &&
                    !dropdownRef.current.contains(event.target) &&
                    triggerRef.current &&
                    !triggerRef.current.contains(event.target)) {
                    onClose();
                }
            };
            document.addEventListener('mousedown', handleClickOutside);
            return () => document.removeEventListener('mousedown', handleClickOutside);
        }
    }, [isOpen, onClose, triggerRef]);
    if (!isOpen)
        return null;
    return createPortal(<div ref={dropdownRef} className={`fixed bg-white border border-neutral-200 rounded-lg shadow-xl overflow-y-auto ${className}`} style={{
            top: position.top,
            left: position.left,
            width: position.width,
            maxHeight: maxHeight,
            zIndex: 50000, // Very high z-index to ensure it's above everything
        }}>
      {children}
    </div>, document.body);
}
