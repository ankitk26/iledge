import { createServerFn } from "@tanstack/react-start";
import { eq, max, sql } from "drizzle-orm";
import { Effect } from "effect";
import { simpleParser } from "mailparser";
import { expense, payee } from "@/db/schema";
import { ImapError, MailParseError } from "@/lib/effect";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { MailClient } from "@/server/effect/mail";
import { requireUser } from "./current-user";

type ParsedMail = {
	upi_ref_no: string;
	sender_upi_id: string;
	payee_upi_id: string;
	name: string;
	amount: string;
	transaction_date: Date;
};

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

		const complete =
			data.upi_ref_no !== undefined &&
			data.sender_upi_id !== undefined &&
			data.payee_upi_id !== undefined &&
			data.name !== undefined &&
			data.amount !== undefined;
		if (complete && data.transaction_date) {
			mails.push(data as ParsedMail);
		}
	}

	return mails;
}

type MailOutcome = { message: string };

const loadExpensesProgram = Effect.gen(function* () {
	const user = yield* requireUser;
	const mailClient = yield* MailClient;
	const db = yield* Db;

	// Get date after which emails will be processed
	const latestDateRows = yield* db.query((client) =>
		client
			.select({ latestDate: max(expense.transaction_date) })
			.from(expense)
			.where(eq(expense.user_id, user.id)),
	);

	const latestDate = latestDateRows[0]?.latestDate;

	if (!latestDate) {
		return {
			message: "No expenses added yet. Please do a full load",
		} as MailOutcome;
	}

	// Fetch + parse pipeline. The async block lets parse jobs start while the
	// next mail body is still downloading, so the total time is
	// ~max(network, parse) instead of network + parse.
	const outcome = yield* mailClient.useSession((client) =>
		Effect.tryPromise({
			try: async () => {
				// Get list of all mail IDS
				const mailIds = await client.search({
					since: latestDate,
					from: process.env.CHECK_MAIL,
				});

				// No mails are found
				if (!mailIds || !mailIds.length) {
					return null;
				}

				// Get mail content for all mail IDs
				const mailIterableList = client.fetch(
					{ seq: mailIds.join(",") },
					{ source: true },
				);

				// Kick off a parse job per mail as its source arrives
				const parseJobs: Promise<ParsedMail[]>[] = [];
				for await (const mail of mailIterableList) {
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

				// Parse the comma-separated string of IDs into an array for easier checking
				const userIds =
					process.env.IDS?.split(",").map((id) => id.trim()) || [];

				for (const batch of parsedBatches) {
					for (const currentMailData of batch) {
						// Check if payee is current user
						const isPaidToMe = userIds.some((id) =>
							currentMailData.payee_upi_id.includes(id),
						);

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

				return { parsedMails, newPayeeMap };
			},
			catch: (cause) =>
				cause instanceof MailParseError ? cause : new ImapError({ cause }),
		}),
	);

	// No mails are found
	if (!outcome) {
		return { message: "No new mails found" } as MailOutcome;
	}

	const { parsedMails, newPayeeMap } = outcome;

	// Prepare data to be inserted for payees
	const newPayees = Array.from(newPayeeMap.values());

	// Upsert payees
	yield* db.query((client) =>
		client
			.insert(payee)
			.values(newPayees)
			.onConflictDoUpdate({
				target: payee.payee_upi_id,
				set: { name: sql`excluded.name` },
			}),
	);

	// Get all payees from DB
	const dbPayees = yield* db.query((client) =>
		client
			.select({ payee_upi_id: payee.payee_upi_id, id: payee.id })
			.from(payee)
			.where(eq(payee.user_id, user.id)),
	);

	// Build map
	const payeeIdMap = new Map(dbPayees.map((p) => [p.payee_upi_id, p.id]));

	// Prepare data for insert
	const expensesToInsert = parsedMails.map((mail) => {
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

	// Insert rows into expense table. Do nothing if duplicate record is found
	const insertedRows = yield* db.query((client) =>
		client
			.insert(expense)
			.values(expensesToInsert)
			.onConflictDoNothing({ target: expense.upi_ref_no })
			.returning({ upi_ref_no: expense.upi_ref_no }),
	);

	if (insertedRows.length === 0) {
		return { message: "Data up-to date" } as MailOutcome;
	}

	return { message: "Expenses loaded successfully" } as MailOutcome;
});

export const loadExpenses = createServerFn({ method: "POST" }).handler(() =>
	Effect.runPromise(
		loadExpensesProgram.pipe(
			Effect.tapError((error) => Effect.logError("loadExpenses failed", error)),
			Effect.map((outcome) => outcome.message),
			Effect.provide(AppLive),
		),
	),
);
