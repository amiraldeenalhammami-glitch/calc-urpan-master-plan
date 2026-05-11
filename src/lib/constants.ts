import { CalculatorState, VariableId } from './types';

export const INITIAL_STATE: CalculatorState = {
  landArea: 5000,
  investmentFactor: 2.2,
  buildings: 4,
  floors: 5,
  aptsPerFloor: 4,
  avgUnitSize: 120,
  servicePercentage: 15,
  costPerMeter: 450,
  parkingRatio: 1.2,
  unitMix: { m90: 30, m120: 40, m150: 30 },
  unitMixLocks: { m90: false, m120: false, m150: false },
  landPriceType: 'perM2',
  landPriceValue: 200,
  terrain: 'flat',
  soilType: 'clay',
  logistics: 'near',
  asphaltType: 'normal',
  finishGrade: 'medium',
  profitMargin: 25,
  amenitiesRatio: 10,
  inflationRate: 8,
  projectYears: 3,
  marketingRate: 5,
  permitFeePerM2: 15,
  wasteFactor: 5,
  contingencyRate: 7,
  delayMonths: 6,
  monthlyOverhead: 2500,
  amenitiesLock: 'area',
  landPricePerMeter: 0,
  constructionCostPerMeter: 300,
  finishingCostPerMeter: 200,
  infrastructureCostPerPlot: 150,
  siteLevelingCostPerMeter: 50,
  basementCostPerMeter: 400,
  sellingPricePerMeter: 1200,
  landUseMix: {
    residential: 100,
    commercial: 0,
    villas: 0,
    mixed: 0
  },
  landUseFootprints: {
    residential: 0,
    commercial: 0,
    villas: 0,
    mixed: 0
  },
  landUseMixLocks: {
    residential: false,
    commercial: false,
    villas: false,
    mixed: false
  },
  minGreenAreaRatio: 15,
  maxGreenAreaRatio: 40,
  usageDetailedLocks: {
    residential: { percentage: true, floors: true, footprint: false },
    commercial: { percentage: true, floors: true, footprint: false },
    villas: { percentage: true, floors: true, footprint: false },
    mixed: { percentage: true, floors: true, footprint: false },
  },
  globalLocks: {
    floors: false,
    percentages: false,
  },
  maxHeights: {
    residential: 15,
    commercial: 18,
    mixed: 20
  },
  parkingBasements: {
    commercial: 0,
    mixed: 0,
    residential: 0,
  },
  apartmentsPerFloor: {
    residential: 4,
    mixed: 6,
  },
  plotAreas: {
    commercial: 500,
    villas: 250,
  },
  apartmentMode: 'auto',
  apartmentModels: []
};

export const BALANCING_PRIORITY: VariableId[] = [
  'floors', 'aptsPerFloor', 'avgUnitSize', 'investmentFactor', 'servicePercentage', 'landArea'
];

export function getArName(id: string) {
  const map: any = {
    landArea: 'مساحة الأرض',
    investmentFactor: 'عامل الاستثمار',
    buildings: 'عدد الأبنية',
    floors: 'عدد الطوابق',
    aptsPerFloor: 'شقق/طابق',
    avgUnitSize: 'مساحة الوحدة',
    servicePercentage: 'نسبة الخدمات'
  };
  return map[id] || id;
}
