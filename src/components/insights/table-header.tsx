import { ArrowDownIcon, ArrowUpIcon } from "@phosphor-icons/react";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { Button } from "../ui/button";
import { CardHeader } from "../ui/card";

export default function TableHeader() {
	const { sortBy, sortDirection } = useSearch({
		from: "/_protected/insights",
	});
	const navigate = useNavigate();

	return (
		<CardHeader className="flex justify-between rounded-none px-0">
			<Button
				variant="ghost"
				className="flex items-center gap-2"
				onClick={() => {
					if (sortDirection === "asc") {
						void navigate({
							to: "/insights",
							search: (prev) => ({
								...prev,
								sortDirection: "desc",
								sortBy: "name",
							}),
						});
					} else {
						void navigate({
							to: "/insights",
							search: (prev) => ({
								...prev,
								sortDirection: "asc",
								sortBy: "name",
							}),
						});
					}
				}}
			>
				<span className="font-semibold">Name</span>
				{sortBy === "name" ? (
					sortDirection === "asc" ? (
						<ArrowUpIcon className="size-4 text-muted-foreground" />
					) : (
						<ArrowDownIcon className="size-4 text-muted-foreground" />
					)
				) : null}
			</Button>

			<Button
				variant="ghost"
				className="flex items-center gap-2"
				onClick={() => {
					if (sortDirection === "asc") {
						void navigate({
							to: "/insights",
							search: (prev) => ({
								...prev,
								sortDirection: "desc",
								sortBy: "amount",
							}),
						});
					} else {
						void navigate({
							to: "/insights",
							search: (prev) => ({
								...prev,
								sortDirection: "asc",
								sortBy: "amount",
							}),
						});
					}
				}}
			>
				<span className="font-semibold">Amount</span>
				{sortBy === "amount" ? (
					sortDirection === "asc" ? (
						<ArrowUpIcon className="size-4 text-muted-foreground" />
					) : (
						<ArrowDownIcon className="size-4 text-muted-foreground" />
					)
				) : null}
			</Button>
		</CardHeader>
	);
}
