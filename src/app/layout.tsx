import type { Metadata } from "next";

import { fonts } from "@/styles/fonts";
import "@/styles/globals.css";
import { cn } from "@/utils/cn";

export const metadata: Metadata = {
  title: "An opinionated Next.js starter template",
  description: "Created by Patrick Kelly",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body
        className={cn(
          (fonts.sans.variable, fonts.mono.variable, "antialiased"),
        )}
      >
        {children}
      </body>
    </html>
  );
}
