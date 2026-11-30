export type HeatmapLocation = {
  latitude: number;
  longitude: number;
  recordType?: 'REVENUE' | 'EXPENSE';
};

export type HeatmapFeature = {
  name: string;
  code?: string;
  continent?: string;
  adminLevel?: string;
  geometry: Geometry;
};

export type CountedHeatmapFeature = HeatmapFeature & { count: number };
export type HeatmapCluster = HeatmapLocation & { count: number };
export type HeatmapRegionSelection = {
  continent?: string;
  country?: HeatmapFeature;
  admin1?: HeatmapFeature;
  admin2?: HeatmapFeature;
  label?: string;
};

type Position = [number, number, ...number[]];
type PolygonCoordinates = Position[][];
type Geometry = {
  type: 'Polygon' | 'MultiPolygon';
  coordinates: PolygonCoordinates | PolygonCoordinates[];
};
type GeoJsonFeature = {
  properties: Record<string, string>;
  geometry: Geometry;
};
type GeoJsonFeatureCollection = { features: GeoJsonFeature[] };
export type MapBounds = {
  minLongitude: number;
  maxLongitude: number;
  minLatitude: number;
  maxLatitude: number;
};
export type HeatmapMapData = {
  features: CountedHeatmapFeature[];
  locations: HeatmapLocation[];
  bounds: MapBounds;
};

const geometryBoundsCache = new WeakMap<Geometry, MapBounds>();

const worldData = require('../../assets/geo/worldCountries.json') as GeoJsonFeatureCollection;
const admin1Data = require('../../assets/geo/naturalEarthAdmin1.json') as GeoJsonFeatureCollection;
const countyData = require('../../assets/geo/kenyaCounties.json') as GeoJsonFeatureCollection;
const subcountyData = require('../../assets/geo/kenyaSubcounties.json') as GeoJsonFeatureCollection;

const worldFeatures: HeatmapFeature[] = worldData.features.map(feature => ({
  name: feature.properties.ADMIN,
  code: feature.properties.ADM0_A3,
  continent: feature.properties.CONTINENT,
  geometry: feature.geometry,
}));

const globalAdmin1Features: HeatmapFeature[] = admin1Data.features.map(feature => ({
  name: feature.properties.name,
  code: feature.properties.adm0_a3,
  adminLevel: feature.properties.type_en || feature.properties.type || 'Region',
  geometry: feature.geometry,
}));

const kenyaCounties: HeatmapFeature[] = countyData.features.map(feature => ({
  name: feature.properties.shapeName,
  code: 'KEN',
  adminLevel: 'County',
  geometry: feature.geometry,
}));

const kenyaSubcounties: HeatmapFeature[] = subcountyData.features.map(feature => ({
  name: feature.properties.shapeName,
  code: 'KEN',
  adminLevel: 'Sub-county',
  geometry: feature.geometry,
}));

const getPolygons = (geometry: Geometry): PolygonCoordinates[] =>
  geometry.type === 'Polygon'
    ? [geometry.coordinates as PolygonCoordinates]
    : geometry.coordinates as PolygonCoordinates[];

const pointInRing = (longitude: number, latitude: number, ring: Position[]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    const crosses = (yi > latitude) !== (yj > latitude)
      && longitude < ((xj - xi) * (latitude - yi)) / ((yj - yi) || Number.EPSILON) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
};

const getFeatureBounds = (feature: HeatmapFeature): MapBounds => {
  const cached = geometryBoundsCache.get(feature.geometry);
  if (cached) return cached;

  const bounds: MapBounds = {
    minLongitude: Infinity,
    maxLongitude: -Infinity,
    minLatitude: Infinity,
    maxLatitude: -Infinity,
  };
  for (const polygon of getPolygons(feature.geometry)) {
    for (const ring of polygon) {
      for (const [longitude, latitude] of ring) {
        bounds.minLongitude = Math.min(bounds.minLongitude, longitude);
        bounds.maxLongitude = Math.max(bounds.maxLongitude, longitude);
        bounds.minLatitude = Math.min(bounds.minLatitude, latitude);
        bounds.maxLatitude = Math.max(bounds.maxLatitude, latitude);
      }
    }
  }
  geometryBoundsCache.set(feature.geometry, bounds);
  return bounds;
};

const featureContainsPoint = (feature: HeatmapFeature, longitude: number, latitude: number) => {
  const bounds = getFeatureBounds(feature);
  if (
    longitude < bounds.minLongitude
    || longitude > bounds.maxLongitude
    || latitude < bounds.minLatitude
    || latitude > bounds.maxLatitude
  ) return false;
  return getPolygons(feature.geometry).some(polygon =>
    pointInRing(longitude, latitude, polygon[0])
    && !polygon.slice(1).some(hole => pointInRing(longitude, latitude, hole))
  );
};

const distanceToFeature = (feature: HeatmapFeature, longitude: number, latitude: number) => {
  const longitudeScale = Math.cos((latitude * Math.PI) / 180);
  const x = longitude * longitudeScale;
  let minimumDistance = Infinity;
  for (const polygon of getPolygons(feature.geometry)) {
    for (const ring of polygon) {
      for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
        const [startLongitude, startLatitude] = ring[previous];
        const [endLongitude, endLatitude] = ring[index];
        const startX = startLongitude * longitudeScale;
        const endX = endLongitude * longitudeScale;
        const deltaX = endX - startX;
        const deltaY = endLatitude - startLatitude;
        const segmentLength = deltaX * deltaX + deltaY * deltaY;
        const proportion = segmentLength
          ? Math.max(0, Math.min(1, ((x - startX) * deltaX + (latitude - startLatitude) * deltaY) / segmentLength))
          : 0;
        const offsetX = x - (startX + proportion * deltaX);
        const offsetY = latitude - (startLatitude + proportion * deltaY);
        minimumDistance = Math.min(minimumDistance, offsetX * offsetX + offsetY * offsetY);
      }
    }
  }
  return minimumDistance;
};

const assignLocationsToFeatures = (
  features: HeatmapFeature[],
  locations: HeatmapLocation[],
  assignToNearest: boolean
) => {
  const assigned = features.map((): HeatmapLocation[] => []);
  for (const location of locations) {
    let index = features.findIndex(feature =>
      featureContainsPoint(feature, location.longitude, location.latitude)
    );
    if (index < 0 && assignToNearest && features.length) {
      // Simplified coastlines can leave valid city GPS points just outside their administrative polygon.
      let minimumDistance = Infinity;
      features.forEach((feature, featureIndex) => {
        const distance = distanceToFeature(feature, location.longitude, location.latitude);
        if (distance < minimumDistance) {
          minimumDistance = distance;
          index = featureIndex;
        }
      });
    }
    if (index >= 0) assigned[index].push(location);
  }
  return assigned;
};

const getGeometryBounds = (features: HeatmapFeature[]): MapBounds | undefined => {
  const bounds: MapBounds = {
    minLongitude: Infinity,
    maxLongitude: -Infinity,
    minLatitude: Infinity,
    maxLatitude: -Infinity,
  };
  for (const feature of features) {
    const featureBounds = getFeatureBounds(feature);
    bounds.minLongitude = Math.min(bounds.minLongitude, featureBounds.minLongitude);
    bounds.maxLongitude = Math.max(bounds.maxLongitude, featureBounds.maxLongitude);
    bounds.minLatitude = Math.min(bounds.minLatitude, featureBounds.minLatitude);
    bounds.maxLatitude = Math.max(bounds.maxLatitude, featureBounds.maxLatitude);
  }
  return Number.isFinite(bounds.minLongitude) ? bounds : undefined;
};

export const getCountryFeatures = () => worldFeatures;

export const getAdmin1Features = (countryCode: string) =>
  countryCode === 'KEN'
    ? kenyaCounties
    : globalAdmin1Features.filter(feature => feature.code === countryCode);

const getRingCentroid = (ring: Position[]): [number, number] => {
  let area = 0;
  let longitude = 0;
  let latitude = 0;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    const [x1, y1] = ring[previous];
    const [x2, y2] = ring[index];
    const cross = x1 * y2 - x2 * y1;
    area += cross;
    longitude += (x1 + x2) * cross;
    latitude += (y1 + y2) * cross;
  }
  if (!area) return [ring[0][0], ring[0][1]];
  return [longitude / (3 * area), latitude / (3 * area)];
};

const getFeatureCentroid = (feature: HeatmapFeature): [number, number] => {
  const largestRing = getPolygons(feature.geometry)
    .map(polygon => polygon[0])
    .sort((a, b) => Math.abs(getRingArea(b)) - Math.abs(getRingArea(a)))[0];
  return getRingCentroid(largestRing);
};

const getRingArea = (ring: Position[]) => {
  let area = 0;
  for (let index = 0, previous = ring.length - 1; index < ring.length; previous = index, index += 1) {
    area += ring[previous][0] * ring[index][1] - ring[index][0] * ring[previous][1];
  }
  return area / 2;
};

export const getAdmin2Features = (countryCode: string, parent: HeatmapFeature) => {
  if (countryCode !== 'KEN') return [];
  return kenyaSubcounties.filter(feature => {
    const [longitude, latitude] = getFeatureCentroid(feature);
    return featureContainsPoint(parent, longitude, latitude);
  });
};

export const countLocationsByFeature = (
  features: HeatmapFeature[],
  locations: HeatmapLocation[],
  assignToNearest = false
): CountedHeatmapFeature[] => {
  const assigned = assignLocationsToFeatures(features, locations, assignToNearest);
  return features.map((feature, index) => ({ ...feature, count: assigned[index].length }));
};

export const locationsWithinFeature = (
  feature: HeatmapFeature,
  locations: HeatmapLocation[]
) => locations.filter(location =>
  featureContainsPoint(feature, location.longitude, location.latitude)
);

export const locationsAssignedToFeature = (
  features: HeatmapFeature[],
  selectedFeature: HeatmapFeature,
  locations: HeatmapLocation[]
) => {
  const selectedIndex = features.findIndex(feature => feature.geometry === selectedFeature.geometry);
  if (selectedIndex < 0) return [];
  return assignLocationsToFeatures(features, locations, true)[selectedIndex];
};

export const getHeatmapMapData = (
  locations: HeatmapLocation[],
  selection: HeatmapRegionSelection
): HeatmapMapData => {
  const validLocations = locations.filter(({ latitude, longitude }) =>
    Number.isFinite(latitude)
    && Number.isFinite(longitude)
    && latitude >= -90
    && latitude <= 90
    && longitude >= -180
    && longitude <= 180
  );
  const allCountries = getCountryFeatures();
  const countedCountries = countLocationsByFeature(allCountries, validLocations);
  const countriesInView = countedCountries.filter(feature =>
    !selection.continent || feature.continent === selection.continent
  );
  const countryLocations = selection.country
    ? locationsWithinFeature(selection.country, validLocations)
    : [];
  const countryAdmin1Features = selection.country
    ? getAdmin1Features(selection.country.code || '')
    : [];
  const countryAdmin1 = countLocationsByFeature(countryAdmin1Features, countryLocations, true);
  const admin1Locations = selection.admin1
    ? locationsAssignedToFeature(countryAdmin1Features, selection.admin1, countryLocations)
    : [];
  const admin2Features = selection.admin1 && selection.country
    ? getAdmin2Features(selection.country.code || '', selection.admin1)
    : [];
  const admin1Children = countLocationsByFeature(admin2Features, admin1Locations, true);
  const admin2Locations = selection.admin2
    ? locationsAssignedToFeature(admin2Features, selection.admin2, admin1Locations)
    : [];

  const features = selection.admin2
    ? [{ ...selection.admin2, count: admin2Locations.length }]
    : selection.admin1
      ? (admin1Children.length
        ? admin1Children
        : [{ ...selection.admin1, count: admin1Locations.length }])
      : selection.country
        ? (countryAdmin1.length
          ? countryAdmin1
          : [{ ...selection.country, count: countryLocations.length }])
        : selection.continent
          ? countriesInView
          : countedCountries;
  const visibleLocations = selection.admin2
    ? admin2Locations
    : selection.admin1
      ? admin1Locations
      : selection.country
        ? countryLocations
        : selection.continent
          ? countriesInView.flatMap(feature => locationsWithinFeature(feature, validLocations))
          : validLocations;
  const bounds = getMapBounds(
    features,
    visibleLocations,
    !selection.continent && !selection.country
  );
  return { features, locations: visibleLocations, bounds };
};

export const buildHeatmapSvg = (
  mapData: HeatmapMapData,
  width = 1000,
  height = 420
) => {
  const { bounds } = mapData;
  const project = (longitude: number, latitude: number) => ({
    x: ((longitude - bounds.minLongitude) / (bounds.maxLongitude - bounds.minLongitude)) * width,
    y: height - ((latitude - bounds.minLatitude) / (bounds.maxLatitude - bounds.minLatitude)) * height,
  });
  const continentColors: Record<string, string> = {
    Africa: '#d9a441',
    Asia: '#6f9f73',
    Europe: '#6d91bd',
    'North America': '#c77a70',
    Oceania: '#9a82b5',
    'South America': '#61a6a0',
    Antarctica: '#aab8c2',
  };
  const worldView = bounds.minLongitude === -180 && bounds.maxLongitude === 180;
  const polygons = mapData.features.flatMap(feature =>
    getGeometryPolygons(feature.geometry).map(polygon => {
      const outerRing = polygon[0];
      if (!outerRing || outerRing.length < 3) return '';
      const points = outerRing.map(([longitude, latitude]) => {
        const point = project(longitude, latitude);
        return `${point.x},${point.y}`;
      }).join(' ');
      const fill = worldView
        ? continentColors[feature.continent || ''] || '#d5dde2'
        : '#f2f5f7';
      const stroke = worldView ? '#fff' : '#a9b7c0';
      return `<polygon points="${points}" fill="${fill}" stroke="${stroke}" stroke-width="1"/>`;
    })
  ).join('');
  const dots = mapData.locations.map(location => {
    const point = project(location.longitude, location.latitude);
    const color = location.recordType === 'EXPENSE' ? '#c46919' : '#14804a';
    return `<circle cx="${point.x}" cy="${point.y}" r="4" fill="${color}"/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#fff"/>${polygons}${dots}</svg>`;
};

export const clusterLocations = (
  locations: HeatmapLocation[],
  level: 'world' | 'continent' | 'country' | 'admin1' | 'admin2'
): HeatmapCluster[] => {
  const precision = level === 'world' ? 0 : level === 'continent' ? 1 : level === 'country' ? 2 : 3;
  const clusters = new Map<string, HeatmapCluster>();
  for (const location of locations) {
    const latitude = Number(location.latitude.toFixed(precision));
    const longitude = Number(location.longitude.toFixed(precision));
    const key = `${latitude},${longitude}`;
    const cluster = clusters.get(key);
    if (cluster) cluster.count += 1;
    else clusters.set(key, { latitude, longitude, count: 1 });
  }
  return Array.from(clusters.values());
};

export const getMapBounds = (
  features: HeatmapFeature[],
  locations: HeatmapLocation[],
  worldView = false
): MapBounds => {
  if (worldView) {
    return { minLongitude: -180, maxLongitude: 180, minLatitude: -85, maxLatitude: 85 };
  }

  const bounds = getGeometryBounds(features) || {
    minLongitude: Infinity,
    maxLongitude: -Infinity,
    minLatitude: Infinity,
    maxLatitude: -Infinity,
  };
  for (const location of locations) {
    bounds.minLongitude = Math.min(bounds.minLongitude, location.longitude);
    bounds.maxLongitude = Math.max(bounds.maxLongitude, location.longitude);
    bounds.minLatitude = Math.min(bounds.minLatitude, location.latitude);
    bounds.maxLatitude = Math.max(bounds.maxLatitude, location.latitude);
  }
  if (!Number.isFinite(bounds.minLongitude)) {
    return { minLongitude: -180, maxLongitude: 180, minLatitude: -85, maxLatitude: 85 };
  }

  const longitudePadding = Math.max((bounds.maxLongitude - bounds.minLongitude) * 0.06, 0.15);
  const latitudePadding = Math.max((bounds.maxLatitude - bounds.minLatitude) * 0.06, 0.15);
  return {
    minLongitude: bounds.minLongitude - longitudePadding,
    maxLongitude: bounds.maxLongitude + longitudePadding,
    minLatitude: bounds.minLatitude - latitudePadding,
    maxLatitude: bounds.maxLatitude + latitudePadding,
  };
};

export const getGeometryPolygons = (geometry: Geometry): PolygonCoordinates[] => getPolygons(geometry);
