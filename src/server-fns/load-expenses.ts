import { createServerFn } from "@tanstack/react-start";
import { and, eq, inArray, max, sql } from "drizzle-orm";
import { Effect } from "effect";
import { simpleParser } from "mailparser";
import { z } from "zod";
import { expense, mailSyncState, payee } from "@/db/schema";
import { ImapError, MailParseError } from "@/lib/effect";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { MailClient } from "@/server/effect/mail";
import { requireUser } from "./current-user";

/**
 * A single UPI transaction parsed out of a notification mail. The schema is
 * the single source of truth: it types ParsedMail and validates each parsed
 * mail row (replacing the manual field-by-field completeness check).
 */
const parsedMailSchema = z.object({
	upi_ref_no: z.string(),
	sender_upi_id: z.string(),
	payee_upi_id: z.string(),
	name: z.string(),
	amount: z.string(),
	transaction_date: z.date(),
});

type ParsedMail = z.infer<typeof parsedMailSchema>;

type NewPayee = Pick<ParsedMail, "payee_upi_id" | "name"> & { user_id: string };

// The UPI notification mails are machine-generated with a stable structure:
// <span class="gmailmsg"> ... "Key: value" lines separated by <br> ... </span>.
// A targeted regex over the raw HTML is ~3x faster than a full DOM parse
// (validated against the full mail archive: identical output to cheerio).
const GMAIL_MSG_SPAN = /<span[^>]*class="gmailmsg"[^>]*>([\s\S]*?)<\/span>/gi;

function decodeEntities(value: string) {
	return value
		.replace(/&amp;/g, "&")
		.replace(/&lt;/g, "<")
		.replace(/&gt;/g, ">")
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&nbsp;/g, " ");
}

function parseMailRows(html: string, emailDate: Date | null): ParsedMail[] {
	const mails: ParsedMail[] = [];

	GMAIL_MSG_SPAN.lastIndex = 0;
	let match: RegExpExecArray | null;
	while ((match = GMAIL_MSG_SPAN.exec(html)) !== null) {
		const text = decodeEntities(
			match[1].replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""),
		);

		if (
			!text.includes("UPI Ref. No.") ||
			text.includes("Transaction Status: FAILED")
		) {
			continue;
		}

		const data: Partial<ParsedMail> = {};

		for (const line of text.split("\n")) {
			const trimmed = line.trim();
			if (!trimmed.includes(":")) continue;

			const separator = trimmed.indexOf(":");
			const key = trimmed.slice(0, separator).trim();
			const value = trimmed.slice(separator + 1).trim();

			switch (key) {
				case "UPI Ref. No.":
					data.upi_ref_no = value;
					break;
				case "From VPA":
					data.sender_upi_id = value;
					break;
				case "To VPA":
					data.payee_upi_id = value;
					break;
				case "Payee Name":
					data.name = value;
					break;
				case "Amount":
					data.amount = value;
					break;
				case "Transaction Date":
					data.transaction_date = emailDate ?? new Date();
					break;
			}
		}

		const parsed = parsedMailSchema.safeParse(data);
		if (parsed.success) {
			mails.push(parsed.data);
		}
	}

	return mails;
}

type MailOutcome = { message: string };

// Per-user sync throttle: at most one in-flight mail sync per user and a
// cooldown between syncs. Unthrottled, a single user (or tab) can hammer
// this endpoint and keep the one shared IMAP connection busy, starving
// every other user's syncs. In-memory by design (single server instance);
// a multi-instance deployment must move this to the database or Redis.
const SYNC_COOLDOWN_MS = 30_000;
const lastSyncAt = new Map<string, number>();
const inFlight = new Set<string>();

type SessionResult =
	| { kind: "no-expenses" }
	| {
			kind: "up-to-date";
			uidValidity: string;
			maxSeenUid: number;
	  }
	| {
			kind: "parsed";
			uidValidity: string;
			maxSeenUid: number;
			parsedMails: ParsedMail[];
			newPayeeMap: Map<string, NewPayee>;
	  };

const loadExpensesProgram = Effect.gen(function* () {
	const user = yield* requireUser;
	const mailClient = yield* MailClient;
	const db = yield* Db;

	// Read the sync cursor + latest stored transaction in parallel
	const [syncStateRows, latestDateRows] = yield* Effect.all([
		db.query((client) =>
			client
				.select()
				.from(mailSyncState)
				.where(eq(mailSyncState.user_id, user.id))
				.limit(1),
		),
		db.query((client) =>
			client
				.select({ latestDate: max(expense.transaction_date) })
				.from(expense)
				.where(eq(expense.user_id, user.id)),
		),
	]);

	const syncState = syncStateRows[0];
	const latestDate = latestDateRows[0]?.latestDate;

	if (!syncState && !latestDate) {
		return {
			message: "No expenses added yet. Please do a full load",
		} as MailOutcome;
	}

	// UID-incremental sync. With a valid cursor only mails newer than the
	// cursor are searched — same-day mails are never re-downloaded, and the
	// "up-to-date" check costs one cheap UID search. Falls back to the
	// date-based window when there is no cursor or UIDVALIDITY changed.
	const sessionResult = yield* mailClient.useSession((client) =>
		// The async block is required: the fetch iterator is awaited while
		// parse jobs start as each body arrives (fetch/parse overlapped).
		Effect.tryPromise({
			try: async () => {
				const uidValidity = client.mailbox
					? String(client.mailbox.uidValidity)
					: null;
				const hasValidCursor =
					!!syncState && !!uidValidity && syncState.uidvalidity === uidValidity;

				// Which mails are candidates?
				let candidateUids: number[] = [];
				if (hasValidCursor) {
					const result = await client.search(
						{
							uid: `${syncState.last_uid + 1}:*`,
							from: process.env.CHECK_MAIL,
						},
						{ uid: true },
					);
					candidateUids = result || [];
				} else {
					if (!latestDate) {
						return { kind: "no-expenses" } as SessionResult;
					}
					const result = await client.search(
						{
							since: latestDate,
							from: process.env.CHECK_MAIL,
						},
						{ uid: true },
					);
					candidateUids = result || [];
				}

				// Nothing new in the mailbox — the cheap "up-to-date" path
				if (!candidateUids.length) {
					return {
						kind: "up-to-date",
						uidValidity: uidValidity ?? "",
						maxSeenUid: hasValidCursor ? syncState.last_uid : 0,
					} as SessionResult;
				}

				// Download + parse only the candidate mails, overlapped with the
				// network fetch (a parse job starts as each body arrives)
				const parseJobs: Promise<ParsedMail[]>[] = [];
				for await (const mail of client.fetch(
					{ uid: candidateUids.join(",") },
					{ source: true },
				)) {
					parseJobs.push(
						simpleParser(mail.source!).then((parsedEmail) =>
							parseMailRows(
								parsedEmail.html || "",
								parsedEmail.date ?? new Date(),
							),
						),
					);
				}

				const parsedBatches = await Promise.all(parseJobs);

				const parsedMails: ParsedMail[] = [];
				const newPayeeMap = new Map<string, NewPayee>();

				// Parse the comma-separated string of own UPI IDs. Match a payee
				// VPA exactly (full VPA or local part before "@") — the old
				// substring `includes` check let any transaction sent to a VPA
				// that merely *contained* one of these strings (e.g.
				// "evil+<yourhandle>@bank") be spoofed into "paid to me" income.
				const userIds =
					process.env.IDS?.split(",").map((id) => id.trim()) || [];

				const isOwnVpa = (vpa: string) => {
					const value = vpa.trim().toLowerCase();
					const localPart = value.split("@")[0];
					return userIds.some((id) => {
						const own = id.trim().toLowerCase();
						return value === own || localPart === own.split("@")[0];
					});
				};

				for (const batch of parsedBatches) {
					for (const currentMailData of batch) {
						// Check if payee is current user
						const isPaidToMe = isOwnVpa(currentMailData.payee_upi_id);

						// If yes, then invert amount's sign
						if (isPaidToMe) {
							currentMailData.amount = "-" + currentMailData.amount;
						}

						// Push mail data
						parsedMails.push(currentMailData);

						// Push payee data
						newPayeeMap.set(currentMailData.payee_upi_id, {
							payee_upi_id: currentMailData.payee_upi_id,
							name: currentMailData.name,
							user_id: user.id,
						});
					}
				}

				// The cursor covers every candidate UID (UIDs grow monotonically)
				const maxSeenUid = Math.max(
					hasValidCursor ? syncState.last_uid : 0,
					...candidateUids,
				);

				return {
					kind: "parsed",
					uidValidity: uidValidity ?? "",
					maxSeenUid,
					parsedMails,
					newPayeeMap,
				} as SessionResult;
			},
			catch: (cause) =>
				cause instanceof MailParseError ? cause : new ImapError({ cause }),
		}),
	);

	// No expenses stored yet (bootstrap handled by the date fallback above)
	if (sessionResult.kind === "no-expenses") {
		return {
			message: "No expenses added yet. Please do a full load",
		} as MailOutcome;
	}

	const { uidValidity, maxSeenUid } = sessionResult;

	// Advance the cursor on every accounted-for path
	if (uidValidity && maxSeenUid > (syncState?.last_uid ?? 0)) {
		yield* db.query((client) =>
			client
				.insert(mailSyncState)
				.values({
					user_id: user.id,
					uidvalidity: uidValidity,
					last_uid: maxSeenUid,
				})
				.onConflictDoUpdate({
					target: mailSyncState.user_id,
					set: {
						uidvalidity: uidValidity,
						last_uid: maxSeenUid,
						updated_at: new Date(),
					},
				}),
		);
	}

	if (sessionResult.kind === "up-to-date") {
		return { message: "Data up-to date" } as MailOutcome;
	}

	const { parsedMails, newPayeeMap } = sessionResult;

	// Nothing parsed at all (e.g. only FAILED transactions in the window)
	if (parsedMails.length === 0) {
		return { message: "Data up-to date" } as MailOutcome;
	}

	// Check which mails are already stored before touching any writes.
	// Keeps the loader idempotent even when the cursor was missing or reset.
	const parsedRefs = parsedMails.map((mail) => mail.upi_ref_no);
	const existingRefs = yield* db.query((client) =>
		client
			.select({ upi_ref_no: expense.upi_ref_no })
			.from(expense)
			.where(
				and(
					eq(expense.user_id, user.id),
					inArray(expense.upi_ref_no, parsedRefs),
				),
			),
	);

	const knownRefs = new Set(existingRefs.map((row) => row.upi_ref_no));
	const newMails = parsedMails.filter(
		(mail) => !knownRefs.has(mail.upi_ref_no),
	);

	if (newMails.length === 0) {
		return { message: "Data up-to date" } as MailOutcome;
	}

	// Get only the payees relevant to the new mails (was: all user payees)
	const newPayeeUpiIds = Array.from(
		new Set(newMails.map((mail) => mail.payee_upi_id)),
	);
	const relevantPayees = yield* db.query((client) =>
		client
			.select({
				payee_upi_id: payee.payee_upi_id,
				id: payee.id,
				name: payee.name,
			})
			.from(payee)
			.where(
				and(
					eq(payee.user_id, user.id),
					inArray(payee.payee_upi_id, newPayeeUpiIds),
				),
			),
	);

	const relevantPayeeMap = new Map(
		relevantPayees.map((p) => [p.payee_upi_id, p]),
	);

	// Upsert only payees that are new or renamed
	const newPayees = newPayeeUpiIds
		.map((payee_upi_id) => {
			const existing = relevantPayeeMap.get(payee_upi_id);
			const name = newPayeeMap.get(payee_upi_id)?.name ?? "";
			if (existing && existing.name === name) {
				return null;
			}
			return { payee_upi_id, name, user_id: user.id };
		})
		.filter(
			(p): p is { payee_upi_id: string; name: string; user_id: string } =>
				p !== null,
		);

	if (newPayees.length > 0) {
		yield* db.query((client) =>
			client
				.insert(payee)
				.values(newPayees)
				// Conflict on the PER-USER unique key. The old global
				// `payee_upi_id` key let this user's sync rename another user's
				// payee row via the `set` below.
				.onConflictDoUpdate({
					target: [payee.user_id, payee.payee_upi_id],
					set: { name: sql`excluded.name`, updated_at: new Date() },
				}),
		);
	}

	// Re-fetch scoped payees (covers rows inserted above)
	const scopedPayees =
		newPayees.length > 0
			? yield* db.query((client) =>
					client
						.select({ payee_upi_id: payee.payee_upi_id, id: payee.id })
						.from(payee)
						.where(
							and(
								eq(payee.user_id, user.id),
								inArray(payee.payee_upi_id, newPayeeUpiIds),
							),
						),
				)
			: relevantPayees.map((p) => ({ payee_upi_id: p.payee_upi_id, id: p.id }));

	// Build map
	const payeeIdMap = new Map(scopedPayees.map((p) => [p.payee_upi_id, p.id]));

	// Prepare data for insert
	const expensesToInsert = newMails.map((mail) => {
		const payeeId = payeeIdMap.get(mail.payee_upi_id);

		return {
			upi_ref_no: mail.upi_ref_no,
			sender_upi_id: mail.sender_upi_id,
			amount: mail.amount,
			transaction_date: mail.transaction_date,
			payee_id: payeeId ?? 0,
			user_id: user.id,
		};
	});

	// Insert rows into expense table. Do nothing if the same user already
	// stored this record. The conflict target is the PER-USER unique key —
	// the old global `upi_ref_no` key meant the first user to sync claimed
	// every transaction in the shared mailbox and other users never saw it.
	const insertedRows = yield* db.query((client) =>
		client
			.insert(expense)
			.values(expensesToInsert)
			.onConflictDoNothing({
				target: [expense.user_id, expense.upi_ref_no],
			})
			.returning({ upi_ref_no: expense.upi_ref_no }),
	);

	if (insertedRows.length === 0) {
		return { message: "Data up-to date" } as MailOutcome;
	}

	return { message: "Expenses loaded successfully" } as MailOutcome;
});

const throttledLoadExpensesProgram = Effect.gen(function* () {
	const user = yield* requireUser;

	if (inFlight.has(user.id)) {
		return { message: "A sync is already in progress." } as MailOutcome;
	}
	const last = lastSyncAt.get(user.id);
	if (last !== undefined && Date.now() - last < SYNC_COOLDOWN_MS) {
		return {
			message: "Please wait a few seconds between syncs.",
		} as MailOutcome;
	}

	inFlight.add(user.id);
	lastSyncAt.set(user.id, Date.now());

	// Release the in-flight slot no matter how the sync ends
	return yield* loadExpensesProgram.pipe(
		Effect.ensuring(Effect.sync(() => inFlight.delete(user.id))),
	);
});

export const loadExpenses = createServerFn({ method: "POST" }).handler(() =>
	Effect.runPromise(
		throttledLoadExpensesProgram.pipe(
			Effect.tapError((error) => Effect.logError("loadExpenses failed", error)),
			Effect.map((outcome) => outcome.message),
			Effect.provide(AppLive),
		),
	),
);
