import { site } from "@/content/site";
import { Arrow } from "./SiteFrame";
import { Signature } from "./Signature";
import { BackToGarden } from "./BackToGarden";
import { AboutStone } from "./AboutStone";
import { PhotosLink } from "./PhotosNavigation";
import "./AboutView.css";

// The same composition fills the camera at the end of the pan and at #about.
export function AboutView({ active = true }: { active?: boolean }) {
  return (
    <main className="about-page">
      {active && <AboutSand />}
      <article className="about-profile">
        <p className="about-label">About me</p>
        <h2 className="about-name"><Signature /></h2>
        <div className="about-bio">
          {site.about.map((paragraph, index) => (
            <p key={paragraph} className={index === 1 ? "about-events" : undefined}>
              <span>{paragraph}</span>
              {index === 1 && <PhotosLink className="about-photos-link" label="See photos from BT Young Scientist and the NMCI design competition"><Arrow direction="right" /></PhotosLink>}
            </p>
          ))}
          <nav aria-label="Projects and links">
            <a href="#projects">Projects <Arrow direction="down" /></a>
            <a href={site.github} target="_blank" rel="noreferrer">GitHub <Arrow /></a>
          </nav>
        </div>
      </article>
      <BackToGarden active={active} />
    </main>
  );
}

// The stones and loose petals travel with the quartz under the camera.
function AboutSand() {
  return (
    <div className="about-sand" aria-hidden="true">
      <div className="about-quartz" />
      <div className="about-surface">
        <AboutStone kind="rock" />
        <AboutStone kind="pebble" />
        {[
          [11, 23, 1, 21, 43], [18, 19, 3, 14, -25], [16, 8, 2, 13, 30],
          [76, 15, 0, 17, -34], [91, 28, 3, 21, 35], [88, 30, 2, 13, 150],
          [96, 59, 0, 16, -24], [80, 72, 1, 23, -42], [84, 84, 5, 37, 4],
          [77, 89, 4, 15, 118], [34, 91, 3, 19, -20], [22, 79, 2, 13, 145],
          [10, 64, 0, 17, 26], [13, 65, 4, 16, 36], [3, 45, 1, 22, -24],
        ].map(([x, y, sprite, size, angle]) => (
          <i className="petal" key={x} style={{
            left: `${x}%`, top: `${y}%`, rotate: `${angle}deg`, width: size,
            backgroundImage: `url(/garden/petal-${sprite}.webp)`,
          }} />
        ))}
      </div>
    </div>
  );
}
