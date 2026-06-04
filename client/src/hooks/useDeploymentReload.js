import { useEffect, useRef } from "react";
export function useDeploymentReload() {
    const deployIdRef = useRef(null);
    const wsRef = useRef(null);
    const reconnectTimer = useRef(null);
    useEffect(() => {
        let destroyed = false;
        function connect() {
            if (destroyed)
                return;
            const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
            const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
            wsRef.current = ws;
            ws.onmessage = (event) => {
                try {
                    const msg = JSON.parse(event.data);
                    if (msg.type === "server_hello") {
                        if (deployIdRef.current === null) {
                            // First connection — store the ID
                            deployIdRef.current = msg.deployId;
                        }
                        else if (deployIdRef.current !== msg.deployId) {
                            // New deploy detected — reload after brief delay
                            console.log("[Deploy] New version detected — reloading...");
                            setTimeout(() => window.location.reload(), 1500);
                        }
                    }
                }
                catch {
                    // ignore non-JSON messages
                }
            };
            ws.onclose = () => {
                if (destroyed)
                    return;
                // Reconnect after 3 seconds
                reconnectTimer.current = setTimeout(connect, 3000);
            };
            ws.onerror = () => {
                ws.close();
            };
        }
        connect();
        return () => {
            destroyed = true;
            if (reconnectTimer.current)
                clearTimeout(reconnectTimer.current);
            wsRef.current?.close();
        };
    }, []);
}
