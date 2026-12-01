import type { Metadata } from "next";
import { Workload } from "@/components/pages/workload";

export const metadata: Metadata = { title: "Workload Management" };

export default function Page() {
  return <Workload />;
}
