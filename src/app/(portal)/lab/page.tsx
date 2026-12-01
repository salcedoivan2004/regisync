import type { Metadata } from "next";
import { Lab } from "@/components/pages/lab";

export const metadata: Metadata = { title: "Process Improvement Lab" };

export default function Page() {
  return <Lab />;
}
