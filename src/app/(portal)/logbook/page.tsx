import type { Metadata } from "next";
import { Logbook } from "@/components/pages/logbook";

export const metadata: Metadata = { title: "Digital Logbook" };

export default function Page() {
  return <Logbook />;
}
