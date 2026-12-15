import { ArrowsClockwiseIcon } from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cn } from "cn";
import { toast } from "@/components/ui/toast";
import { loadExpenses } from "@/server-fns/load-expenses";
import { Button } from "../ui/button";

export default function LoadExpensesButton({
	className,
}: {
	className?: string;
}) {
	const queryClient = useQueryClient();

	const loadExpensesMutation = useMutation({
		mutationFn: () => loadExpenses(),
		onSuccess: async (data) => {
			await queryClient.invalidateQueries();
			toast.success(data ?? "Load successful");
		},
		onError: async () => {
			toast.error("Load unsuccessful", {
				description: "Something went wrong. Try again later",
			});
			await queryClient.invalidateQueries();
		},
	});

	return (
		<Button
			size="icon"
			variant="outline"
			onClick={() => loadExpensesMutation.mutate()}
			disabled={loadExpensesMutation.isPending}
			className={cn("w-full lg:size-9", className)}
		>
			{loadExpensesMutation.isPending ? (
				<ArrowsClockwiseIcon className="animate-spin" />
			) : (
				<ArrowsClockwiseIcon />
			)}
		</Button>
	);
}
