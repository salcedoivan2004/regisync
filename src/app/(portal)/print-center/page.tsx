import type { Metadata } from "next";
import { PrintCenter } from "@/components/pages/print-center";

export const metadata: Metadata = { title: "Automated Print Center" };

export default function Page() {
  return <PrintCenter />;
}
