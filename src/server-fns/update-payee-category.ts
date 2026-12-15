import { createServerFn } from "@tanstack/react-start";
import { and, eq } from "drizzle-orm";
import { Effect } from "effect";
import { z } from "zod";
import { payee } from "@/db/schema";
import { runServerFn, UnauthorizedError } from "@/lib/effect";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

export const updatePayeeCategory = createServerFn({ method: "POST" })
	.validator(
		z.object({
			payeeId: z.number(),
			updatedCategoryId: z.number(),
		}),
	)
	.handler(({ data }) =>
		runServerFn(
			"updatePayeeCategory",
			Effect.gen(function* () {
				const user = yield* requireUser;
				const db = yield* Db;

				const checkPayee = yield* db.query((client) =>
					client
						.select()
						.from(payee)
						.where(and(eq(payee.id, data.payeeId), eq(payee.user_id, user.id)))
						.limit(1),
				);

				if (checkPayee.length === 0) {
					return yield* Effect.fail(new UnauthorizedError());
				}

				yield* db.query((client) =>
					client
						.update(payee)
						.set({
							category_id: data.updatedCategoryId,
						})
						.where(eq(payee.id, data.payeeId)),
				);
			}).pipe(Effect.provide(AppLive)),
		),
	);
