import { useSuspenseQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { queries } from "@/queries";
import CategoryDialog from "../admin/category-dialog";
import { Badge } from "../ui/badge";
import UpdateCategoryButton from "./update-category-button";

export default function PayeeTitle() {
	const { payeeId } = useParams({ from: "/_protected/payees/$payeeId" });
	const { data } = useSuspenseQuery(queries.payees.overview(payeeId));

	const payee = data.info[0];

	return (
		<div className="flex w-full items-center justify-between">
			<div>
				<h2 className="text-xl font-semibold">{payee.name}</h2>
				<p className="text-muted-foreground">{payee.payee_upi_id}</p>
				<Badge className="mt-4" variant="secondary">
					{payee.category_name}
				</Badge>
			</div>

			<UpdateCategoryButton
				payee={{
					id: payee.id,
					name: payee.name,
					payee_upi_id: payee.payee_upi_id,
					category_id: payee.category_id,
				}}
			/>
			<CategoryDialog />
		</div>
	);
}
