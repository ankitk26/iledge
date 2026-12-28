import { useNavigate } from "@tanstack/react-router";
import type { PayeeTotalsRow } from "@/server-fns/get-payee-totals";
import { useInsightsStore } from "@/store/use-insights";
import { Button } from "../ui/button";
import { Input } from "../ui/input";

export default function InsightsSearchInput({
	filteredData,
}: {
	filteredData: PayeeTotalsRow[];
}) {
	const { searchQuery, setSearchQuery } = useInsightsStore();
	const navigate = useNavigate();

	return (
		<div className="flex w-full flex-col gap-3">
			<Input
				value={searchQuery}
				onChange={(e) => setSearchQuery(e.target.value)}
				placeholder="Search for payee by name or UPI ID..."
			/>
			{searchQuery && filteredData.length > 0 && (
				<Button
					variant="default"
					size="sm"
					className="w-fit"
					title="View insights on search results payee"
					onClick={() =>
						navigate({
							to: "/search",
							search: { query: searchQuery },
						})
					}
				>
					View search summary
				</Button>
			)}
		</div>
	);
}
