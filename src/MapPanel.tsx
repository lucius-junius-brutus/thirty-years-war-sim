import { ChevronDown, ChevronUp, Map as MapIcon } from "lucide-react";
import { useId, useMemo, useState } from "react";
import { gameDatabase } from "./data/gameDatabase";
import type { GameState } from "./game/engine";
import {
  computeMapState,
  historicalShadowState,
  mapData,
  mapGeometry,
  type MapMarker,
  type MapState,
} from "./game/map";

// The campaign view: the core of the Empire, with a margin onto its neighbours.
const VIEW = { x: -15, y: 165, w: 815, h: 720 };

type Mode = "yours" | "history";

function storedOpen(fallback: boolean) {
  try {
    const value = window.localStorage?.getItem("empire-in-ashes-map-open");
    return value === null || value === undefined ? fallback : value === "1";
  } catch {
    return fallback;
  }
}

function storeOpen(open: boolean) {
  try {
    window.localStorage?.setItem("empire-in-ashes-map-open", open ? "1" : "0");
  } catch {
    // Storage is a convenience only.
  }
}

function regionName(id: string) {
  return mapGeometry.regions.find((r) => r.id === id)?.name ?? id;
}

function factionName(id: string) {
  return mapData.factions[id]?.name ?? id;
}

const ASH_LABEL = ["", "Plundered", "Ravaged", "Laid waste"];

// How many territories the player's map holds differently from history's.
function divergence(a: MapState, b: MapState) {
  return mapGeometry.regions.filter((r) => a.control[r.id] !== b.control[r.id]).map((r) => r.id);
}

export function MapPanel({
  state,
  focus = [],
  heading,
  narrow,
  emphasizeChanges = false,
}: {
  state: GameState;
  focus?: string[];
  heading: string;
  narrow: boolean;
  emphasizeChanges?: boolean;
}) {
  const [mode, setMode] = useState<Mode>("yours");
  const [selected, setSelected] = useState<string | null>(null);
  const [open, setOpen] = useState(() => storedOpen(!narrow));

  const yours = useMemo(() => computeMapState(state), [state]);
  const history = useMemo(
    () => computeMapState(historicalShadowState(gameDatabase, state)),
    [state],
  );
  const shown = mode === "yours" ? yours : history;
  const differing = useMemo(() => new Set(divergence(yours, history)), [yours, history]);
  const fresh = yours.changes.filter((c) => c.step === state.log.length && c.step > 0);
  const visible = open || (emphasizeChanges && fresh.length > 0 && !narrow);

  function toggle() {
    setOpen((current) => {
      storeOpen(!current);
      return !current;
    });
  }

  const summary =
    fresh.length > 0 && emphasizeChanges
      ? `The map has changed: ${fresh.map((c) => c.note).join(" ")}`
      : focus.length
        ? `In question: ${focus.map(regionName).join(", ")}`
        : `${differing.size === 0 ? "Following history's map" : `${differing.size} ${differing.size === 1 ? "territory differs" : "territories differ"} from history`}`;

  return (
    <section className={`map-panel${visible ? "" : " map-panel--closed"}`} aria-label="Map of the Empire">
      <header className="map-head">
        <div className="panel-title">
          <MapIcon size={16} />
          {heading}
        </div>
        {visible ? (
          <div className="map-mode" role="tablist" aria-label="Whose map">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "yours"}
              className={mode === "yours" ? "map-mode__btn is-on" : "map-mode__btn"}
              onClick={() => setMode("yours")}
            >
              Your war
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "history"}
              className={mode === "history" ? "map-mode__btn is-on" : "map-mode__btn"}
              onClick={() => setMode("history")}
            >
              History's
            </button>
          </div>
        ) : null}
        <button className="map-toggle" type="button" onClick={toggle} aria-expanded={visible}>
          {visible ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          {visible ? "Hide" : "Map"}
        </button>
      </header>

      {!visible ? (
        <button type="button" className="map-summary" onClick={toggle}>
          {summary}
        </button>
      ) : (
        <div className="map-layout">
          <MapSvg
            map={shown}
            focus={focus}
            selected={selected}
            onSelect={(id) => setSelected((current) => (current === id ? null : id))}
            showFresh={mode === "yours"}
            differing={mode === "history" ? differing : new Set()}
            denseLabels={!narrow}
          />
          <aside className="map-aside">
            <p className={differing.size ? "map-divergence is-diverged" : "map-divergence"}>
              {mode === "history"
                ? `History's Empire after the same ${state.log.length} decisions. Outlined: the ${differing.size} ${differing.size === 1 ? "territory" : "territories"} your war holds differently.`
                : differing.size === 0
                  ? "Your war still follows history's map."
                  : `Your war has redrawn ${differing.size} ${differing.size === 1 ? "territory" : "territories"} from history's map.`}
            </p>

            {selected ? (
              <RegionInfo id={selected} map={shown} />
            ) : focus.length ? (
              <div className="map-focus">
                <strong>In question</strong>
                {focus.map((id) => (
                  <button type="button" key={id} onClick={() => setSelected(id)}>
                    {regionName(id)} — {factionName(shown.control[id])}
                  </button>
                ))}
              </div>
            ) : null}

            {mode === "yours" && fresh.length > 0 ? (
              <div className="map-fresh">
                <strong>{emphasizeChanges ? "This turn" : "Your last decision"}</strong>
                {fresh.map((change) => (
                  <p key={change.rule_id}>{change.note}</p>
                ))}
              </div>
            ) : null}

            <Legend map={shown} />

            {shown.changes.length > 0 ? (
              <details className="map-chronicle">
                <summary>Chronicle of the war ({shown.changes.length})</summary>
                <ol reversed>
                  {[...shown.changes].reverse().map((change) => (
                    <li key={change.rule_id}>
                      <span>{change.date_label}</span>
                      {change.note}
                    </li>
                  ))}
                </ol>
              </details>
            ) : null}
          </aside>
        </div>
      )}
    </section>
  );
}

function RegionInfo({ id, map }: { id: string; map: MapState }) {
  const faction = map.control[id];
  const ash = map.devastation[id] ?? 0;
  return (
    <div className="map-focus">
      <strong>{regionName(id)}</strong>
      <span className="map-region-line">
        <i className="swatch" style={{ background: mapData.factions[faction]?.color }} />
        {factionName(faction)}
        {map.contested.has(id) ? " · contested" : ""}
        {ash ? ` · ${ASH_LABEL[ash]}` : ""}
      </span>
    </div>
  );
}

function Legend({ map }: { map: MapState }) {
  const inEmpire = new Set(
    mapGeometry.regions.filter((r) => r.hre).map((r) => map.control[r.id]),
  );
  const order = Object.keys(mapData.factions).filter((id) => inEmpire.has(id));
  const anyContested = map.contested.size > 0;
  const anyAsh = Object.values(map.devastation).some((v) => v > 0);
  return (
    <ul className="map-legend" aria-label="Legend">
      {order.map((id) => (
        <li key={id}>
          <i className="swatch" style={{ background: mapData.factions[id].color }} />
          {mapData.factions[id].name}
        </li>
      ))}
      {anyContested ? (
        <li>
          <i className="swatch swatch--contested" />
          Contested
        </li>
      ) : null}
      {anyAsh ? (
        <li>
          <i className="swatch swatch--ash" />
          Devastated
        </li>
      ) : null}
    </ul>
  );
}

function MapSvg({
  map,
  focus,
  selected,
  onSelect,
  showFresh,
  differing,
  denseLabels,
}: {
  map: MapState;
  focus: string[];
  selected: string | null;
  onSelect: (id: string) => void;
  showFresh: boolean;
  differing: Set<string>;
  denseLabels: boolean;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const focusSet = new Set(focus);
  const labelled = (id: string, hre: boolean) =>
    focusSet.has(id) ||
    id === selected ||
    (showFresh && map.freshRegions.has(id)) ||
    (denseLabels && hre);

  return (
    <svg
      className="map-svg"
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.w} ${VIEW.h}`}
      role="img"
      aria-label="The Holy Roman Empire and its neighbours"
    >
      <defs>
        <pattern id={`contested-${uid}`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="3.2" height="9" fill="rgba(120, 22, 26, 0.55)" />
        </pattern>
        <pattern id={`ash-${uid}`} width="8" height="8" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1.7" fill="#1c120b" />
          <circle cx="6" cy="6" r="1.7" fill="#1c120b" />
        </pattern>
        <filter id={`rough-${uid}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" />
        </filter>
      </defs>

      <rect x={VIEW.x} y={VIEW.y} width={VIEW.w} height={VIEW.h} className="map-sea" />
      <path d={mapGeometry.land} className="map-land" />

      <g filter={`url(#rough-${uid})`}>
        {mapGeometry.regions.map((region) => {
          const faction = map.control[region.id];
          const color = mapData.factions[faction]?.color ?? "#b9ad92";
          return (
            <path
              key={region.id}
              d={region.d}
              fill={color}
              className={region.hre ? "map-region" : "map-region map-region--abroad"}
              onClick={() => onSelect(region.id)}
            >
              <title>
                {region.name} — {factionName(faction)}
              </title>
            </path>
          );
        })}
      </g>

      {[...map.contested].map((id) => {
        const region = mapGeometry.regions.find((r) => r.id === id);
        return region ? (
          <path key={`c-${id}`} d={region.d} fill={`url(#contested-${uid})`} className="map-overlay" />
        ) : null;
      })}
      {Object.entries(map.devastation).map(([id, level]) => {
        const region = mapGeometry.regions.find((r) => r.id === id);
        return region && level > 0 ? (
          <path
            key={`a-${id}`}
            d={region.d}
            fill={`url(#ash-${uid})`}
            className="map-overlay"
            style={{ opacity: [0, 0.32, 0.5, 0.72][level] }}
          />
        ) : null;
      })}

      <path d={mapGeometry.lakes} className="map-lake" />
      {mapGeometry.rivers.map((river, index) => (
        <path key={`${river.name}-${index}`} d={river.d} className="map-river" />
      ))}
      <path d={mapGeometry.hre_outline} className="map-hre" />

      {mapGeometry.regions
        .filter((r) => differing.has(r.id))
        .map((r) => (
          <path key={`d-${r.id}`} d={r.d} className="map-differs" />
        ))}
      {mapGeometry.regions
        .filter((r) => showFresh && map.freshRegions.has(r.id))
        .map((r) => (
          <path key={`f-${r.id}`} d={r.d} className="map-fresh-outline" />
        ))}
      {mapGeometry.regions
        .filter((r) => focusSet.has(r.id) || r.id === selected)
        .map((r) => (
          <path key={`s-${r.id}`} d={r.d} className="map-focus-outline" />
        ))}

      {mapGeometry.regions
        .filter((r) => labelled(r.id, r.hre))
        .map((r) => (
          <text
            key={`l-${r.id}`}
            x={r.label[0]}
            y={r.label[1]}
            className={focusSet.has(r.id) || r.id === selected ? "map-label is-focus" : "map-label"}
          >
            {r.name}
          </text>
        ))}

      {map.markers.map((marker) => (
        <MarkerGlyph key={`${marker.at}-${marker.label}`} marker={marker} showLabel={showFresh && marker.fresh} />
      ))}
    </svg>
  );
}

function MarkerGlyph({ marker, showLabel }: { marker: MapMarker; showLabel: boolean }) {
  const { x, y, kind } = marker;
  return (
    <g className={`map-marker map-marker--${kind}${showLabel ? " is-fresh" : ""}`} transform={`translate(${x} ${y})`}>
      <title>{marker.label}</title>
      <circle r="10.5" className="map-marker__disc" />
      {kind === "battle" ? (
        <path d="M-5.5 -5.5 L5.5 5.5 M5.5 -5.5 L-5.5 5.5 M-6 -2.5 L-2.5 -6 M6 -2.5 L2.5 -6" className="map-marker__ink" />
      ) : kind === "siege" ? (
        <path d="M-6 5 V-2 H-3.5 V-5 H-1 V-2 H1 V-5 H3.5 V-2 H6 V5 Z" className="map-marker__fill" />
      ) : kind === "sack" ? (
        <path d="M0 -7 C4 -2 6 1 4 5 C2.5 7 -2.5 7 -4 5 C-6 1 -2 -1 -1 -4 C0 -1 1 0 2 1 C2 -2 1 -4 0 -7 Z" className="map-marker__fill" />
      ) : kind === "treaty" ? (
        <g>
          <circle r="5.6" className="map-marker__fill" />
          <path d="M-3 7.5 L-1.5 3.5 M3 7.5 L1.5 3.5" className="map-marker__ink" />
        </g>
      ) : kind === "army" ? (
        <path d="M-4 7 V-7 M-4 -7 L6 -4 L-4 -1" className="map-marker__ink" />
      ) : (
        <path d="M0 -7 L2 -2 L7 -2 L3 1.5 L4.5 7 L0 3.5 L-4.5 7 L-3 1.5 L-7 -2 L-2 -2 Z" className="map-marker__fill" />
      )}
      {showLabel ? (
        <text x="14" y="5" className="map-marker__label">
          {marker.label}
        </text>
      ) : null}
    </g>
  );
}
