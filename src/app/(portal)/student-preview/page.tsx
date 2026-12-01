import type { Metadata } from "next";
import { StudentPreviewPage } from "@/components/pages/student-preview";

export const metadata: Metadata = { title: "Student Experience Preview" };

export default function Page() {
  return <StudentPreviewPage />;
}
