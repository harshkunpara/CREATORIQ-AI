import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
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
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var s=localStorage.getItem("color-scheme");if(s==="light"||s==="dark"){document.querySelector('meta[name="color-scheme"]').content=s;}}catch(e){}`,
          }}
        />
      </head>
      <body className="min-h-dvh flex flex-col">
        <a href="#main-content" className="visually-hidden fixed top-3 left-3 z-50 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
