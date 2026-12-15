import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/SiteFrame";
import { GlassCard } from "@/components/GlassCard";
import { site } from "@/content/site";

export const metadata: Metadata = {
  title: `Event photos | ${site.name}`,
  description: "Moments from BT Young Scientist and the NMCI national design competition.",
};

export default function EventPhotosPage() {
  return (
    <>
      <main className="site-frame flex-1 py-12">
        <Link href="/about" className="nav-link">← Back to about me</Link>
        <h1 className="project-title mt-8 mb-7 font-signature leading-none font-normal italic">A few proud moments</h1>
        <div className="grid gap-8">
          <section aria-labelledby="young-scientist">
            <h2 id="young-scientist" className="section-title mb-4">BT Young Scientist</h2>
            <GlassCard><p className="text-muted">Photos coming soon.</p></GlassCard>
          </section>
          <section aria-labelledby="nmci">
            <h2 id="nmci" className="section-title mb-4">NMCI national design competition</h2>
            <GlassCard><p className="text-muted">Photos coming soon.</p></GlassCard>
          </section>
        </div>
      </main>
      <Footer />
    </>
  );
}
