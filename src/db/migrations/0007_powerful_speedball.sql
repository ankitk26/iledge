ALTER TABLE "expense" DROP CONSTRAINT "expense_upi_ref_no_unique";--> statement-breakpoint
ALTER TABLE "payee" DROP CONSTRAINT "payee_payee_upi_id_unique";--> statement-breakpoint
ALTER TABLE "expense" ADD CONSTRAINT "expense_user_ref_unique" UNIQUE("user_id","upi_ref_no");--> statement-breakpoint
ALTER TABLE "payee" ADD CONSTRAINT "payee_user_upi_unique" UNIQUE("user_id","payee_upi_id");