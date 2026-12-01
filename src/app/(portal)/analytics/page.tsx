import type { Metadata } from "next";
import { Analytics } from "@/components/pages/analytics";

export const metadata: Metadata = { title: "Quality Control Analytics" };

export default function Page() {
  return <Analytics />;
}
