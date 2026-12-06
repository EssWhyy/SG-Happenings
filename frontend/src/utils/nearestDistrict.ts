// nearestDistrict.ts
// Resolves the nearest district name for a lat/lng using the Point features in district.geojson.

const DISTRICT_GEOJSON_URL = '/data/district.geojson';

interface DistrictPoint {
  lat: number;
  lng: number;
  name: string;
}

// "(upper thomson)" -> "Upper Thomson"
const normaliseName = (raw: string) =>
  raw
    .replace(/[()]/g, '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

// Module-level cache: the ~1.5 MB file is fetched and parsed at most once per page load,
// and only the compact Point list (~166 entries) is kept in memory.
let pointsPromise: Promise<DistrictPoint[]> | null = null;

export const loadDistrictPoints = (): Promise<DistrictPoint[]> => {
  if (!pointsPromise) {
    pointsPromise = fetch(DISTRICT_GEOJSON_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`Failed to load ${DISTRICT_GEOJSON_URL}: ${res.status}`);
        return res.json();
      })
      .then((geojson) => {
        const points: DistrictPoint[] = [];
        for (const f of geojson.features ?? []) {
          if (f?.geometry?.type !== 'Point') continue; // skip LineStrings etc.
          const [lng, lat] = f.geometry.coordinates; // GeoJSON order is [lng, lat, alt]
          const name = f.properties?.name;
          if (typeof lat !== 'number' || typeof lng !== 'number' || !name) continue;
          points.push({ lat, lng, name: normaliseName(name) });
        }
        return points;
      })
      .catch((err) => {
        pointsPromise = null; // allow a retry on the next call
        throw err;
      });
  }
  return pointsPromise;
};

// Linear scan using squared Euclidean distance in degrees (no sqrt needed for comparison).
export const findNearestDistrict = (lat: number, lng: number, points: DistrictPoint[]): string => {
  let bestName = '';
  let bestDist = Infinity;
  for (const p of points) {
    const dLat = p.lat - lat;
    const dLng = p.lng - lng;
    const d = dLat * dLat + dLng * dLng;
    if (d < bestDist) {
      bestDist = d;
      bestName = p.name;
    }
  }
  return bestName;
};

export const getNearestDistrict = async (lat: number, lng: number): Promise<string> =>
  findNearestDistrict(lat, lng, await loadDistrictPoints());
