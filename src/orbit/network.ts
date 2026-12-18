export type Coord = [longitude: number, latitude: number];

export const PORTS = [
  { code: "USLAX", name: "Los Angeles", region: "North America", country: "United States", position: [-118.26, 33.74], nominal: .58, load: .49, label: [-10, -10] },
  { code: "USNYC", name: "New York", region: "North America", country: "United States", position: [-74.04, 40.65], nominal: .59, load: .58, label: [10, -9] },
  { code: "PAPTY", name: "Panama", region: "Central America", country: "Panama", position: [-79.53, 9.02], nominal: .57, load: .57, label: [-11, 1] },
  { code: "NLRTM", name: "Rotterdam", region: "Northern Europe", country: "Netherlands", position: [4.12, 51.92], nominal: .73, load: .79, label: [11, -12] },
  { code: "ESALG", name: "Algeciras", region: "Mediterranean", country: "Spain", position: [-5.44, 36.12], nominal: .53, load: .53, label: [-11, 0] },
  { code: "EGSUZ", name: "Suez", region: "Middle East", country: "Egypt", position: [32.55, 29.93], nominal: .72, load: .81, label: [10, -7] },
  { code: "INBOM", name: "Mumbai", region: "South Asia", country: "India", position: [72.85, 18.94], nominal: .64, load: .63, label: [-11, -10] },
  { code: "SGSIN", name: "Singapore", region: "Southeast Asia", country: "Singapore", position: [103.82, 1.26], nominal: .77, load: .92, label: [11, 15] },
  { code: "CNSHA", name: "Shanghai", region: "East Asia", country: "China", position: [121.59, 31.25], nominal: .70, load: .76, label: [-11, -8] },
  { code: "KRPUS", name: "Busan", region: "East Asia", country: "South Korea", position: [129.05, 35.10], nominal: .58, load: .58, label: [11, -11] },
  { code: "ZADUR", name: "Durban", region: "Southern Africa", country: "South Africa", position: [31.04, -29.87], nominal: .48, load: .40, label: [10, 1] },
  { code: "BRSSZ", name: "Santos", region: "South America", country: "Brazil", position: [-46.33, -23.96], nominal: .55, load: .53, label: [-10, 12] },
] satisfies { code: string; name: string; region: string; country: string; position: Coord; nominal: number; load: number; label: [number, number] }[];

export type Port = (typeof PORTS)[number];
export const PORT_BY_CODE = Object.fromEntries(PORTS.map(p => [p.code, p])) as Record<string, Port>;
export const portName = (code: string) => PORT_BY_CODE[code]?.name ?? code;

export function nauticalMiles(a: Coord, b: Coord) {
  const rad = Math.PI / 180;
  const d = Math.sin((b[1] - a[1]) * rad / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin((b[0] - a[0]) * rad / 2) ** 2;
  return 3440.065 * 2 * Math.asin(Math.sqrt(Math.min(1, d)));
}

function corridor(from: string, to: string, waypoints: Coord[], traffic: number) {
  const points = [PORT_BY_CODE[from].position, ...waypoints, PORT_BY_CODE[to].position].map((point, index, all) => {
    let lng = point[0];
    if (index > 0 && Math.abs(lng - all[index - 1][0]) > 180) lng += lng > all[index - 1][0] ? -360 : 360;
    return [lng, point[1]] as Coord;
  });
  const distance = Math.round(points.slice(1).reduce((sum, point, i) => sum + nauticalMiles(points[i], point), 0));
  return { id: `${from}-${to}`, from, to, points, distance, traffic, hours: distance / 17 };
}

export const CORRIDORS = [
  corridor("USLAX", "PAPTY", [[-119, 30], [-113, 21], [-103, 14], [-92, 9], [-83.7, 7.6], [-79.6, 8.2]], .72),
  corridor("PAPTY", "USNYC", [[-79.8, 10], [-82.6, 16], [-84.4, 20.6], [-85.1, 23.5], [-80, 25], [-77.7, 31], [-73.5, 37.4]], .66),
  corridor("USNYC", "NLRTM", [[-67, 40.9], [-56, 43.5], [-43, 47.3], [-28, 51.4], [-15, 51], [-7, 49.2], [-2.8, 49.65], [1.9, 51]], .93),
  corridor("USNYC", "ESALG", [[-65, 37], [-53, 35], [-39, 34], [-23, 34], [-11.6, 35.3], [-7.6, 35.8]], .45),
  corridor("NLRTM", "ESALG", [[1.9, 51], [-2.8, 49.65], [-7, 49.2], [-10.7, 43.5], [-10.2, 38], [-8.4, 35.8]], .81),
  corridor("ESALG", "EGSUZ", [[-1, 36.8], [5, 37.35], [11.5, 36.95], [15.8, 35.2], [23.9, 34.4], [31.5, 32.2], [32.4, 31.4]], .95),
  corridor("EGSUZ", "INBOM", [[33.7, 27.7], [37.2, 23.5], [41, 17], [43.5, 12.4], [50.7, 11.9], [58.5, 14.4], [66, 17.4], [71.8, 18.5]], .90),
  corridor("INBOM", "SGSIN", [[72.4, 13], [75.2, 6.4], [79.8, 4.8], [86.8, 5.1], [94.7, 6.2], [99.2, 5.55], [102.8, 1.8]], .97),
  corridor("SGSIN", "CNSHA", [[105.8, 2.8], [110.6, 7.5], [115, 13], [118, 19], [121, 22], [123.5, 26.5], [123, 30.7]], .98),
  corridor("CNSHA", "KRPUS", [[123.2, 31.1], [126, 32.5], [127.4, 33.75], [129.2, 34.6]], .53),
  corridor("INBOM", "ZADUR", [[71.3, 11], [67.3, 3], [61.4, -8.4], [55, -18.3], [49, -25.9], [41, -29], [35, -30.2]], .62),
  corridor("ZADUR", "ESALG", [[26, -34.4], [19, -35.8], [11, -30], [2.5, -20], [-8, -8], [-17, 5.5], [-20, 19], [-17, 27], [-12, 32], [-7.7, 35]], .77),
  corridor("ZADUR", "SGSIN", [[39, -32], [50.2, -31.3], [63, -25], [79, -17], [90, -8.5], [96.6, -2.3], [97.5, 4.7], [101, 3.6]], .48),
  corridor("ESALG", "BRSSZ", [[-13, 32.6], [-23, 20], [-30, 7], [-32.5, -5], [-35, -15], [-40, -22], [-45, -24.9]], .60),
  corridor("PAPTY", "BRSSZ", [[-76, 11.2], [-66.5, 13.6], [-58, 10.5], [-49, 4.4], [-40, -.8], [-33, -7.7], [-34.8, -15], [-40, -23], [-45, -24.9]], .32),
  corridor("USLAX", "KRPUS", [[-126, 34.4], [-142, 39.5], [-161, 44], [-180, 45], [-202, 44], [-223, 40], [-234, 34], [-230, 33]], .73),
  corridor("BRSSZ", "ZADUR", [[-45, -25], [-32, -28], [-16, -33], [1, -36], [17, -36.3], [25, -35]], .25),
];

export const LANES = [
  ["USLAX", "PAPTY"], ["PAPTY", "USNYC"], ["USNYC", "NLRTM"], ["NLRTM", "ESALG"], ["USNYC", "ESALG"],
  ["ESALG", "EGSUZ"], ["EGSUZ", "INBOM"], ["INBOM", "SGSIN"], ["SGSIN", "CNSHA"], ["CNSHA", "KRPUS"],
  ["INBOM", "ZADUR"], ["ZADUR", "ESALG"], ["SGSIN", "ZADUR"], ["ESALG", "BRSSZ"], ["PAPTY", "BRSSZ"],
  ["USLAX", "KRPUS"], ["INBOM", "EGSUZ", "ESALG", "NLRTM"], ["CNSHA", "SGSIN", "INBOM", "EGSUZ", "ESALG"],
];

export function lanePosition(from: string, to: string, fraction: number): Coord {
  const edge = CORRIDORS.find(e => e.from === from && e.to === to || e.to === from && e.from === to);
  if (!edge) return PORT_BY_CODE[to].position;
  const progress = (edge.from === from ? fraction : 1 - fraction) * (edge.points.length - 1);
  const segment = Math.min(edge.points.length - 2, Math.floor(progress));
  const a = edge.points[segment]; const b = edge.points[segment + 1]; const f = progress - segment;
  const lng = a[0] + (b[0] - a[0]) * f;
  return [((lng + 540) % 360) - 180, a[1] + (b[1] - a[1]) * f];
}

export function shortestPath(from: string, to: string, weight: (edge: (typeof CORRIDORS)[number], next: string) => number) {
  const remaining = new Set(PORTS.map(p => p.code));
  if (!remaining.has(from) || !remaining.has(to)) return null;
  const d = new Map<string, number>([[from, 0]]); const prev = new Map<string, string>();
  while (remaining.size) {
    const best = [...remaining].reduce((a, b) => (d.get(b) ?? Infinity) < (d.get(a) ?? Infinity) ? b : a);
    const cost = d.get(best);
    if (cost === undefined) return null;
    if (best === to) {
      const path = [to];
      while (path[0] !== from) path.unshift(prev.get(path[0])!);
      return { hours: cost, path };
    }
    remaining.delete(best);
    CORRIDORS.forEach(e => {
      const next = e.from === best ? e.to : e.to === best ? e.from : "";
      if (!remaining.has(next)) return;
      const candidate = cost + weight(e, next);
      if (candidate < (d.get(next) ?? Infinity)) { d.set(next, candidate); prev.set(next, best); }
    });
  }
  return null;
}

export function graphRanks() {
  return PORTS.map(port => {
    const direct = CORRIDORS.filter(e => e.from === port.code || e.to === port.code);
    let traversals = 0;
    PORTS.forEach((a, i) => PORTS.slice(i + 1).forEach(b => {
      if (shortestPath(a.code, b.code, e => e.hours)?.path.slice(1, -1).includes(port.code)) traversals++;
    }));
    return { code: port.code, degree: direct.length, traversals, traffic: direct.reduce((s, e) => s + e.traffic, 0) };
  }).sort((a, b) => b.traversals - a.traversals);
}
