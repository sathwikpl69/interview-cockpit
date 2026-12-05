"use client";
import { useMode } from "@/components/auth-gate";
import { MyInterviews } from "@/components/my-interviews";
import { Overview } from "@/components/overview";

/** Home: interviewers see their own interviews; admins see the live Overview. */
export default function Home() {
  const { mode } = useMode();
  return mode === "admin" ? <Overview /> : <MyInterviews />;
}
