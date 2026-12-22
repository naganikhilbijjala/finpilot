import { PageSkeleton } from "@/components/ui/Skeleton";

export default function Loading() {
  return <PageSkeleton title="Import CSV" stats={false} cards={1} />;
}
