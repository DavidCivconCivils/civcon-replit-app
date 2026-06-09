import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
export function useWebSocket() {
    const [isConnected, setIsConnected] = useState(false);
    const ws = useRef(null);
    const queryClient = useQueryClient();
    const reconnectTimeout = useRef();
    const connect = () => {
        try {
            const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
            const wsUrl = `${protocol}//${window.location.host}/ws`;
            ws.current = new WebSocket(wsUrl);
            ws.current.onopen = () => {
                console.log('WebSocket connected');
                setIsConnected(true);
                // Clear any reconnect timeout
                if (reconnectTimeout.current) {
                    clearTimeout(reconnectTimeout.current);
                }
            };
            ws.current.onmessage = (event) => {
                try {
                    const message = JSON.parse(event.data);
                    handleMessage(message);
                }
                catch (error) {
                    console.error('Failed to parse WebSocket message:', error);
                }
            };
            ws.current.onclose = () => {
                console.log('WebSocket disconnected');
                setIsConnected(false);
                // Attempt to reconnect after 3 seconds
                reconnectTimeout.current = setTimeout(() => {
                    connect();
                }, 3000);
            };
            ws.current.onerror = (error) => {
                console.error('WebSocket error:', error);
            };
        }
        catch (error) {
            console.error('Failed to connect WebSocket:', error);
        }
    };
    const handleMessage = (message) => {
        switch (message.type) {
            case 'email_queued':
            case 'email_sent':
            case 'email_failed':
                // Invalidate email-related queries to trigger refetch
                queryClient.invalidateQueries({ queryKey: ['/api/email-queue'] });
                queryClient.invalidateQueries({ queryKey: ['/api/email-queue/stats'] });
                queryClient.invalidateQueries({ queryKey: ['/api/email-logs'] });
                break;
            case 'notification_created':
                // Invalidate notification queries
                queryClient.invalidateQueries({ queryKey: ['/api/notifications'] });
                queryClient.invalidateQueries({ queryKey: ['/api/notifications/unread-count'] });
                break;
            case 'requisition_updated':
            case 'requisition_created':
                // Invalidate requisition queries
                queryClient.invalidateQueries({ queryKey: ['/api/requisitions'] });
                break;
            case 'purchase_order_updated':
            case 'purchase_order_created':
                // Invalidate purchase order queries
                queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders'] });
                break;
            case 'catalog_updated':
                // Catalog item changes - invalidate catalog and related supplier queries
                queryClient.invalidateQueries({ queryKey: ['/api/catalog/items'] });
                // Also invalidate individual supplier items queries
                queryClient.invalidateQueries({
                    predicate: query => Array.isArray(query.queryKey) &&
                        query.queryKey[0] === '/api/suppliers' &&
                        query.queryKey[2] === 'items'
                });
                break;
            case 'data_updated':
                break;
            case 'tracking_event':
                // Email tracking updates - invalidate tracking and email status queries
                queryClient.invalidateQueries({ queryKey: ['/api/tracking'] });
                queryClient.invalidateQueries({ queryKey: ['/api/purchase-orders/email-status'] });
                queryClient.invalidateQueries({ predicate: query => query.queryKey[0] === '/api/purchase-orders' &&
                        typeof query.queryKey[1] === 'string' &&
                        query.queryKey[1].includes('email-tracking')
                });
                break;
            default:
                console.log('Unknown WebSocket message type:', message.type);
        }
    };
    useEffect(() => {
        connect();
        return () => {
            if (reconnectTimeout.current) {
                clearTimeout(reconnectTimeout.current);
            }
            if (ws.current) {
                ws.current.close();
            }
        };
    }, []);
    return { isConnected };
}
