// Keep nearby stops near each other even when they cross the date line.
export function routeCoordinates(
  points: { lon: number; lat: number }[],
): [number, number][] {
  const coordinates: [number, number][] = [];
  for (const point of points) {
    let lon = point.lon;
    const previous = coordinates.at(-1)?.[0];
    if (previous !== undefined) {
      while (lon - previous > 180) lon -= 360;
      while (lon - previous < -180) lon += 360;
    }
    coordinates.push([lon, point.lat]);
  }
  return coordinates;
}
