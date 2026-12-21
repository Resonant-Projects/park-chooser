import { useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { getEffectiveTier, TIER_LIMITS } from "../../convex/lib/entitlements";
import { useAuth } from "../integrations/clerk/provider";

const ENTITLEMENT_TIME_BUCKET_MS = 60_000;

function getCurrentTimeBucket(): number {
	return Math.floor(Date.now() / ENTITLEMENT_TIME_BUCKET_MS) * ENTITLEMENT_TIME_BUCKET_MS;
}

/**
 * Hook combining Clerk's plan helper with Convex billing state.
 *
 * Billing state is descriptive only. Do not use this hook to gate features.
 */
export function useEntitlement() {
	const { has, isLoaded: isAuthLoaded } = useAuth();
	const convexEntitlement = useQuery(api.entitlements.getMyEntitlement);
	// Derive time-sensitive effectiveTier on the client so the Convex query stays deterministic
	// and never re-subscribes on timer ticks, while still picking up periodEnd expirations.
	const [now, setNow] = useState(getCurrentTimeBucket);
	useEffect(() => {
		const interval = setInterval(() => {
			setNow(getCurrentTimeBucket());
		}, ENTITLEMENT_TIME_BUCKET_MS);
		return () => clearInterval(interval);
	}, []);

	// Clerk is the primary source for current supporter status.
	const isSupporter = has?.({ plan: "monthly" }) ?? false;
	const effectiveTier = convexEntitlement ? getEffectiveTier(convexEntitlement, now) : undefined;
	const limits = effectiveTier ? TIER_LIMITS[effectiveTier] : undefined;

	return {
		// Billing/supporter state
		isSupporter,

		// Supporting details from Convex for account messaging
		periodEnd: convexEntitlement?.periodEnd,
		periodStart: convexEntitlement?.periodStart,
		isFreeTrial: convexEntitlement?.isFreeTrial,
		status: convexEntitlement?.status,
		tier: convexEntitlement?.tier,
		effectiveTier,
		limits,

		// Loading states
		isAuthLoaded,
		isLoading: !isAuthLoaded || convexEntitlement === undefined,
	};
}
