import { site } from "@/content/site";

// The two parts of the name travel independently during the pan.
export function Signature() {
  const [first, ...last] = site.name.split(" ");
  return (
    <>
      <span>{first}</span>{" "}<em>{last.join(" ")}</em>
    </>
  );
}
