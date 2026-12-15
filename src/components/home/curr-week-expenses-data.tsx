import { useSuspenseQuery } from "@tanstack/react-query";
import { formatAmount } from "@/lib/format-amount";
import { queries } from "@/queries";

export default function CurrWeekExpensesData() {
	const { data } = useSuspenseQuery(queries.expenses.home);

	return <p className="text-3xl">{formatAmount(data.week)}</p>;
}
