import { Effect } from "effect";
import { Auth } from "@/server/effect/auth";

/**
 * Resolve the authenticated user for the current request,
 * or fail with InvalidUserError (no session).
 * Implemented by the Auth service; requirements provided by AppLive.
 */
export const requireUser = Effect.gen(function* () {
	const auth = yield* Auth;
	return yield* auth.requireUser;
});
