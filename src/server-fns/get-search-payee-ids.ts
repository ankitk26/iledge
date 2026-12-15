import { createServerFn } from "@tanstack/react-start";
import { runServerFn } from "@/lib/effect";
import { and, eq, ilike, or } from "drizzle-orm";
import { Effect } from "effect";
import { z } from "zod";
import { payee } from "@/db/schema";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

export const getSearchPayeeIds = createServerFn({ method: "GET" })
	.validator(
		z.object({
			query: z.string(),
		}),
	)
	.handler(({ data }) =>
		runServerFn(
			"getSearchPayeeIds",
			Effect.gen(function* () {
				const user = yield* requireUser;
				const db = yield* Db;

				const payees = yield* db.query((client) =>
					client
						.select({
							id: payee.id,
						})
						.from(payee)
						.where(
							and(
								or(
									ilike(payee.name, `%${data.query}%`),
									ilike(payee.payee_upi_id, `%${data.query}%`),
								),
								eq(payee.user_id, user.id),
							),
						),
				);

				return payees.map((payee) => payee.id.toString()).join(",");
			}).pipe(Effect.provide(AppLive)),
		),
	);
