import type { Metadata, Viewport } from "next";
import { getOrgName } from "@/lib/workspace";
import { isReadOnly } from "@/lib/settings";
import { Sidebar } from "@/components/Sidebar";
import "./globals.css";

// The layout reads the workspace name from the DB, so nothing is prerendered at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SentinelGate dashboard",
  description: "Prompt guardrail dashboard: verdicts, policies and rules.",
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#0a1020", colorScheme: "dark" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const orgName = await getOrgName();
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col font-sans md:flex-row antialiased">
        <Sidebar orgName={orgName} readOnly={isReadOnly()} />
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8">{children}</main>
      </body>
    </html>
  );
}
