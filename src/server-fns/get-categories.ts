import { createServerFn } from "@tanstack/react-start";
import { runServerFn } from "@/lib/effect";
import { Effect } from "effect";
import { Category, category } from "@/db/schema";
import { Db } from "@/server/effect/db";
import { AppLive } from "@/server/effect/layers";
import { requireUser } from "./current-user";

export const getCategories = createServerFn({ method: "GET" }).handler(() =>
	runServerFn(
		"getCategories",
		Effect.gen(function* () {
			// Reference data only, but every server fn requires a session —
			// no anonymous endpoints.
			yield* requireUser;
			const db = yield* Db;

			const allCategories = yield* db.query((client) =>
				client
					.select()
					.from(category)
					.orderBy(category.parent_category, category.description),
			);

			const groupedCategories = {} as { [key: string]: Category[] };
			allCategories.forEach((category) => {
				if (!groupedCategories[category.parent_category]) {
					groupedCategories[category.parent_category] = [];
				}
				groupedCategories[category.parent_category].push(category);
			});

			const categoryList = Object.keys(groupedCategories).map(
				(parentCategory) => ({
					parentCategory,
					subCategories: groupedCategories[parentCategory],
				}),
			);

			return categoryList;
		}).pipe(Effect.provide(AppLive)),
	),
);
