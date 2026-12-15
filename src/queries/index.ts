import { queryOptions } from "@tanstack/react-query";
import { getCategories } from "@/server-fns/get-categories";
import { ExpensesQueryParams, getExpenses } from "@/server-fns/get-expenses";
import { getHomeSummary } from "@/server-fns/get-home-summary";
import { getMonthlyTotals } from "@/server-fns/get-monthly-totals";
import { getPayeeOverview } from "@/server-fns/get-payee-overview";
import { getPayeeTotals } from "@/server-fns/get-payee-totals";
import { getPayees } from "@/server-fns/get-payees";
import { getSearchPayeeIds } from "@/server-fns/get-search-payee-ids";
import { getUser } from "@/server-fns/get-user";

const expenseQueries = {
	// Whole dashboard in one request / one SQL round trip
	home: queryOptions({
		queryKey: ["home", "summary"],
		queryFn: () => getHomeSummary(),
	}),
	monthlyTotals: queryOptions({
		queryKey: ["monthly_totals"],
		queryFn: () => getMonthlyTotals(),
	}),
	filteredExpenses: ({ payees, month, year }: ExpensesQueryParams) =>
		queryOptions({
			queryKey: ["expenses", { payees, month, year }],
			queryFn: () => getExpenses({ data: { payees, month, year } }),
		}),
};

const payeeQueries = {
	all: queryOptions({
		queryKey: ["payees"],
		queryFn: () => getPayees(),
	}),
	totalsByMonthYear: ({
		month,
		year,
	}: {
		month: number | undefined;
		year: number | undefined;
	}) =>
		queryOptions({
			queryKey: ["payees", "totals", { month, year }],
			queryFn: () => getPayeeTotals({ data: { month, year } }),
		}),
	// Whole payee detail view in one request / one SQL round trip
	overview: (payees: string) =>
		queryOptions({
			queryKey: ["payee", "overview", payees],
			queryFn: () => getPayeeOverview({ data: { payees } }),
		}),
	bySearchQuery: (query?: string) =>
		queryOptions({
			queryKey: ["search", query],
			queryFn: () => getSearchPayeeIds({ data: { query: query ?? "" } }),
			enabled: query ? query.length >= 2 : false,
		}),
};

const categoryQueries = {
	all: queryOptions({
		queryKey: ["categories"],
		queryFn: () => getCategories(),
	}),
};

const userQueries = {
	me: queryOptions({
		queryKey: ["auth", "user"],
		queryFn: ({ signal }) => getUser({ signal }),
	}),
};

export const queries = {
	expenses: expenseQueries,
	payees: payeeQueries,
	categories: categoryQueries,
	users: userQueries,
};
