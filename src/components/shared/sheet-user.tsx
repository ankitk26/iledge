import { useSuspenseQuery } from "@tanstack/react-query";
import { queries } from "@/queries";
import UserAvatar from "./user-avatar";

export default function SheetUser() {
	const { data } = useSuspenseQuery(queries.users.me);

	return (
		<div className="flex items-center gap-2">
			<UserAvatar className="cursor-pointer" />
			<div className="flex flex-col items-start text-sm">
				<div>{data?.name}</div>
				<div className="text-muted-foreground">{data?.email}</div>
			</div>
		</div>
	);
}
