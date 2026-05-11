export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export type VariableId = 
  | 'landArea' 
  | 'investmentFactor' 
  | 'buildings' 
  | 'floors' 
  | 'aptsPerFloor' 
  | 'avgUnitSize' 
  | 'servicePercentage'
  | 'profitMargin'
  | 'sellingPricePerMeter';

export interface CalculatorState {
  landArea: number;
  investmentFactor: number;
  buildings: number;
  floors: number;
  aptsPerFloor: number;
  avgUnitSize: number;
  servicePercentage: number;
  costPerMeter: number;
  parkingRatio: number;
  unitMix: { m90: number; m120: number; m150: number; };
  unitMixLocks: { m90: boolean; m120: boolean; m150: boolean; };
  landPriceType: 'perM2' | 'total' | 'perMeter';
  landPriceValue: number;
  terrain: 'flat' | 'gentle' | 'critical' | 'steep';
  soilType: 'sandy' | 'clay' | 'rocky';
  logistics: 'near' | 'medium' | 'far';
  asphaltType: 'normal' | 'sustainable' | 'interlock';
  finishGrade: 'basic' | 'medium' | 'premium' | 'luxury';
  profitMargin: number;
  amenitiesRatio: number;
  inflationRate: number;
  projectYears: number;
  marketingRate: number;
  permitFeePerM2: number;
  wasteFactor: number;
  contingencyRate: number;
  delayMonths: number;
  monthlyOverhead: number;
  amenitiesLock: 'ratio' | 'area';
  // Financial detailed fields
  landPricePerMeter: number;
  constructionCostPerMeter: number;
  finishingCostPerMeter: number;
  infrastructureCostPerPlot: number;
  siteLevelingCostPerMeter: number;
  basementCostPerMeter: number;
  sellingPricePerMeter: number;
  // New Fields
  landUseMix: {
    residential: number;
    commercial: number;
    villas: number;
    mixed: number;
  };
  landUseFootprints: {
    residential: number;
    commercial: number;
    villas: number;
    mixed: number;
  };
  landUseMixLocks: {
    residential: boolean;
    commercial: boolean;
    villas: boolean;
    mixed: boolean;
  };
  minGreenAreaRatio: number;
  maxGreenAreaRatio: number;
  usageDetailedLocks: {
    [key: string]: {
      percentage: boolean;
      floors: boolean;
      footprint: boolean;
    };
  };
  globalLocks: {
    floors: boolean;
    percentages: boolean;
  };
  maxHeights: {
    residential: number;
    commercial: number;
    mixed: number;
  };
  parkingBasements: {
    commercial: number;
    mixed: number;
    residential: number;
  };
  apartmentsPerFloor: {
    residential: number;
    mixed: number;
  };
  plotAreas: {
    commercial: number;
    villas: number;
  };
  apartmentMode: 'auto' | 'manual';
  apartmentModels: Array<{
    id: string;
    name: string;
    area: number;
    ratio: number;
  }>;
}

export interface UserProject {
  id: string;
  name: string;
  userId: string;
  state: CalculatorState;
  createdAt: any;
  updatedAt: any;
}

export interface UserProfile {
  uid: string;
  email: string | null;
  fullName?: string;
  phone?: string;
  company?: string;
  role: 'admin' | 'subadmin' | 'user';
  status: 'active' | 'inactive' | 'pending';
  projectLimit: number;
  canResetPassword?: boolean;
}
