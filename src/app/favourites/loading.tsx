import { AccountSkeleton } from "@/components/account-skeleton";

export default function Loading() {
  return (
    <AccountSkeleton
      active="favourites"
      variant="cars"
      label="Loading your favourites…"
    />
  );
}
