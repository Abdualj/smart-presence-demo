import type {
  AnonymousPresence,
  BackendMap,
  CurrentUser,
  Person,
} from "../backend-contracts";

type MapVisualizationProps = {
  map: BackendMap;
  users: CurrentUser[];
  presences?: AnonymousPresence[];
  people?: Person[];
  // Demo: the check-in spot and the door are drawn so the visitor knows where to go
  checkinSpot?: [number, number][];
  door?: { x: number; y: number };
};

const ANONYMOUS_COLOR = "#1f2937";

type Marker = {
  key: string;
  x: number;
  y: number;
  label: string;
  color: string;
};

function getZoneCenter(polygon: [number, number][]) {
  const total = polygon.reduce(
    (center, [x, y]) => ({ x: center.x + x, y: center.y + y }),
    { x: 0, y: 0 },
  );

  return {
    x: total.x / polygon.length,
    y: total.y / polygon.length,
  };
}

export default function MapVisualization({
  map,
  users,
  presences = [],
  people = [],
  checkinSpot,
  door,
}: MapVisualizationProps) {
  // Camera people: checked-in people by name, everyone else as "Anonymous".
  // When people are available they replace the per-zone detections below,
  // so the same person is not drawn twice.
  const personMarkers: Marker[] = people.map((person) => ({
    key: `person-${person.person_id}`,
    x: person.x,
    y: person.y,
    label: person.user?.username ?? "Anonymous",
    color: person.user?.avatarColor ?? ANONYMOUS_COLOR,
  }));

  // Sensor detections are anonymous, so they are drawn without names
  const detections = people.length
    ? []
    : presences.flatMap((presence) =>
        presence.movement_events.map((event, index) => ({
          key: `${presence.zone_id}-${index}`,
          ...event,
        })),
      );

  // Users bound to a person are already drawn as that person
  const userMarkers: Marker[] = users
    .filter((user) => user.personId == null)
    .map((user) => ({
      key: `user-${user.username}`,
      x: user.location.x,
      y: user.location.y,
      label: user.username,
      color: user.avatarColor,
    }));

  return (
    <div
      className="relative w-full overflow-hidden rounded border border-gray-300 bg-[#f4f7f5]"
      style={{ aspectRatio: `${map.width} / ${map.height}` }}
      role="group"
      aria-label={`${map.name} floor plan`}
    >
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox={`0 0 ${map.width} ${map.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <pattern
            id="map-grid"
            width="50"
            height="50"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 50 0 L 0 0 0 50"
              fill="none"
              stroke="#dce5e1"
              strokeWidth="1"
            />
          </pattern>
        </defs>
        <rect width={map.width} height={map.height} fill="url(#map-grid)" />
        {map.zones.map((zone, index) => {
          const hue = Math.round((index * 360) / map.zones.length);

          return (
            <polygon
              key={zone.id}
              points={zone.polygon.map(([x, y]) => `${x},${y}`).join(" ")}
              fill={`hsl(${hue} 62% 64%)`}
              fillOpacity="0.42"
              stroke="#465b56"
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
        {checkinSpot ? (
          <polygon
            points={checkinSpot.map(([x, y]) => `${x},${y}`).join(" ")}
            fill="#2563eb"
            fillOpacity="0.15"
            stroke="#2563eb"
            strokeWidth="2"
            strokeDasharray="6 4"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
        {door ? (
          <rect x={door.x - 30} y={door.y - 6} width="60" height="12" fill="#92400e" />
        ) : null}
      </svg>

      {checkinSpot ? (
        <span
          className="absolute -translate-x-1/2 rounded-sm bg-blue-600 px-1.5 py-0.5 text-[10px] font-semibold text-white"
          style={{
            left: `${(checkinSpot.reduce((s, [x]) => s + x, 0) / checkinSpot.length / map.width) * 100}%`,
            top: `${(Math.min(...checkinSpot.map(([, y]) => y)) / map.height) * 100 - 5}%`,
          }}
        >
          Check-in spot
        </span>
      ) : null}
      {door ? (
        <span
          className="absolute -translate-x-1/2 rounded-sm bg-amber-800 px-1.5 py-0.5 text-[10px] font-semibold text-white"
          style={{
            left: `${(door.x / map.width) * 100}%`,
            top: `${(door.y / map.height) * 100 - 7}%`,
          }}
        >
          Door
        </span>
      ) : null}

      {map.zones.map((zone) => {
        const center = getZoneCenter(zone.polygon);

        return (
          <span
            key={zone.id}
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-sm border border-white/80 bg-white/85 px-2 py-1 text-xs font-semibold text-gray-800 shadow-sm"
            style={{
              left: `${(center.x / map.width) * 100}%`,
              top: `${(center.y / map.height) * 100}%`,
            }}
          >
            {zone.label}
          </span>
        );
      })}

      {detections.map((detection) => (
        <span
          key={detection.key}
          className="absolute block size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-gray-800 shadow-md ring-1 ring-black/20 transition-[left,top] duration-300 ease-out motion-reduce:transition-none"
          style={{
            left: `${(detection.x / map.width) * 100}%`,
            top: `${(detection.y / map.height) * 100}%`,
          }}
          role="img"
          aria-label={`Detected person at ${detection.x}, ${detection.y}`}
        />
      ))}

      {[...personMarkers, ...userMarkers].map((marker) => {
        const xPosition = (marker.x / map.width) * 100;
        const yPosition = (marker.y / map.height) * 100;
        const labelHorizontalPosition = xPosition > 82 ? "right-4" : "left-4";
        const labelVerticalPosition =
          yPosition < 12
            ? "top-4"
            : yPosition > 88
              ? "bottom-4"
              : "top-1/2 -translate-y-1/2";

        return (
          <span
            key={marker.key}
            className="absolute -translate-x-1/2 -translate-y-1/2 transition-[left,top] duration-300 ease-out motion-reduce:transition-none"
            style={{ left: `${xPosition}%`, top: `${yPosition}%` }}
            role="img"
            aria-label={`${marker.label} at ${marker.x}, ${marker.y}`}
          >
            <span
              className="block size-4 rounded-full border-2 border-white shadow-md ring-1 ring-black/20"
              style={{ backgroundColor: marker.color }}
            />
            <span
              className={`absolute ${labelHorizontalPosition} ${labelVerticalPosition} whitespace-nowrap rounded-sm border border-gray-200 bg-white/95 px-2 py-1 text-xs font-medium text-gray-900 shadow-sm`}
            >
              {marker.label}
            </span>
          </span>
        );
      })}
    </div>
  );
}
