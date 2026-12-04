import { Suspense } from "react";
import { ListView } from "@/components/list-view";

// One static shell for every list (`/list?id=…`), so a single cached page works offline for all lists.
export default function ListPage() {
  return (
    <Suspense>
      <ListView />
    </Suspense>
  );
}
