import type { Metadata } from "next";

import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";

import { siteOrigin } from "@/lib/search";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  robots: process.env.VERCEL_ENV === "preview" ? { index: false } : undefined,
  title: {
    default: "Pixworks AI — Create and edit images with AI",
    template: "%s · Pixworks AI",
  },
  description:
    "Generate campaign-ready images, fuse references, and make precise AI edits with Pixworks AI.",
  applicationName: "Pixworks AI",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-white antialiased">
        <SiteHeader />
        <main>{children}</main>
        <SiteFooter />
      </body>
    </html>
  );
}
