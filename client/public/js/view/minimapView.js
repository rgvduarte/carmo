import { soloRiders, vehicleMarkers } from "../ride/vehicle.js";
import { prepareCanvas, riderColor } from "./canvas.js";

/** Top-down map of the route with all riders. */

export function minimapTransform(bounds, width, height, padding = 12) {
  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanY = Math.max(1, bounds.maxY - bounds.minY);
  const scale = Math.min((width - 2 * padding) / spanX, (height - 2 * padding) / spanY);
  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanY * scale) / 2;
  return ({ x, y }) => ({
    x: offsetX + (x - bounds.minX) * scale,
    // Screen y grows downwards; map north up.
    y: height - (offsetY + (y - bounds.minY) * scale),
  });
}

/**
 * Dots for the minimap, mine last: each solo rider, and one larger dot per
 * vehicle at its captain with the vehicle's label.
 * @returns {{rider: object, radius: number, label: string|null, mine: boolean}[]}
 */
export function minimapDots(riders, myId) {
  const solo = soloRiders(riders).map((rider) => ({ rider, radius: rider.id === myId ? 6 : 3.5, label: null, mine: rider.id === myId }));
  const vehicles = vehicleMarkers(riders, myId).map((m) => ({ rider: m.rider, radius: m.mine ? 8 : 6, label: m.label, mine: m.mine }));
  return [...solo, ...vehicles].sort((a, b) => a.mine - b.mine);
}

export function drawMinimap(canvas, { route, riders, myId, colors }) {
  const { ctx, width, height } = prepareCanvas(canvas);
  const project = minimapTransform(route.bounds, width, height);

  ctx.beginPath();
  route.nodes.forEach((node, index) => {
    const p = project(node);
    if (index === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.strokeStyle = colors.road;
  ctx.lineWidth = 6;
  ctx.lineJoin = "round";
  ctx.stroke();

  const start = project(route.positionAt(0));
  ctx.fillStyle = colors.text;
  ctx.fillRect(start.x - 1, start.y - 6, 2, 12);

  for (const { rider, radius, label, mine } of minimapDots(riders, myId)) {
    const p = project(route.positionAt(rider.distance));
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fillStyle = riderColor(rider, myId, colors);
    ctx.fill();
    if (mine) {
      ctx.strokeStyle = colors.text;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (label) {
      ctx.font = "10px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = colors.text;
      ctx.fillText(label, p.x, p.y - radius - 3);
    }
  }
}

/**
 * GOCARMO Ride: the route map on the ride screen (cockpit layout). The whole
 * lap, north up as on the start screen's map, my rider in gold and everyone
 * else on the route as small dots. Drawn a few times a second, not every
 * frame: a dot moves less than a pixel in a frame.
 */

/** At most this many points of the lap are drawn; a 20 km lap has thousands. */
export const ROUTE_MAP_POINTS = 400;
/** Redraws per second. */
export const ROUTE_MAP_HZ = 8;

/** Every n-th node so that at most `max` remain, the last one always kept. */
export function thinnedNodes(nodes, max = ROUTE_MAP_POINTS) {
  if (nodes.length <= max) return nodes;
  const step = Math.ceil(nodes.length / max);
  const kept = nodes.filter((_, index) => index % step === 0);
  if (kept.at(-1) !== nodes.at(-1)) kept.push(nodes.at(-1));
  return kept;
}

/** Whether the route map is drawn at `nowS`, given when it was last drawn. */
export function routeMapDue(lastS, nowS, hz = ROUTE_MAP_HZ) {
  return lastS === null || nowS - lastS >= 1 / hz || nowS < lastS;
}

const outlines = new WeakMap();

function outline(route, width, height, padding) {
  const cached = outlines.get(route);
  if (cached && cached.width === width && cached.height === height) return cached;
  const project = minimapTransform(route.bounds, width, height, padding);
  const points = thinnedNodes(route.nodes).map(project);
  const entry = { width, height, project, points };
  outlines.set(route, entry);
  return entry;
}

export function drawRouteMap(canvas, { route, riders, myId, colors, credit = null }) {
  const { ctx, width, height } = prepareCanvas(canvas);
  const { project, points } = outline(route, width, height, 10);

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  points.forEach((p, index) => (index === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = colors.text;
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.globalAlpha = 1;

  const start = project(route.positionAt(0));
  ctx.fillStyle = colors.text;
  ctx.fillRect(start.x - 1, start.y - 5, 2, 10);

  for (const { rider, mine, label } of minimapDots(riders, myId)) {
    const p = project(route.positionAt(rider.distance));
    ctx.beginPath();
    ctx.arc(p.x, p.y, mine ? 5 : label ? 3.5 : 2.5, 0, Math.PI * 2);
    ctx.fillStyle = riderColor(rider, myId, colors);
    ctx.fill();
    if (mine) {
      ctx.strokeStyle = "#0b0b0c";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  // GOCARMO Ride: a route drawn from others' map data carries their notice next to the map (ODbL 4.3).
  if (credit) {
    ctx.font = "8px Inter, sans-serif";
    ctx.textBaseline = "bottom";
    ctx.fillStyle = colors.text;
    ctx.globalAlpha = 0.75;
    ctx.fillText(credit, 6, height - 4);
    ctx.globalAlpha = 1;
  }
}
