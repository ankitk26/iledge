import { useSuspenseQuery } from "@tanstack/react-query";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { queries } from "@/queries";

export default function UserAvatar({ className }: { className?: string }) {
	const { data } = useSuspenseQuery(queries.users.me);

	return (
		<Avatar className={className}>
			<AvatarImage src={data?.image ?? ""} alt={data?.name} />
			<AvatarFallback className="animate-pulse" />
		</Avatar>
	);
}
