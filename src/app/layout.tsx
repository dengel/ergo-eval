import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ergo Eval — Model comparison dashboard",
  description: "Evaluate Ergo 1.0 against GPT and Claude on quality, latency, and cost.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}