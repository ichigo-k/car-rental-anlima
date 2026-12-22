import { AccountSkeleton } from "@/components/account-skeleton";

export default function Loading() {
  return (
    <AccountSkeleton
      active="bookings"
      variant="overview"
      label="Loading your account…"
    />
  );
}
