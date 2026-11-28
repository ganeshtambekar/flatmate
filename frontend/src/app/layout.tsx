import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FlatMate — Shared Living Discovery Platform (Pune Pilot)",
  description:
    "Find compatible flatmates, discover verified flats & PGs with transparent monthly costs, build roommate squads, and manage shared living.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
