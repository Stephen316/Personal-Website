import type { Metadata } from "next";
import { PhotosLink } from "@/components/PhotosNavigation";
import { site } from "@/content/site";
import "./photos.css";

export const metadata: Metadata = {
  title: `Event photos | ${site.name}`,
  description: "Moments from BT Young Scientist and the NMCI national design competition.",
};

export default function EventPhotosPage() {
  return (
    <main className="event-photos">
      <div className="event-photos-content">
        <PhotosLink back className="nav-link">← Back to about me</PhotosLink>
        <h1>A few proud moments</h1>
        <div className="grid gap-8">
          <section aria-labelledby="young-scientist">
            <h2 id="young-scientist" className="section-title mb-4">BT Young Scientist</h2>
            <p>Photos coming soon.</p>
          </section>
          <section aria-labelledby="nmci">
            <h2 id="nmci" className="section-title mb-4">NMCI national design competition</h2>
            <p>Photos coming soon.</p>
          </section>
        </div>
      </div>
    </main>
  );
}
