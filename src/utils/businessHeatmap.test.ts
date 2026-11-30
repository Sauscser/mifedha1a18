import {
  buildHeatmapSvg,
  getCountryFeatures,
  getAdmin1Features,
  getAdmin2Features,
  getHeatmapMapData,
  locationsAssignedToFeature,
} from './businessHeatmap';

const locations = [
  { latitude: -1.286389, longitude: 36.817223, recordType: 'REVENUE' },
  { latitude: 51.5072, longitude: -0.1276, recordType: 'EXPENSE' },
];

describe('getHeatmapMapData', () => {
  it('keeps all valid locations in the world view', () => {
    const mapData = getHeatmapMapData(locations, {});

    expect(mapData.locations).toHaveLength(2);
    expect(mapData.bounds).toEqual({
      minLongitude: -180,
      maxLongitude: 180,
      minLatitude: -85,
      maxLatitude: 85,
    });
  });

  it('limits continent and country views to locations in the selected region', () => {
    const kenya = getCountryFeatures().find(feature => feature.code === 'KEN');
    expect(kenya).toBeDefined();

    const continentMap = getHeatmapMapData(locations, { continent: 'Africa' });
    expect(continentMap.locations).toHaveLength(1);
    expect(continentMap.locations[0].recordType).toBe('REVENUE');

    const countryMap = getHeatmapMapData(locations, { continent: 'Africa', country: kenya });
    expect(countryMap.locations).toHaveLength(1);
    expect(countryMap.locations[0].recordType).toBe('REVENUE');
  });

  it('keeps the active administrative area selected in deeper map views', () => {
    const nairobi = locations[0];
    const nairobiCounty = getAdmin1Features('KEN').find(feature =>
      feature.name.toLowerCase().includes('nairobi')
    );
    expect(nairobiCounty).toBeDefined();
    const subcounties = getAdmin2Features('KEN', nairobiCounty!);
    const nairobiSubcounty = subcounties.find(feature =>
      locationsAssignedToFeature(subcounties, feature, [nairobi]).length > 0
    );
    expect(nairobiSubcounty).toBeDefined();

    const countyMap = getHeatmapMapData(locations, {
      continent: 'Africa',
      country: getCountryFeatures().find(feature => feature.code === 'KEN'),
      admin1: nairobiCounty,
    });
    const subcountyMap = getHeatmapMapData(locations, {
      continent: 'Africa',
      country: getCountryFeatures().find(feature => feature.code === 'KEN'),
      admin1: nairobiCounty,
      admin2: nairobiSubcounty,
    });
    expect(countyMap.locations).toHaveLength(1);
    expect(subcountyMap.locations).toHaveLength(1);
  });

  it('renders the selected-region dots with revenue and expense colors', () => {
    const svg = buildHeatmapSvg(getHeatmapMapData(locations, {}));

    expect(svg.match(/<circle /g)).toHaveLength(2);
    expect(svg).toContain('fill="#14804a"');
    expect(svg).toContain('fill="#c46919"');
  });
});
