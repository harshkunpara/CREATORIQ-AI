import type { Metadata } from "next";
import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import { ToastProvider } from "@/components/ui/ToastProvider";
import "./globals.css";

export const metadata: Metadata = {
  icons: { icon: { url: "/creatoriq-icon.svg", type: "image/svg+xml" } },
  title: "CREATORIQ AI | Influencer Campaign Intelligence & Budget Optimization",
  description:
    "Don't Guess. Predict. Invest. Grow. Multi-agent ML forecasting, engagement authenticity auditing, and constrained INR budget optimization for EnCode 2027.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <meta name="color-scheme" content="light" />
      </head>
      <body className="min-h-dvh flex flex-col text-slate-900">
        <a
          href="#main-content"
          className="visually-hidden fixed top-3 left-3 z-50 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-md"
        >
          Skip to main content
        </a>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
