import type { Metadata } from "next";
import { getOrgName } from "@/lib/workspace";
import { isReadOnly } from "@/lib/settings";
import { Sidebar } from "@/components/Sidebar";
import "./globals.css";

// The layout reads the workspace name from the DB, so nothing is prerendered at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "SentinelGate dashboard",
  description: "Prompt guardrail dashboard: verdicts, policies, API keys.",
  robots: { index: false },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const orgName = await getOrgName();
  return (
    <html lang="en">
      <body className="flex min-h-screen font-sans antialiased">
        <Sidebar orgName={orgName} readOnly={isReadOnly()} />
        <main className="min-w-0 flex-1 px-8 py-6">{children}</main>
      </body>
    </html>
  );
}
