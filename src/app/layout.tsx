import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Novel Studio — Cloud Writing Workspace",
  description: "Full-stack novel writing, story bible, version history, and EPUB/HTML/Markdown export.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark">
      <body>{children}</body>
    </html>
  );
}
