import { createServerFn } from "@tanstack/react-start";
import { runServerFn } from "@/lib/effect";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { z } from "zod";
import { category, payee } from "@/db/schema";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

export const getPayeeById = createServerFn({ method: "GET" })
	.validator(
		z.object({
			payeeId: z.string(),
		}),
	)
	.handler(({ data }) =>
		runServerFn(
			"getPayeeById",
			Effect.gen(function* () {
				const user = yield* requireUser;
				const db = yield* Db;

				return yield* db.query((client) =>
					client
						.select({
							id: payee.id,
							name: payee.name,
							payee_upi_id: payee.payee_upi_id,
							category_id: category.id,
							category_name: category.description,
						})
						.from(payee)
						.innerJoin(category, eq(payee.category_id, category.id))
						.where(
							and(
								eq(payee.id, parseInt(data.payeeId)),
								eq(payee.user_id, user.id),
							),
						)
						.limit(1),
				);
			}).pipe(Effect.provide(AppLive)),
		),
	);
