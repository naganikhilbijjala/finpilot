import { PageSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return <PageSkeleton title="Add transaction" stats={false} cards={1} />;
}
