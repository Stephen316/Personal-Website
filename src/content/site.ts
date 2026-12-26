// Site identity lives here. Edit project copy with npm run edit:projects.
import projectContent from "./projects.json";

import type { StaticImageData } from "next/image";
import darkSide from "./covers/dark-side-of-the-moon.webp";
import slowRush from "./covers/the-slow-rush.webp";
import day from "./screenshots/dcu-day.webp";
import week from "./screenshots/dcu-week.webp";
import deadlines from "./screenshots/dcu-deadlines.webp";
import equilibrium from "./screenshots/equilibrium.webp";
import repoworld from "./screenshots/repoworld.webp";
import t3 from "./screenshots/t3-code.webp";
import t3Next from "./screenshots/t3-code-next.webp";
import kit from "./screenshots/unicad.webp";

export type Screenshot = {
  image: StaticImageData;
  alt: string;
  albumFade?: {
    nextImage: StaticImageData;
    covers: [{ image: StaticImageData; title: string }, { image: StaticImageData; title: string }];
  };
};

export type Project = {
  slug: string; // its page is /projects/<slug>
  name: string;
  summary: string;
  stack: string[];
  links: { label: string; href: string }[];
  screenshots?: Screenshot[];
  about?: { what: string; built: string };
};

export const site = {
  origin: "https://stephenharcourt.com",
  name: "Stephen Harcourt",
  intro: ["I build apps and tools that people", "don’t need yet. I’m a visionary."],
  about: [
    "Hi, I'm Stephen, a first year engineering student in DCU. I love challenging myself and building cool things. I think it's my artistic background (hopefully it shows in this website).",
    "I took part in BT Young Scientist (SYS now), and won a national design competition by the NMCI in third year where I competed against people three years older than me",
    "I want to make a difference in the world, no matter how big or small it will be. I'm just trying to make myself stand out like every other young person these days!",
  ],
  github: "https://github.com/Stephen316",
};

export const images: Record<string, StaticImageData> = {
  "./covers/dark-side-of-the-moon.webp": darkSide,
  "./covers/the-slow-rush.webp": slowRush,
  "./screenshots/dcu-day.webp": day,
  "./screenshots/dcu-week.webp": week,
  "./screenshots/dcu-deadlines.webp": deadlines,
  "./screenshots/equilibrium.webp": equilibrium,
  "./screenshots/repoworld.webp": repoworld,
  "./screenshots/t3-code.webp": t3,
  "./screenshots/t3-code-next.webp": t3Next,
  "./screenshots/unicad.webp": kit,
};

function imageFor(path: string): StaticImageData {
  const image = images[path];
  if (!image) throw new Error(`Unknown project image: ${path}`);
  return image;
}

// The editor saves project copy to projects.json; image imports stay static for Next.js.
type ProjectCopy = Omit<Project, "screenshots"> & {
  screenshots?: {
    image: string;
    alt: string;
    albumFade?: {
      nextImage: string;
      covers: { image: string; title: string }[];
    };
  }[];
};
const content: ProjectCopy[] = projectContent;

export const projects: Project[] = content.map((project) => ({
  ...project,
  screenshots: project.screenshots?.map(({ image, albumFade, ...shot }) => ({
    ...shot,
    image: imageFor(image),
    albumFade: albumFade ? {
      nextImage: imageFor(albumFade.nextImage),
      covers: [
        { ...albumFade.covers[0], image: imageFor(albumFade.covers[0].image) },
        { ...albumFade.covers[1], image: imageFor(albumFade.covers[1].image) },
      ],
    } : undefined,
  })),
}));
