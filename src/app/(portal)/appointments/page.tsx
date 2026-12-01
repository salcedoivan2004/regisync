import type { Metadata } from "next";
import { Appointments } from "@/components/pages/appointments";

export const metadata: Metadata = { title: "Appointments & Capacity" };

export default function Page() {
  return <Appointments />;
}
