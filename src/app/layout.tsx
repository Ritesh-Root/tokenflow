import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TokenFlow",
  description: "The waiting room that tells you when.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
