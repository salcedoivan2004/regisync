import type { Metadata } from "next";
import { Payments } from "@/components/pages/payments";

export const metadata: Metadata = { title: "Payments & Transactions" };

export default function Page() {
  return <Payments />;
}
