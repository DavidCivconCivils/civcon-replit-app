import { useMemo, useState, useCallback } from 'react';
export function useVirtualization(items, config) {
    const [scrollTop, setScrollTop] = useState(0);
    const { itemHeight, containerHeight, overscan = 5 } = config;
    const visibleItems = useMemo(() => {
        const startIndex = Math.floor(scrollTop / itemHeight);
        const endIndex = Math.min(startIndex + Math.ceil(containerHeight / itemHeight) + overscan, items.length);
        const visibleStartIndex = Math.max(0, startIndex - overscan);
        return {
            startIndex: visibleStartIndex,
            endIndex,
            items: items.slice(visibleStartIndex, endIndex),
            totalHeight: items.length * itemHeight,
            offsetY: visibleStartIndex * itemHeight,
        };
    }, [items, scrollTop, itemHeight, containerHeight, overscan]);
    const handleScroll = useCallback((event) => {
        setScrollTop(event.currentTarget.scrollTop);
    }, []);
    return {
        ...visibleItems,
        handleScroll,
    };
}
