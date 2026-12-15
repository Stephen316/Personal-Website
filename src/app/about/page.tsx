import type { Metadata } from "next";
import { AboutView } from "@/components/AboutView";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: `About ${site.name}`,
  description: site.about[0],
};

export default function AboutPage() {
  return (
    <>
      <link rel="preload" as="image" href="/sand.webp" fetchPriority="high" />
      <AboutView />
    </>
  );
}
