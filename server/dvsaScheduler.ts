import { storage } from "./storage";

async function getDvsaToken(): Promise<string | null> {
  const tokenUrl = process.env.DVSA_TOKEN_URL;
  const clientId = process.env.DVSA_CLIENT_ID;
  const clientSecret = process.env.DVSA_CLIENT_SECRET;
  const scope = process.env.DVSA_SCOPE_URL;

  if (!tokenUrl || !clientId || !clientSecret || !scope) return null;

  const params = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
    scope,
  });

  try {
    const res = await fetch(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: params.toString(),
    });
    if (!res.ok) {
      console.error(`[DVSA] Token request failed: ${res.status}`);
      return null;
    }
    const data = await res.json();
    return data.access_token ?? null;
  } catch (err) {
    console.error("[DVSA] Token request error:", err);
    return null;
  }
}

export async function refreshAllVehicleMot(): Promise<void> {
  if (!process.env.DVSA_CLIENT_ID || !process.env.DVSA_API_KEY) {
    console.log("[DVSA] API credentials not configured — skipping daily refresh.");
    return;
  }

  console.log("[DVSA] Starting daily MOT refresh for all vehicles...");

  try {
    const vehicles = (await storage.getVehicles()).filter(v => v.status === 'active');
    if (vehicles.length === 0) {
      console.log("[DVSA] No vehicles found — nothing to refresh.");
      return;
    }

    const accessToken = await getDvsaToken();
    if (!accessToken) {
      console.error("[DVSA] Failed to obtain access token — daily refresh aborted.");
      return;
    }

    const apiKey = process.env.DVSA_API_KEY!;
    let refreshed = 0;
    let failed = 0;

    for (const vehicle of vehicles) {
      try {
        const url = `https://history.mot.api.gov.uk/v1/trade/vehicles/registration/${encodeURIComponent(vehicle.registration)}`;
        const res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "x-api-key": apiKey,
          },
        });

        if (res.ok) {
          const data = await res.json();
          const updates: Record<string, any> = {
            motData: data,
            motDataFetchedAt: new Date(),
          };
          // Update motDate from the most recent PASSED MOT test
          if (data.motTests && Array.isArray(data.motTests) && data.motTests.length > 0) {
            const sorted = [...data.motTests].sort((a: any, b: any) => {
              const dA = new Date(a.completedDate || a.expiryDate || 0);
              const dB = new Date(b.completedDate || b.expiryDate || 0);
              return dB.getTime() - dA.getTime();
            });
            // Use most recent PASSED test — failed tests have no expiryDate
            const passedTests = sorted.filter((t: any) =>
              typeof t.testResult === 'string' && t.testResult.toUpperCase() === 'PASSED'
            );
            const latestExpiry = passedTests[0]?.expiryDate ?? sorted[0]?.expiryDate;
            if (latestExpiry) {
              if (latestExpiry.includes('.')) {
                // Convert DD.MM.YYYY to YYYY-MM-DD
                const parts = latestExpiry.split('.');
                updates.motDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
              } else {
                updates.motDate = latestExpiry;
              }
            }
          }
          await storage.updateVehicle(vehicle.id, updates as any);
          refreshed++;
        } else if (res.status !== 404) {
          failed++;
          console.error(`[DVSA] ${vehicle.registration} returned ${res.status}`);
        }

        // Throttle to avoid rate limiting
        await new Promise((r) => setTimeout(r, 300));
      } catch (err) {
        failed++;
        console.error(`[DVSA] Error refreshing ${vehicle.registration}:`, err);
      }
    }

    console.log(
      `[DVSA] Daily refresh complete — ${refreshed} updated, ${failed} failed, ${vehicles.length} total.`
    );
  } catch (error) {
    console.error("[DVSA] Fatal error during daily refresh:", error);
  }
}

export function startDvsaScheduler(): void {
  const scheduleNext = () => {
    const now = new Date();
    const next = new Date();
    next.setHours(4, 5, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    const msUntilNext = next.getTime() - now.getTime();
    console.log(`[DVSA] Daily MOT refresh scheduled — next run at ${next.toISOString()}`);
    setTimeout(() => {
      refreshAllVehicleMot();
      setInterval(refreshAllVehicleMot, 24 * 60 * 60 * 1000);
    }, msUntilNext);
  };
  scheduleNext();
}
