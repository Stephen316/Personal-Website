// Everything a visitor reads lives here. Edit this file, not the components.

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
  name: "Stephen Harcourt",
  intro: "I build apps and tools that people don’t need yet. I’m a visionary.",
  github: "https://github.com/Stephen316",
};

// Projects, most recently worked on first.
export const projects: Project[] = [
  {
    slug: "unicad",
    name: "UniCAD Kit",
    summary:
      "A Python toolkit for reading and converting CAD files. The goal is to keep features editable when a design moves between CAD systems.",
    stack: ["Python 3", "FreeCAD", "Fusion", "SOLIDWORKS", "CATIA"],
    links: [{ label: "Source", href: "https://github.com/TryUniCAD/Kit" }],
    screenshots: [{
      image: kit,
      alt: "A Python example listing Kit’s CAD formats and opening a FreeCAD extrusion as a CadDocument.",
    }],
    about: {
      what: "Kit lets you inspect a native CAD file or convert a supported model without installing the original CAD software. Which features carry across depends on the source and destination formats.",
      built: "Each reader translates a file into a shared Python document. A writer builds the output file and reports how it handled each feature, including anything it had to leave out.",
    },
  },
  {
    slug: "dcu-timetables",
    name: "DCU Live",
    summary:
      "Your DCU timetable, lab rotations and deadlines in one place. Classmates can share assignments and flag moved or cancelled classes.",
    stack: ["TypeScript", "React Native", "Expo", "SwiftUI widgets"],
    links: [
      { label: "Get the app", href: "https://dculive.ie" },
      { label: "Source", href: "https://github.com/Stephen316/DCU-Live" },
    ],
    screenshots: [
      { image: day, alt: "DCU Live’s day view with lectures, a programming lab and free time between classes." },
      { image: week, alt: "A week of DCU classes arranged in a colour-coded timetable." },
      { image: deadlines, alt: "Pending assignments grouped by deadline in DCU Live." },
    ],
    about: {
      what: "Shows your DCU timetable, groups, labs and deadlines on your phone and your Mac, straight from DCU's live public timetable API. Free for anyone with a DCU email.",
      built: "A React Native app in TypeScript with Expo, plus SwiftUI widgets for the home screen.",
    },
  },
  {
    slug: "t3-code",
    name: "T3 Code",
    summary:
      "My unofficial fork of T3 Code. I added a way to wake a sleeping PC from the chat and a Spotify background that fades between album covers.",
    stack: ["TypeScript", "React", "Electron"],
    links: [{ label: "My fork", href: "https://github.com/Stephen316/t3code" }],
    screenshots: [{
      image: t3,
      albumFade: {
        nextImage: t3Next,
        covers: [
          { image: darkSide, title: "The Dark Side of the Moon" },
          { image: slowRush, title: "The Slow Rush" },
        ],
      },
      alt: "The T3 Code chat with album artwork behind the message box.",
    }],
    about: {
      what: "I can pick a saved PC while it’s offline and queue a message for when it wakes up. On my Mac, the cover of the song playing in Spotify becomes the backdrop to the conversation.",
      built: "The desktop app reads the artwork locally. It loads the next cover before fading out the previous one over 800 milliseconds. Pausing Spotify brings back the usual chat theme.",
    },
  },
  {
    slug: "equilibrium",
    name: "Equilibrium",
    summary:
      "Wireless room sensors and a local controller that help commercial buildings plan heating and cooling around the people using each space.",
    stack: ["Django", "TypeScript", "React Native", "Thread sensors"],
    links: [{ label: "Website", href: "https://equilibrium.ie" }],
    screenshots: [{
      image: equilibrium,
      alt: "Equilibrium’s website illustrating how a local optimiser predicts demand across floors of a building.",
    }],
    about: {
      what: "Wireless sensors track temperature, humidity and CO₂ in every room, and a local optimiser plans heating and cooling ahead of demand, working alongside the controls a building already has.",
      built:
        "A Django-backed dashboard with web and native mobile apps, battery sensors on a Thread wireless network, and integrations with existing HVAC equipment.",
    },
  },
  {
    slug: "repoworld",
    name: "RepoWorld",
    summary:
      "A feed for discovering GitHub projects. Browse trending repositories, filter by language or licence, and save interesting finds for later.",
    stack: ["TypeScript", "React", "Node.js", "GitHub API"],
    links: [
      { label: "Website", href: "https://repo-hub.whop.site" },
      { label: "Source", href: "https://github.com/Stephen316/RepoWorld" },
    ],
    screenshots: [{
      image: repoworld,
      alt: "RepoWorld’s repository feed with search filters, saved projects and recommendations.",
    }],
    about: {
      what: "Each post shows what a project does, the language it uses and when someone last pushed code. The For You feed picks up on topics and languages you explore during a visit.",
      built: "A Node.js API fetches ten repositories at a time from GitHub. The browser keeps up to forty posts on the page and stores the current filters in the URL so you can share a search.",
    },
  },
  {
    slug: "superfit",
    name: "SuperFit",
    summary:
      "An iOS fitness, macro and health tracker for body recomposition. It learns your real energy expenditure from what you eat against your bodyweight trend, instead of adding exercise calories back.",
    stack: ["Swift", "SwiftUI", "SwiftData", "HealthKit"],
    links: [{ label: "Source", href: "https://github.com/Stephen316/SuperFit" }],
    about: {
      what: "Learns your real energy expenditure by comparing what you eat with your bodyweight trend, and sets targets from that instead of adding exercise calories back.",
      built: "A native iOS app in Swift and SwiftUI, storing data with SwiftData and reading health data through HealthKit.",
    },
  },
];
