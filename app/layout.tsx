import type { Metadata, Viewport } from "next";
import { Cormorant_Garamond, Manrope } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";

const manrope = Manrope({
  variable: "--font-sans",
  subsets: ["latin"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export async function generateMetadata(): Promise<Metadata> {
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "localhost:3000";
  const protocol = requestHeaders.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  const baseUrl = new URL(`${protocol}://${host}`);
  const title = "Chandi Ghar — Fine Silver Jewellery in Chandigarh";
  const description = "Discover handcrafted 925 silver rings, bangles, kadas, chains, panjeba and sets, plus a clear 10-month kitty plan.";
  const socialImage = new URL("/og.png", baseUrl).toString();

  return {
    metadataBase: baseUrl,
    title: { default: title, template: "%s · Chandi Ghar" },
    description,
    icons: {
      icon: "/images/generated/chandi-ghar-mark.webp",
      shortcut: "/images/generated/chandi-ghar-mark.webp",
    },
    openGraph: {
      type: "website",
      title,
      description,
      siteName: "Chandi Ghar",
      images: [{ url: socialImage, width: 1728, height: 910, alt: "Chandi Ghar — Silver, kept close." }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [socialImage],
    },
  };
}

export const viewport: Viewport = {
  themeColor: "#0b0d10",
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${manrope.variable} ${cormorant.variable}`}>{children}</body>
    </html>
  );
}
