import type { CSSProperties } from "react";
import { Kanit, Lexend_Giga } from "next/font/google";
import { centres } from "@/lib/equilibrium";
import { EquilibriumBuilding } from "./EquilibriumBuilding";

const kanit = Kanit({ weight: ["400", "500", "600"], subsets: ["latin"], preload: false });
const wordmark = Lexend_Giga({ weight: "400", subsets: ["latin"], preload: false });

// Keep the copy and the live readout paired as in Equilibrium's site_text.toml.
const scenes = [
  {
    title: <>Keep the<br />system<br /><span>Change the<br />control.</span></>,
    body: "Our 'Blu Tack on the wall' approach uses wireless room sensors and a local optimiser to understand how each space is being used. It fits around the controls already in place, adding better information and predictive decisions without replacing working HVAC equipment.",
    label: "Existing system",
    primary: "Remains",
    secondary: "Smarter control is added around the equipment",
  },
  {
    title: "See what is happening in every room.",
    body: "Wireless sensors observe temperature, humidity, CO₂ and occupancy where the building is actually used. Together with schedules, weather and past behaviour, those readings show where conditions are heading instead of only reporting what has already happened.",
    label: "Room conditions",
    primary: "Monitored",
    secondary: "Temperature · CO₂ · Humidity · Occupancy",
  },
  {
    title: "Think ahead instead of catching up.",
    body: "Equilibrium tests possible actions against a digital model before choosing a bounded instruction. The aim is to balance comfort, air quality and energy efficiency without taking authority away from equipment protections.",
    label: "Equilibrium",
    primary: "Predicts",
    secondary: "A digital model tests bounded actions on site",
  },
  {
    title: "Equilibrium works with pre-existing systems",
    body: "The chosen instruction passes through the supported connection to the existing HVAC panel. The equipment carries it out while its protections, manual overrides and final control path remain authoritative.",
    label: "Existing HVAC panel",
    primary: "Carries out",
    secondary: "OEM protections stay authoritative",
  },
  {
    title: "Change the controls, not the equipment.",
    body: "The intended result is less avoidable runtime, steadier occupied spaces and clearer room-level visibility. Core decisions remain local, with the existing equipment and its protections still in control of the final response.",
    label: "Operating state",
    primary: "Stable",
    secondary: "Local control · less avoidable runtime",
  },
];

export function EquilibriumJourney({ active, portrait }: { active: number; portrait: boolean }) {
  const reading = scenes[active];
  return (
    <span className={`equilibrium-animation ${kanit.className}`} aria-hidden="true">
      <span className="equilibrium-header">
        {!portrait && <><span>Product</span><span>How it works</span><span>Where it fits</span><span>Contact</span></>}
      </span>
      <span className="equilibrium-intro">
        <span className="equilibrium-plan" />
        <span className={`equilibrium-wordmark ${wordmark.className}`}>
          Equilibrium
          <span>Keep it cool.</span>
        </span>
        <span className="equilibrium-cue">Scroll</span>
      </span>
      <span className="equilibrium-journey">
        {scenes.map(({ title, body, primary }, i) => (
          <span className="equilibrium-copy" key={primary} data-active={active === i || undefined}
            style={{ "--centre": centres[i] } as CSSProperties}>
            {i === 0 && <span className="equilibrium-label">Predictive HVAC control for buildings without an effective BMS</span>}
            <strong>{title}</strong>
            <span>{body}</span>
            {i === 0 && <span className="equilibrium-action">Get real control of your building today</span>}
          </span>
        ))}
        <span className="equilibrium-stage">
          <EquilibriumBuilding active={active} portrait={portrait} />
          <span className="equilibrium-readout">
            {reading.label}
            <span key={reading.primary}><strong>{reading.primary}</strong>{reading.secondary}</span>
          </span>
        </span>
      </span>
    </span>
  );
}
