import type { Metadata } from "next";
import "./globals.css";
import Script from "next/script";
import { ThemeProvider } from "@/components/ThemeProvider"
import { Toaster } from "sonner"

export const metadata: Metadata = {
  title: "Alenta AI - AI Website Representative",
  description: "Transform your website into an active sales representative with Alenta AI",
  icons: {
    icon: "/icon.png",
  },
};

export default function SiteLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className="antialiased"
        suppressHydrationWarning
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <Toaster position="bottom-right" richColors theme="system" />
          <Script id="fprmain" src="/fprmain.js" strategy="beforeInteractive" />
          <Script id="fprjs" src="https://cdn.firstpromoter.com/fpr.js" strategy="afterInteractive" />
        </ThemeProvider>
      </body>
    </html>
  );
}
