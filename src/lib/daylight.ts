import { getTimes } from "suncalc";
// Representative locations from https://data.iana.org/time-zones/tzdb/zone.tab
// (public domain), in decimal degrees, including browser time zone aliases.
import coordinates from "./zone-coordinates.json";

export function lightingAt(now: Date, zone: string) {
  const point = coordinates[zone as keyof typeof coordinates];
  if (!point) {
    const hour = now.getHours();
    const until = new Date(now);
    until.setHours(hour < 6 ? 6 : hour < 18 ? 18 : 30, 0, 0, 0);
    return { night: hour < 6 || hour >= 18, until: until.getTime() };
  }

  // Use solar days so a sunset after local midnight still pairs with its sunrise.
  const [lat, lon] = point;
  const { sunrise, sunset, alwaysDown } = getTimes(now, lat, lon);
  if (sunrise && now < sunrise) return { night: true, until: sunrise.getTime() };
  if (sunset && now < sunset) return { night: false, until: sunset.getTime() };

  const tomorrow = new Date(now.getTime() + 86_400_000);
  const next = getTimes(tomorrow, lat, lon);
  return {
    night: Boolean(sunset || alwaysDown),
    // During polar day or night, check again tomorrow.
    until: (next.sunrise ?? next.sunset ?? next.solarNoon).getTime(),
  };
}
