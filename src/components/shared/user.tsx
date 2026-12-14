import { useSuspenseQuery } from "@tanstack/react-query";
import { queries } from "@/queries";
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import UserAvatar from "./user-avatar";

export default function User() {
	const { data } = useSuspenseQuery(queries.users.me);

	return (
		<DropdownMenu>
			<DropdownMenuTrigger
				render={
					<button type="button" className="rounded-none">
						<UserAvatar className="size-9" />
					</button>
				}
			/>
			<DropdownMenuContent align="end" className="w-64 min-w-64">
				<DropdownMenuGroup>
					<DropdownMenuLabel className="text-sm font-medium text-foreground">
						{data?.name}
					</DropdownMenuLabel>
					<DropdownMenuSeparator />
					<DropdownMenuLabel className="truncate" title={data?.email ?? ""}>
						{data?.email}
					</DropdownMenuLabel>
				</DropdownMenuGroup>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
