// The roof and four three-storey sections from Equilibrium's building_visual.
// Render the callouts last so the next façade never covers an exposed floor.
const levels = [
  { label: "R", name: "Existing rooftop plant", detail: "retained", x: 450, points: [450] },
  { label: "11–09", name: "Room modules", detail: "conditions in context", x: 550, points: [350, 450, 550] },
  { label: "08–06", name: "Equilibrium optimiser", detail: "predicts locally", x: 447, points: [340, 550] },
  { label: "05–03", name: "Existing HVAC panel", detail: "supported connection", x: 550, points: [550] },
  { label: "02–G", name: "Operating response", detail: "comfort · air quality · runtime", x: 550, points: [320, 370, 550] },
];

const shell = (
  <>
    <path className="storey-side" d="M280 86 330 111v90l-50-25Z" />
    <path className="storey-front" d="M330 111h260v90H330Z" />
    <path className="window-side" d="M288 99 322 116v78l-34-17Z" />
    <path className="window-front" d="M338 117h244v78H338Z" />
    <path className="window-grid" d="M305 107.5v78M399 117v78M460 117v78M521 117v78M288 123l34 17m-34 13 34 17m16-29h244m-244 30h244" />
    <path className="storey-edge" d="M280 86 330 111h260M280 116l50 25h260M280 146l50 25h260M280 176l50 25h260" />
  </>
);

const plan = (
  <>
    <path className="floor-plane" d="M280 176h260l50 25H330Z" />
    <path className="room-lines" d="m330 176 50 25m40-25 50 25m40-25 50 25M305 188h260" />
  </>
);

const entrance = (
  <>
    <path className="entrance-threshold" d="M395 201h120l12 6H407Z" />
    <path className="entrance-surround" d="M400 165h110v36H400Z" />
    <path className="entrance-door" d="M412 171h86v30h-86Z" />
    <path className="entrance-frame" d="M412 171h86v30h-86Zm43 0v30" />
    <path className="entrance-handles" d="M447 185h5m7 0h5" />
  </>
);

export function EquilibriumBuilding({ active, portrait }: { active: number; portrait: boolean }) {
  const base = (i: number) => `translate(0 ${Math.max(0, i - 1) * 90})`;
  const state = (i: number) => i === active ? "is-active" : i < active ? "is-passed" : "is-below";
  return (
    <svg className="equilibrium-building" viewBox={portrait ? "170 0 600 520" : "120 0 720 540"}>
      <path className="building-site" d="M180 446h460l120 60H300Z" />
      <path className="building-shadow" d="M287 447h305l91 46H378Z" />
      <path className="building-approach" d="M407 471h120l83 42H490Z" />

      {levels.map(({ label }, i) => (
        <g key={label} transform={base(i)}>
          <g className={`building-level ${state(i)}`} data-floor-index={i}>
            {i === 0 ? (
              <>
                <path className="roof-top" d="M280 86h260l50 25H330Z" />
                <path className="roof-side" d="m280 86 50 25v10l-50-25Z" />
                <path className="roof-front" d="M330 111h260v10H330Z" />
                <g className="roof-unit">
                  <path d="M390 66h64l28 14h-64Z" />
                  <path d="M418 80h64v20h-64Z" />
                  <path d="m390 66 28 14v20l-28-14Z" />
                  <path d="M428 87h44m-32 6h32" />
                </g>
              </>
            ) : shell}
            {i === 4 && entrance}
            <text className="floor-index" x={i === 0 ? 248 : 244} y={i === 0 ? 96 : 136}>{label}</text>
          </g>
        </g>
      ))}

      {levels.map(({ name, detail, points, x }, i) => {
        const y = i === 0 ? 82 : 188;
        return (
          <g key={name} transform={base(i)}>
            <g className={`building-overlay ${state(i)}`} data-floor-index={i}>
              {i !== 0 && plan}
              {i === 2 && (
                <g className="level-signal">
                  <path d="M340 188h100m14 0h96" />
                  <rect x="440" y="181" width="14" height="14" rx="2" />
                </g>
              )}
              {i === 3 && (
                <g className="level-control">
                  <rect x="410" y="177" width="64" height="22" rx="2" />
                  <path d="M420 184h44m-44 6h32m22-2h76" />
                  <circle cx="550" cy="188" r="4" />
                </g>
              )}
              {i === 4 && (
                <>
                  {entrance}
                  <path className="level-response" d="M320 188h70m130 0h30" />
                </>
              )}
              <g className="level-points">
                {points.map(cx => <circle key={cx} cx={cx} cy={y} r={i === 2 ? 4 : 5} />)}
              </g>
              <g className="level-callout">
                <circle cx={x} cy={y} r="5" />
                <path d={`M${x + (i === 2 ? 7 : 5)} ${y}H662`} />
                <text x="680" y={y - 4}><tspan>{name}</tspan><tspan x="680" dy="18">{detail}</tspan></text>
              </g>
            </g>
          </g>
        );
      })}
    </svg>
  );
}
