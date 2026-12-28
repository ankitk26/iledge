import { useSearch } from "@tanstack/react-router";
import type { PayeeTotalsRow } from "@/server-fns/get-payee-totals";
import InsightsSearchInput from "./insights-search-input";
import MonthFilter from "./month-filter";
import YearFilter from "./year-filter";

export default function FilterSection({
	filteredData,
}: {
	filteredData: PayeeTotalsRow[];
}) {
	const { view } = useSearch({ from: "/_protected/insights" });

	return (
		<div className="flex flex-col items-start gap-6 lg:flex-row">
			<InsightsSearchInput filteredData={filteredData} />

			{view === "monthly" && (
				<div className="flex w-full items-center justify-between gap-4">
					<YearFilter />
					<MonthFilter />
				</div>
			)}
		</div>
	);
}
