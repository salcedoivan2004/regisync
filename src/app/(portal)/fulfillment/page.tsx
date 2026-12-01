import type { Metadata } from "next";
import { Fulfillment } from "@/components/pages/fulfillment";

export const metadata: Metadata = { title: "Document Fulfillment" };

export default function Page() {
  return <Fulfillment />;
}
