import { Context, Effect, Layer } from "effect";
import { ImapFlow } from "imapflow";
import { ImapError, MailParseError } from "@/lib/effect";

/**
 * The mail (IMAP) service. Each useSession opens a fresh authenticated
 * IMAP session, runs the given callback against it, and always logs out —
 * guaranteed by Effect resource management, even on failure or interruption.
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

export const MailClientLive = Layer.succeed(MailClient, {
	useSession: (f) =>
		Effect.acquireRelease(openSession(), (client) =>
			Effect.tryPromise({
				try: () => client.logout(),
				catch: () => undefined,
			}).pipe(Effect.orDie),
		).pipe(
			Effect.flatMap((client) => f(client)),
			Effect.scoped,
		),
});
