import { site, type Project } from "@/content/site";

export const person = {
  "@type": "Person",
  "@id": site.origin + "/#person",
  name: site.name,
  url: site.origin,
  sameAs: [site.github],
  affiliation: { "@type": "CollegeOrUniversity", name: "Dublin City University" },
};

export function JsonLd({ graph }: { graph: object[] }) {
  const json = JSON.stringify({ "@context": "https://schema.org", "@graph": graph });
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json.replace(/</g, "\\u003c") }} />;
}

const topics: Record<string, string> = {
  unicad: "Python CAD Converter for SOLIDWORKS and Fusion",
  "dcu-timetables": "DCU Timetable, Lab Rotations and Deadlines",
  "t3-code": "Unofficial Fork with Remote PC Wake and Spotify",
  equilibrium: "Smart HVAC Control with Wireless Room Sensors",
  repoworld: "Discover Trending GitHub Repositories",
  superfit: "iOS Fitness and Calorie Tracker",
};

export function projectSeo(project: Project) {
  const topic = topics[project.slug];
  return {
    topic,
    title: [project.name, topic, site.name].filter(Boolean).join(" | "),
    description: project.slug === "repoworld"
      ? "Browse trending GitHub repositories, filter by language or licence, and save projects for later with RepoWorld, built for the DCU and Whop hackathon."
      : project.summary,
    url: site.origin + "/projects/" + project.slug,
    image: site.origin + "/social/" + project.slug + ".png",
  };
}
