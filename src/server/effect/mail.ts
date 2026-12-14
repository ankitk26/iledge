import { Context, Effect, Layer } from "effect";
import * as SemaphoreModule from "effect/Semaphore";
import { ImapFlow } from "imapflow";
import { ImapError, MailParseError } from "@/lib/effect";

/**
 * The mail (IMAP) service.
 *
 * The connection is cached and reused across calls (warm instances skip the
 * 1–3s TLS+AUTH handshake), calls are serialized through a semaphore (one
 * command stream per connection), and a failed call evicts the cached
 * connection so the next call reconnects fresh.
 */
export interface MailClientService {
	useSession<A>(
		f: (client: ImapFlow) => Effect.Effect<A, ImapError | MailParseError>,
	): Effect.Effect<A, ImapError | MailParseError>;
}

export class MailClient extends Context.Service<
	MailClient,
	MailClientService
>()("app/MailClient") {}

function openSession() {
	return Effect.tryPromise({
		try: async () => {
			const client = new ImapFlow({
				host: process.env.SMTP_SERVER || "imap.gmail.com",
				port: parseInt(process.env.SMTP_PORT || "993"),
				secure: true,
				logger: false,
				auth: {
					user: process.env.EMAIL_USER as string,
					pass: process.env.EMAIL_USER_PASSWORD as string,
				},
			});
			await client.connect();
			await client.mailboxOpen("[Gmail]/All Mail", { readOnly: true });
			return client;
		},
		catch: (cause) => new ImapError({ cause }),
	});
}

/** Best-effort logout — never fails the flow. */
function logoutQuiet(client: ImapFlow) {
	return Effect.tryPromise({
		try: () => client.logout(),
		catch: () => undefined,
	}).pipe(Effect.orDie);
}

function isAlive(client: ImapFlow) {
	return Boolean(client.usable && client.authenticated && client.mailbox);
}

/** Semaphore(1) serializes session usage over the shared connection. */
const makeMailClientService = (): MailClientService => {
	const semaphore = SemaphoreModule.makeUnsafe(1);
	let cached: ImapFlow | null = null;

	const withConnection = <A>(
		f: (client: ImapFlow) => Effect.Effect<A, ImapError | MailParseError>,
	): Effect.Effect<A, ImapError | MailParseError> =>
		Effect.gen(function* () {
			// Reconnect once when the (reused) connection dies mid-call
			const retryWithFresh = (dead: ImapFlow) =>
				Effect.gen(function* () {
					cached = null;
					yield* logoutQuiet(dead);
					const fresh = yield* openSession();
					cached = fresh;
					return yield* f(fresh);
				});

			if (cached && isAlive(cached)) {
				const client = cached;
				return yield* f(client).pipe(
					Effect.catchTag("ImapError", () => retryWithFresh(client)),
				);
			}

			if (cached) {
				// Stale leftover: best-effort logout before replacing
				const stale = cached;
				cached = null;
				yield* logoutQuiet(stale);
			}

			const client = yield* openSession();
			cached = client;
			return yield* f(client).pipe(
				Effect.catchTag("ImapError", () => retryWithFresh(client)),
			);
		});

	return {
		useSession: (f) => semaphore.withPermits(1)(withConnection(f)),
	};
};

export const MailClientLive = Layer.effect(
	MailClient,
	Effect.sync(makeMailClientService),
);
