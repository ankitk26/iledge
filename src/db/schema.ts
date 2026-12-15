import {
	bigint,
	decimal,
	integer,
	pgTable,
	serial,
	text,
	timestamp,
	unique,
} from "drizzle-orm/pg-core";
import { user } from "./auth-schema";

const timestamps = {
	created_at: timestamp("created_at", { withTimezone: true })
		.defaultNow()
		.notNull(),
	updated_at: timestamp("updated_at", { withTimezone: true })
		.defaultNow()
		.notNull()
		.$onUpdate(() => new Date()),
};

export const category = pgTable("category", {
	id: serial("id").primaryKey(),
	description: text("description").notNull().unique(),
	icon_name: text("icon_name").default("CircleHelp").notNull(),
	parent_category: text("parent_category").default("Uncategorized").notNull(),
	...timestamps,
});

export const payee = pgTable(
	"payee",
	{
		id: serial("id").primaryKey(),
		payee_upi_id: text("payee_upi_id").notNull(),
		name: text("name").notNull(),
		category_id: integer("category_id")
			.default(0)
			.references(() => category.id, { onDelete: "set default" }),
		user_id: text("user_id").references(() => user.id, {
			onDelete: "set null",
		}),
		...timestamps,
	},
	// Per-user uniqueness: one user's payee must never collide with another
	// user's (the old global unique on payee_upi_id let one user's mail sync
	// rename another user's payee row via upsert).
	(t) => [unique("payee_user_upi_unique").on(t.user_id, t.payee_upi_id)],
);

export const expense = pgTable(
	"expense",
	{
		id: serial("id").primaryKey(),
		sender_upi_id: text("sender_upi_id").notNull(),
		payee_id: integer("payee_id")
			.notNull()
			.references(() => payee.id, { onDelete: "restrict" }),
		amount: decimal("amount").notNull(), // Use decimal for numeric
		transaction_date: timestamp("transaction_date", { withTimezone: true }),
		category_id: integer("category_id")
			.default(0)
			.references(() => category.id),
		upi_ref_no: text("upi_ref_no").notNull(),
		user_id: text("user_id").references(() => user.id),
		...timestamps,
	},
	// Per-user uniqueness: with the old global unique on upi_ref_no, the first
	// user to mail-sync "claimed" every transaction in the shared mailbox and
	// other users silently never saw it (onConflictDoNothing on the global key).
	(t) => [unique("expense_user_ref_unique").on(t.user_id, t.upi_ref_no)],
);

export type Category = typeof category.$inferSelect;

/**
 * Per-user IMAP incremental-sync cursor for the expense mail loader.
 * Lets a sync start from "UID last_uid + 1" instead of re-downloading
 * same-day mail bodies on every run.
 */
export const mailSyncState = pgTable("mail_sync_state", {
	user_id: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	uidvalidity: text("uidvalidity").notNull(),
	last_uid: bigint("last_uid", { mode: "number" }).notNull(),
	...timestamps,
});

export type MailSyncState = typeof mailSyncState.$inferSelect;
