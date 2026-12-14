import { Context, Effect, Layer } from "effect";
import { AuthError, InvalidUserError } from "@/lib/effect";
import { getUser } from "@/server-fns/get-user";

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getUser>>>;

/**
 * The authentication service. Resolves the user for the current
 * request context (TanStack Start request → better-auth session).
 */
export interface AuthService {
	/** The session user, or fail with InvalidUserError when unauthenticated. */
	requireUser: Effect.Effect<SessionUser, AuthError | InvalidUserError>;
}

export class Auth extends Context.Service<Auth, AuthService>()("app/Auth") {}

export const AuthLive = Layer.succeed(Auth, {
	requireUser: Effect.gen(function* () {
		const user = yield* Effect.tryPromise({
			try: () => getUser(),
			catch: (cause) => new AuthError({ cause }),
		});

		if (!user) {
			return yield* Effect.fail(new InvalidUserError());
		}

		return user;
	}),
});
