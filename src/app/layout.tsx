import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { site } from "@/content/site";
import { GardenLighting } from "@/components/GardenLighting";
import { PhotosNavigation } from "@/components/PhotosNavigation";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: site.name,
  description: site.intro.join(" "),
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth" className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}>
      <head>
        {/* Apply automatic lighting before the first paint, including direct project visits. */}
        <script dangerouslySetInnerHTML={{ __html:
          `(() => {
            const hour = new Date().getHours();
            let dark = hour < 6 || hour >= 18;
            try {
              const saved = JSON.parse(localStorage.getItem("garden-solar"));
              if (saved && saved.until > Date.now() && saved.zone === Intl.DateTimeFormat().resolvedOptions().timeZone) dark = saved.night;
            } catch {}
            document.documentElement.toggleAttribute("data-night", dark);
          })()`,
        }} />
      </head>
      <body className="min-h-full flex flex-col">
        <GardenLighting />
        <PhotosNavigation>{children}</PhotosNavigation>
      </body>
    </html>
  );
}
