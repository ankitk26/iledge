import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { tanstackStartCookies } from "better-auth/tanstack-start";
import { db } from "@/db";
import { user, session, account, verification } from "@/db/auth-schema";

export const auth = betterAuth({
	database: drizzleAdapter(db, {
		provider: "pg",
		schema: {
			user,
			session,
			account,
			verification,
		},
	}),

	session: {
		// cookieCache intentionally disabled: the library's signed cache
		// cookie is served without consulting the session row, so a revoked
		// session (or a revoked admin role) kept authorizing for up to its
		// 5-minute maxAge. Session checks now hit the DB every time.
		cookieCache: {
			enabled: false,
		},
		expiresIn: 2 * 60 * 60,
		updateAge: 60 * 30,
	},

	// Implicit account linking disabled: better-auth links a new OAuth
	// identity into an existing local user purely on a matching verified
	// email — so anyone who later verifies a released email address could
	// inherit that account's session (including the operator's admin role
	// and mailbox-sync grant). A GitHub identity only ever signs in as the
	// user row it created.
	account: {
		accountLinking: {
			enabled: false,
		},
	},

	// Only the deployment origin may talk to the auth API (baseURL is also
	// trusted implicitly; pinning it here makes that guarantee explicit).
	trustedOrigins: process.env.BETTER_AUTH_URL
		? [process.env.BETTER_AUTH_URL]
		: undefined,

	rateLimit: {
		window: 60, // 1 minute
		max: 20, // 20 requests per minute
	},

	user: {
		modelName: "user",
		additionalFields: {
			role: {
				type: "string",
				nullable: false,
				// Server-only: without input:false, better-auth's update-user
				// endpoint accepts a client-supplied role, letting any user
				// persist role:"admin" on their own account.
				input: false,
			},
		},
	},

	socialProviders: {
		github: {
			clientId: process.env.GITHUB_CLIENT_ID!,
			clientSecret: process.env.GITHUB_CLIENT_SECRET!,
		},
	},
	plugins: [tanstackStartCookies()],
});
