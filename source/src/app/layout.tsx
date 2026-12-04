import type { Metadata } from "next";
import { Navbar } from "@/components/Navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Utility Bill Decoder — KE, LESCO & IESCO",
  description:
    "AI-powered Pakistani electricity bill decoder with strict Level 1 extraction and code-verified Level 2 Q&A.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen text-slate-900">
        <Navbar />
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:py-7">
          {children}
        </main>
      </body>
    </html>
  );
}
