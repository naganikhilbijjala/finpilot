import { PageSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return <PageSkeleton title="Tax-loss finder" stats={false} cards={2} />;
}
