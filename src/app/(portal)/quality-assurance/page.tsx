import type { Metadata } from "next";
import { QualityAssurance } from "@/components/pages/quality-assurance";

export const metadata: Metadata = { title: "Quality Assurance" };

export default function Page() {
  return <QualityAssurance />;
}
