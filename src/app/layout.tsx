import type { Metadata } from "next";
import { IBM_Plex_Sans, IBM_Plex_Mono } from "next/font/google";
import { AuthGate } from "@/components/auth-gate";
import { ThemedToaster, themeScript } from "@/components/theme";
import "./globals.css";

const plex = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "600"] });

export const metadata: Metadata = {
  title: "Interview Cockpit",
  description: "Run structured technical interviews: timer, questions, tasks and scoring.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${plex.variable} ${plexMono.variable} h-full antialiased`}>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>{/* browser extensions (Grammarly) add attributes here */}
        <AuthGate>{children}</AuthGate>
        <ThemedToaster />
      </body>
    </html>
  );
}
