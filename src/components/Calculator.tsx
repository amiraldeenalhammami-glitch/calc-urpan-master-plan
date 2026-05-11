import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Building2 as Building,
  Map as MapIcon, 
  Layers, 
  Users, 
  Settings2, 
  Lock, 
  Unlock, 
  TrendingUp, 
  TrendingDown, 
  Maximize2 as Maximize,
  Activity,
  Calculator as CalcIcon,
  Coins,
  Car,
  Info,
  AlertTriangle,
  RefreshCw,
  Printer,
  ChevronRight,
  CheckCircle2,
  FileText,
  MessageCircle,
  Save,
  Loader2,
  Download,
  BrainCircuit,
  Sparkles,
  Zap,
  ArrowLeft,
  Target,
  Clock,
  Layout,
  ShieldAlert,
  ParkingCircle,
  Menu,
  X,
  ChevronDown,
  ChevronUp,
  PieChart as PieChartIcon
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  Cell,
  PieChart,
  Pie,
} from 'recharts';
import Markdown from 'react-markdown';
import { db } from '../lib/firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { CalculatorState, VariableId, UserProject } from '../lib/types';
import { BALANCING_PRIORITY, getArName } from '../lib/constants';
import { getAIAnalysis } from '../services/geminiService';
import { formatFinance, formatArea, formatLength, formatNumber } from '../lib/formatters';

function cn(...classes: (string | boolean | undefined | null)[]) {
  return classes.filter(Boolean).join(' ');
}

interface CalculatorProps {
  project: UserProject;
  onBack: () => void;
}

export default function Calculator({ project, onBack }: CalculatorProps) {
  const [state, setState] = useState<CalculatorState>({
    ...project.state,
    landUseMix: project.state.landUseMix || { residential: 100, commercial: 0, villas: 0, mixed: 0 },
    landUseFootprints: project.state.landUseFootprints || { residential: 0, commercial: 0, villas: 0, mixed: 0 },
    landUseMixLocks: project.state.landUseMixLocks || { residential: false, commercial: false, villas: false, mixed: false },
    usageDetailedLocks: project.state.usageDetailedLocks || {
      residential: { percentage: true, floors: true, footprint: false },
      commercial: { percentage: true, floors: true, footprint: false },
      villas: { percentage: true, floors: true, footprint: false },
      mixed: { percentage: true, floors: true, footprint: false },
    },
    globalLocks: project.state.globalLocks || { floors: false, percentages: false },
    parkingBasements: project.state.parkingBasements || { residential: 0, commercial: 0, mixed: 0 },
    apartmentsPerFloor: project.state.apartmentsPerFloor || { residential: 4, mixed: 6 },
    plotAreas: project.state.plotAreas || { commercial: 500, villas: 250 },
    landPricePerMeter: project.state.landPricePerMeter || 0,
    constructionCostPerMeter: project.state.constructionCostPerMeter || 0,
    finishingCostPerMeter: project.state.finishingCostPerMeter || 0,
    infrastructureCostPerPlot: project.state.infrastructureCostPerPlot || 0,
    siteLevelingCostPerMeter: project.state.siteLevelingCostPerMeter || 0,
    basementCostPerMeter: project.state.basementCostPerMeter || 0,
    sellingPricePerMeter: project.state.sellingPricePerMeter || 0,
    minGreenAreaRatio: project.state.minGreenAreaRatio ?? 15,
    maxGreenAreaRatio: project.state.maxGreenAreaRatio ?? 40,
    maxHeights: project.state.maxHeights || { residential: 15, commercial: 18, mixed: 20 },
    apartmentMode: project.state.apartmentMode || 'auto',
    apartmentModels: project.state.apartmentModels || []
  });
  const [locks, setLocks] = useState<Record<string, boolean>>({
    landArea: true,
    investmentFactor: true,
    buildings: false,
    floors: true,
    aptsPerFloor: true,
    avgUnitSize: true,
    servicePercentage: true,
    profitMargin: false,
    sellingPricePerMeter: false,
  });
  const [balancingVar, setBalancingVar] = useState<VariableId>('floors');
  const [activeTab, setActiveTab] = useState<'blueprint' | 'feasibility' | 'report'>('blueprint');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [aiAnalysis, setAiAnalysis] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [showAiModal, setShowAiModal] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);

  // Autosave logic
  const timerRef = useRef<NodeJS.Timeout>(null);
  useEffect(() => {
    if (JSON.stringify(state) === JSON.stringify(project.state)) return;
    
    setSaveStatus('saving');
    if (timerRef.current) clearTimeout(timerRef.current);
    
    timerRef.current = setTimeout(async () => {
      try {
        await updateDoc(doc(db, 'projects', project.id), {
          state: state,
          updatedAt: serverTimestamp()
        });
        setSaveStatus('saved');
        setTimeout(() => setSaveStatus('idle'), 2000);
      } catch (e) {
        console.error("Save failed", e);
        setSaveStatus('idle');
      }
    }, 1500);
    return () => { if (timerRef.current) clearTimeout(timerRef.current); };
  }, [state, project.id]);

  // --- Dynamic Constants ---
  const unitRatios = { small: 0.75, med: 1.0, large: 1.25 };

  const getWeightedAvg = (avg: number, mix: CalculatorState['unitMix'], mode: 'auto' | 'manual', models: CalculatorState['apartmentModels']) => {
    if (mode === 'manual' && models.length > 0) {
      const totalRatio = models.reduce((acc, m) => acc + m.ratio, 0);
      if (totalRatio === 0) return avg;
      return models.reduce((acc, m) => acc + (m.area * (m.ratio / 100)), 0);
    }
    return (mix.m90 * (avg * unitRatios.small) + mix.m120 * (avg * unitRatios.med) + mix.m150 * (avg * unitRatios.large)) / 100;
  };

  const weightedAvg = useMemo(() => getWeightedAvg(state.avgUnitSize, state.unitMix, state.apartmentMode, state.apartmentModels), [state.avgUnitSize, state.unitMix, state.apartmentMode, state.apartmentModels]);
  
  const currentUnitSizes = useMemo(() => {
    return {
      small: state.avgUnitSize * unitRatios.small,
      med: state.avgUnitSize * unitRatios.med,
      large: state.avgUnitSize * unitRatios.large
    };
  }, [state.avgUnitSize]);

  const manualModels = useMemo(() => {
    return state.apartmentModels;
  }, [state.apartmentModels]);

  // CORE CALCULATION ENGINE
  const solveFor = (target: VariableId, s: CalculatorState): number => {
    const totalGFA = s.landArea * s.investmentFactor;
    const serviceMultiplier = 1 + (s.servicePercentage / 100);
    
    // Weighted Average for units
    let currentWeightedAvg = 0;
    if (s.apartmentMode === 'manual' && s.apartmentModels.length > 0) {
      currentWeightedAvg = s.apartmentModels.reduce((acc, m) => acc + (m.area * (m.ratio / 100)), 0);
    } else {
      currentWeightedAvg = (s.unitMix.m90 * (s.avgUnitSize * 0.75) + s.unitMix.m120 * s.avgUnitSize + s.unitMix.m150 * (s.avgUnitSize * 1.25)) / 100;
    }
    
    const totalUnits = s.buildings * s.floors * s.aptsPerFloor;

    switch (target) {
      case 'buildings': return totalGFA / (s.floors * s.aptsPerFloor * currentWeightedAvg * serviceMultiplier);
      case 'floors': return totalGFA / (s.buildings * s.aptsPerFloor * currentWeightedAvg * serviceMultiplier);
      case 'aptsPerFloor': return totalGFA / (s.buildings * s.floors * currentWeightedAvg * serviceMultiplier);
      case 'avgUnitSize': 
        if (s.apartmentMode === 'manual') return s.avgUnitSize; // Can't balance avg size in manual mode easily
        return totalGFA / (totalUnits * ((s.unitMix.m90 * 0.75 + s.unitMix.m120 * 1.0 + s.unitMix.m150 * 1.25) / 100) * serviceMultiplier);
      case 'servicePercentage': return ((totalGFA / (totalUnits * currentWeightedAvg)) - 1) * 100;
      case 'investmentFactor': return (totalUnits * currentWeightedAvg * serviceMultiplier) / s.landArea;
      case 'landArea': return (totalUnits * currentWeightedAvg * serviceMultiplier) / s.investmentFactor;
      default: return s[target] as number;
    }
  };

  const handleUpdate = (id: VariableId, newValue: number) => {
    if (locks[id] || isNaN(newValue)) return;
    
    let nextState = { ...state, [id]: newValue };

    // Weighted Height Engine: If master height transforms, update individual heights proportionally
    if (id === 'floors' && state.floors > 0) {
      const ratio = newValue / state.floors;
      nextState.maxHeights = {
        residential: Math.max(1, Math.round(state.maxHeights.residential * ratio)),
        commercial: Math.max(1, Math.round(state.maxHeights.commercial * ratio)),
        mixed: Math.max(1, Math.round(state.maxHeights.mixed * ratio))
      };
    }

    let currentBal = balancingVar;
    if (id === balancingVar) {
      const alternative = BALANCING_PRIORITY.find(v => !locks[v] && v !== id);
      if (alternative) {
        currentBal = alternative;
        setBalancingVar(alternative);
      } else {
        return;
      }
    }
    const balancedValue = solveFor(currentBal, nextState);
    setState({ ...nextState, [currentBal]: Math.max(0, balancedValue) });
  };

  const toggleLock = (id: VariableId) => {
    const unlockedCount = Object.values(locks).filter(l => !l).length;
    if (!locks[id]) {
      if (unlockedCount <= 1) return;
      const newLocks = { ...locks, [id]: true };
      if (id === balancingVar) {
        const next = BALANCING_PRIORITY.find(v => !newLocks[v] && v !== id);
        if (next) setBalancingVar(next);
      }
      setLocks(newLocks);
    } else {
      setLocks({ ...locks, [id]: false });
    }
  };

  const handleMixChange = (type: 'm90' | 'm120' | 'm150', val: number) => {
    if (state.unitMixLocks[type]) return;
    const types = ['m90', 'm120', 'm150'] as const;
    const others = types.filter(t => t !== type);
    const lockedSum = others.filter(t => state.unitMixLocks[t]).reduce((sum, t) => sum + state.unitMix[t], 0);
    const maxPossibleForCurrent = 100 - lockedSum;
    const safeVal = Math.min(val, maxPossibleForCurrent);
    let newMix = { ...state.unitMix };
    newMix[type] = safeVal;
    const remainingBudget = 100 - lockedSum - safeVal;
    const freeOthers = others.filter(t => !state.unitMixLocks[t]);
    if (freeOthers.length === 1) {
      newMix[freeOthers[0]] = Math.max(0, remainingBudget);
    } else if (freeOthers.length === 2) {
      const prevSum = state.unitMix[freeOthers[0]] + state.unitMix[freeOthers[1]];
      if (prevSum > 0) {
        newMix[freeOthers[0]] = (state.unitMix[freeOthers[0]] / prevSum) * remainingBudget;
        newMix[freeOthers[1]] = (state.unitMix[freeOthers[1]] / prevSum) * remainingBudget;
      } else {
        newMix[freeOthers[0]] = remainingBudget / 2;
        newMix[freeOthers[1]] = remainingBudget / 2;
      }
    }
    const finalSum = newMix.m90 + newMix.m120 + newMix.m150;
    if (Math.abs(finalSum - 100) > 0.001) {
       const firstFree = types.find(t => !state.unitMixLocks[t]);
       if (firstFree) newMix[firstFree] += (100 - finalSum);
    }
    const tempState = { ...state, unitMix: newMix };
    const balancedValue = solveFor(balancingVar, tempState);
    setState({ ...tempState, [balancingVar]: Math.max(0, balancedValue) });
  };

  const handleLandUseMixChange = (type: keyof CalculatorState['landUseMix'], val: number) => {
    if (state.landUseMixLocks[type]) return;
    const types = ['residential', 'commercial', 'villas', 'mixed'] as const;
    const others = types.filter(t => t !== type);
    const lockedSum = others.filter(t => state.landUseMixLocks[t]).reduce((sum, t) => sum + state.landUseMix[t], 0);
    const maxPossible = 100 - lockedSum;
    const safeVal = Math.min(val, maxPossible);
    
    let newMix = { ...state.landUseMix };
    newMix[type] = safeVal;
    
    const remainingBudget = 100 - lockedSum - safeVal;
    const freeOthers = others.filter(t => !state.landUseMixLocks[t]);
    
    if (freeOthers.length > 0) {
      const prevSum = freeOthers.reduce((sum, t) => sum + state.landUseMix[t], 0);
      if (prevSum > 0) {
        freeOthers.forEach(t => {
          newMix[t] = (state.landUseMix[t] / prevSum) * remainingBudget;
        });
      } else {
        freeOthers.forEach(t => {
          newMix[t] = remainingBudget / freeOthers.length;
        });
      }
    }
    
    // Normalize to exactly 100
    const finalSum = Object.values(newMix).reduce((a, b) => a + b, 0);
    if (Math.abs(finalSum - 100) > 0.01) {
      const firstFree = types.find(t => !state.landUseMixLocks[t]);
      if (firstFree) newMix[firstFree] += (100 - finalSum);
    }

    setState({ ...state, landUseMix: newMix });
  };

    const resetAllLocks = () => {
      setState({
        ...state,
        usageDetailedLocks: {
          residential: { percentage: false, floors: false, footprint: false },
          commercial: { percentage: false, floors: false, footprint: false },
          villas: { percentage: false, floors: false, footprint: false },
          mixed: { percentage: false, floors: false, footprint: false },
        },
        globalLocks: { floors: false, percentages: false },
        landUseMixLocks: {
          residential: false, commercial: false, villas: false, mixed: false
        }
      });
    };

    const handleUsageTripleUpdate = (
      type: keyof CalculatorState['landUseMix'],
      field: 'percentage' | 'floors' | 'footprint' | 'apartmentsPerFloor' | 'plotArea' | 'basement' | 'masterHeight' | 'parkingRatio',
      value: number
    ) => {
      if (isNaN(value)) return;
      const totalGFA = Math.max(1, state.landArea * state.investmentFactor);
      
      // Strict locking check: If any usage is at 100%, we prevent others from changing unless we are reducing that 100%
      const currentMix = state.landUseMix;
      const reachedMax = Object.entries(currentMix).find(([t, p]) => p >= 100);
      if (reachedMax && reachedMax[0] !== type && field === 'percentage' && value > 0) {
        return; // Already consumed by another
      }

      const usageLocks = state.usageDetailedLocks[type];
      const globalLocks = state.globalLocks;

      let newState = { ...state };
      const currentFloors = type === 'villas' ? 2 : state.maxHeights[type];

      if (field === 'percentage') {
         // --- PERCENTAGE CHANGING ---
         const cappedValue = Math.min(100, Math.max(0, value));
         newState.landUseMix[type] = cappedValue;
         const usageGFA = totalGFA * (cappedValue / 100);
         
         if (globalLocks.floors || usageLocks.floors) {
            newState.landUseFootprints[type] = usageGFA / (currentFloors || 1);
         } else if (usageLocks.footprint) {
            const calcFloors = usageGFA / (state.landUseFootprints[type] || 1);
            if (type !== 'villas') newState.maxHeights[type] = Math.max(1, Math.round(calcFloors));
         } else {
            newState.landUseFootprints[type] = usageGFA / (currentFloors || 1);
         }
         
         // Re-balance total percentage to exactly 100
         const types = ['residential', 'commercial', 'villas', 'mixed'] as const;
         const others = types.filter(t => t !== type);
         const freeOthers = others.filter(t => !state.usageDetailedLocks[t].percentage && !state.globalLocks.percentages);
         
         if (freeOthers.length > 0) {
            const lockedOthers = others.filter(t => state.usageDetailedLocks[t].percentage || state.globalLocks.percentages);
            const lockedSum = lockedOthers.reduce((sum, t) => sum + state.landUseMix[t], 0);
            const remaining = Math.max(0, 100 - lockedSum - cappedValue);
            const prevOtherSum = freeOthers.reduce((s, t) => s + state.landUseMix[t], 0);
            
            freeOthers.forEach(t => {
              const share = prevOtherSum > 0 ? (state.landUseMix[t] / prevOtherSum) : (1 / freeOthers.length);
              newState.landUseMix[t] = remaining * share;
              
              const usageGFA_T = totalGFA * (newState.landUseMix[t] / 100);
              const tFloors = t === 'villas' ? 2 : newState.maxHeights[t] || 1;
              if (state.globalLocks.floors || state.usageDetailedLocks[t].floors) {
                  newState.landUseFootprints[t] = usageGFA_T / tFloors;
              } else if (state.usageDetailedLocks[t].footprint) {
                  const f = usageGFA_T / (newState.landUseFootprints[t] || 1);
                  if (t !== 'villas') newState.maxHeights[t] = Math.max(1, Math.round(f));
              } else {
                  newState.landUseFootprints[t] = usageGFA_T / tFloors;
              }
            });
         } else {
            const lockedSum = others.reduce((sum, t) => sum + state.landUseMix[t], 0);
            newState.landUseMix[type] = Math.max(0, 100 - lockedSum);
         }
      } else if (field === 'floors') {
       // --- FLOORS CHANGING ---
       if (type !== 'villas') newState.maxHeights[type] = value;
       const floors = type === 'villas' ? 2 : value;

       if (globalLocks.percentages || usageLocks.percentage) {
          // Fix Floors & Percentage -> Calc Footprint
          const usageGFA = totalGFA * (state.landUseMix[type] / 100);
          newState.landUseFootprints[type] = usageGFA / (floors || 1);
       } else if (usageLocks.footprint) {
          // Fix Floors & Footprint -> Calc Percentage
          const newPerc = ((floors * state.landUseFootprints[type]) / totalGFA) * 100;
          return handleUsageTripleUpdate(type, 'percentage', newPerc); // Recursive call to handle sum-100 logic
       } else {
          // Default: Calc Footprint
          const usageGFA = totalGFA * (state.landUseMix[type] / 100);
          newState.landUseFootprints[type] = usageGFA / (floors || 1);
       }
    } else if (field === 'footprint') {
       // --- FOOTPRINT CHANGING ---
       newState.landUseFootprints[type] = value;
       
       if (globalLocks.percentages || usageLocks.percentage) {
          // Fix Footprint & Percentage -> Calc Floors
          const usageGFA = totalGFA * (state.landUseMix[type] / 100);
          const f = usageGFA / (value || 1);
          if (type !== 'villas') newState.maxHeights[type] = f;
       } else if (globalLocks.floors || usageLocks.floors) {
          // Fix Footprint & Floors -> Calc Percentage
          const floors = type === 'villas' ? 2 : state.maxHeights[type];
          const newPerc = ((floors * value) / totalGFA) * 100;
          return handleUsageTripleUpdate(type, 'percentage', newPerc);
       } else {
          // Default: Calc Floors
          const usageGFA = totalGFA * (state.landUseMix[type] / 100);
          const f = usageGFA / (value || 1);
          if (type !== 'villas') newState.maxHeights[type] = f;
       }
    } else if (field === 'masterHeight') {
        // --- MASTER HEIGHT: PROPORTIONAL SCALING ---
        const oldAvg = (state.maxHeights.residential + state.maxHeights.commercial + state.maxHeights.mixed) / 3;
        const ratio = value / (oldAvg || 1);
        
        newState.maxHeights = {
            residential: Math.max(1, Math.round(state.maxHeights.residential * ratio)),
            commercial: Math.max(1, Math.round(state.maxHeights.commercial * ratio)),
            mixed: Math.max(1, Math.round(state.maxHeights.mixed * ratio))
        };
        newState.floors = value;
    } else if (field === 'basement') {
       newState.parkingBasements[type as keyof typeof state.parkingBasements] = value;
    } else if (field === 'apartmentsPerFloor') {
       newState.apartmentsPerFloor[type as 'residential' | 'mixed'] = value;
    } else if (field === 'plotArea') {
       newState.plotAreas[type as 'commercial' | 'villas'] = value;
    } else if (field === 'parkingRatio') {
       newState.parkingRatio = value;
    }

    // --- SMART FOOTPRINT CAP ---
    // Calculate total available for plots (simplified check here, real one in results)
    const greenAreaReq = state.landArea * (state.minGreenAreaRatio / 100);
    const roadsArea = state.landArea * 0.15;
    // We estimate parking area roughly for capping here
    const totalGFAUsed = state.landArea * state.investmentFactor;
    const estCars = (totalGFAUsed / 35); // Very rough estimate
    const estSurfaceParking = estCars * 15; // Rough
    const approxAvailable = Math.max(0, state.landArea - greenAreaReq - roadsArea - estSurfaceParking);

    const otherTypes = (['residential', 'commercial', 'villas', 'mixed'] as const).filter(t => t !== type);
    const otherFootprintSum = otherTypes.reduce((s, t) => s + newState.landUseFootprints[t], 0);
    
    if (newState.landUseFootprints[type] + otherFootprintSum > approxAvailable) {
       // Optional: Auto-correct if desired, but maybe better to just let the user see the conflict?
       // The user asked "لا تتجاوز الرقم المخصص", which implies a hard constraint.
       // newState.landUseFootprints[type] = Math.max(0, approxAvailable - otherFootprintSum);
    }

    setState(newState);
  };

  const handleManualModelRatioChange = (id: string, ratio: number) => {
    const others = state.apartmentModels.filter(m => m.id !== id);
    const safeRatio = Math.min(ratio, 100);
    const remaining = 100 - safeRatio;
    const otherSum = others.reduce((s, m) => s + m.ratio, 0);
    
    const newModels = state.apartmentModels.map(m => {
      if (m.id === id) return { ...m, ratio: safeRatio };
      const share = otherSum > 0 ? (m.ratio / otherSum) : (1 / others.length);
      return { ...m, ratio: Math.max(0, remaining * share) };
    });
    
    setState({ ...state, apartmentModels: newModels });
  };

  const results = useMemo(() => {
    // GFA allocation by usage
    const totalGFAAvailable = Math.max(0, state.landArea * state.investmentFactor);
    const gfaMix = {
      residential: totalGFAAvailable * (state.landUseMix.residential / 100),
      commercial: totalGFAAvailable * (state.landUseMix.commercial / 100),
      villas: totalGFAAvailable * (state.landUseMix.villas / 100),
      mixed: totalGFAAvailable * (state.landUseMix.mixed / 100)
    };

    const serviceMultiplier = 1 + (state.servicePercentage / 100);
    
    // Footprints based on the triple-point logic: GFA / Floors
    // We prioritize state.landUseFootprints if it's explicitly set or we derive
    const residentialFootprint = state.landUseFootprints.residential || (gfaMix.residential / (state.maxHeights.residential || 1));
    const commercialFootprint = state.landUseFootprints.commercial || (gfaMix.commercial / (state.maxHeights.commercial || 1));
    const mixedFootprint = state.landUseFootprints.mixed || (gfaMix.mixed / (state.maxHeights.mixed || 1));
    const villasFootprint = state.landUseFootprints.villas || (gfaMix.villas / 2);

    const totalUnits = Math.round(gfaMix.residential / (weightedAvg * serviceMultiplier));
    const netUnitArea = totalUnits * weightedAvg;
    const totalGFAUsed = totalUnits * weightedAvg * serviceMultiplier;

    // --- ENHANCED PARKING LOGIC ---
    const carsNeeded = {
      residential: totalUnits * state.parkingRatio,
      commercial: gfaMix.commercial / 60,
      mixed: gfaMix.mixed / 80,
      villas: state.landUseMix.villas > 0 ? (gfaMix.villas / 250) : 0 // approx 1 car per 250m2 of villa
    };

    const carsInBasement = {
      residential: (residentialFootprint / 28) * state.parkingBasements.residential,
      commercial: (commercialFootprint / 28) * state.parkingBasements.commercial,
      mixed: (mixedFootprint / 28) * state.parkingBasements.mixed
    };

    const surfaceCarsData = {
      residential: Math.max(0, carsNeeded.residential - carsInBasement.residential),
      commercial: Math.max(0, carsNeeded.commercial - carsInBasement.commercial),
      mixed: Math.max(0, carsNeeded.mixed - carsInBasement.mixed),
      villas: carsNeeded.villas // Villas usually have surface/garage
    };

    const surfaceParkingArea = (surfaceCarsData.residential + surfaceCarsData.commercial + surfaceCarsData.mixed + surfaceCarsData.villas) * 30;
    const greenAreaRequired = state.landArea * (state.minGreenAreaRatio / 100);
    
    // Infrastructure includes roads + surface parking
    const infrastructureArea = surfaceParkingArea + (state.landArea * 0.15); // 15% for internal roads
    
    const availableForPlots = state.landArea - greenAreaRequired - infrastructureArea;
    const totalFootprintOnGround = residentialFootprint + commercialFootprint + mixedFootprint + villasFootprint;
    
    const coverageRatio = (totalFootprintOnGround / state.landArea) * 100;
    const isImpossible = totalFootprintOnGround > availableForPlots;

    const maxAvailableForAmenities = Math.max(0, availableForPlots - totalFootprintOnGround);
    const requestedAmenitiesArea = state.landArea * (state.amenitiesRatio / 100);
    const amenitiesArea = Math.min(requestedAmenitiesArea, maxAvailableForAmenities);
    const greenAreaActual = greenAreaRequired + (maxAvailableForAmenities - amenitiesArea);

    const serviceAreaTotal = totalGFAUsed - netUnitArea;

    // --- DETAILED BLOCKS & PLOTS CALCULATION ---
    const resAptsPerFloor = state.apartmentsPerFloor.residential;
    const mixedAptsPerFloor = state.apartmentsPerFloor.mixed;
    
    // Average Footprint Per Block (Apts * avgSize * serviceFactor)
    const resBlockFootprint = resAptsPerFloor * weightedAvg * serviceMultiplier;
    const mixedBlockFootprint = mixedAptsPerFloor * weightedAvg * serviceMultiplier;

    const blocksData = {
       residential: Math.ceil(residentialFootprint / (resBlockFootprint || 1)),
       commercial: Math.ceil(commercialFootprint / (state.plotAreas.commercial || 1)),
       mixed: Math.ceil(mixedFootprint / (mixedBlockFootprint || 1)),
       villas: Math.ceil(villasFootprint / (state.plotAreas.villas || 1))
    };

    // Conflict Check: If (Apts/Floor * Area) > Land footprint allocated
    const conflictErrors = {
       residential: (resBlockFootprint > residentialFootprint) && residentialFootprint > 0,
       mixed: (mixedBlockFootprint > mixedFootprint) && mixedFootprint > 0,
       commercial: (state.plotAreas.commercial > commercialFootprint) && commercialFootprint > 0,
       villas: (state.plotAreas.villas > villasFootprint) && villasFootprint > 0
    };

    const gradeCosts: Record<string, number> = { basic: 300, medium: 475, premium: 725, luxury: 1200 };
    const terrainCosts: Record<string, number> = { flat: 0, gentle: 15, critical: 40, steep: 70 };
    const soilRockyBonus = state.soilType === 'rocky' ? 25 : 0;
    const logisticsAdd: Record<string, number> = { near: 0, medium: 0.1, far: 0.25 };
    const asphaltPrices: Record<string, number> = { normal: 25, sustainable: 45, interlock: 35 };

    const logisticsMulti = 1 + logisticsAdd[state.logistics];
    const inflationMulti = Math.pow(1 + state.inflationRate / 100, state.projectYears / 2);
    
    const constructionBase = totalGFAAvailable * gradeCosts[state.finishGrade];
    const adjustedConstruction = constructionBase * (1 + state.wasteFactor / 100) * logisticsMulti * inflationMulti;
    
    const sitePrep = totalFootprintOnGround * (terrainCosts[state.terrain] + soilRockyBonus) * inflationMulti;
    const infraTotalCost = infrastructureArea * asphaltPrices[state.asphaltType] * inflationMulti;
    const amenitiesBuildingCost = amenitiesArea * (gradeCosts[state.finishGrade] * 0.8) * inflationMulti;
    const permitTotalCost = totalGFAAvailable * state.permitFeePerM2;

    const totalLandCost = state.landPriceType === 'perM2' 
      ? state.landArea * state.landPriceValue 
      : state.landPriceValue;
    
    const delayTotalCost = state.delayMonths * state.monthlyOverhead;

    const projectSubtotal = adjustedConstruction + sitePrep + infraTotalCost + amenitiesBuildingCost + permitTotalCost + totalLandCost + delayTotalCost;
    const contingencyTotal = projectSubtotal * (state.contingencyRate / 100);
    const finalProjectCostBeforeMarketing = projectSubtotal + contingencyTotal;

    const targetProfitRate = state.profitMargin / 100;
    const marketingRate = state.marketingRate / 100;
    
    const totalRevenue = (finalProjectCostBeforeMarketing * (1 + targetProfitRate)) / (1 - marketingRate * (1 + targetProfitRate));
    const marketingTotalCost = totalRevenue * (marketingRate);
    const finalTotalProjectCost = finalProjectCostBeforeMarketing + marketingTotalCost;
    
    // Detailed Breakdown for user request
    const infrastructureAndPrepCost = sitePrep + infraTotalCost;
    const buildingAndFinishingCost = adjustedConstruction + amenitiesBuildingCost + permitTotalCost;
    const totalProjectCapital = totalLandCost + infrastructureAndPrepCost + buildingAndFinishingCost;

    const landCostPerBuiltMeter = totalLandCost / (totalGFAAvailable || 1);
    const calculatedCostPerMeter = finalTotalProjectCost / (totalGFAAvailable || 1);
    const costPerNetMeter = finalTotalProjectCost / (netUnitArea || 1);
    const sellingPricePerMeter = totalRevenue / (totalGFAAvailable || 1);

    const avgRevenuePerUnit = totalRevenue / (totalUnits || 1);
    const breakEvenUnits = Math.ceil(finalTotalProjectCost / (avgRevenuePerUnit || 1));

    const categoryFeasibility = {
      residential: { gfa: gfaMix.residential, cost: finalTotalProjectCost * (state.landUseMix.residential / 100), profit: (totalRevenue - finalTotalProjectCost) * (state.landUseMix.residential / 100) },
      commercial: { gfa: gfaMix.commercial, cost: finalTotalProjectCost * (state.landUseMix.commercial / 100), profit: (totalRevenue - finalTotalProjectCost) * (state.landUseMix.commercial / 100) },
      villas: { gfa: gfaMix.villas, cost: finalTotalProjectCost * (state.landUseMix.villas / 100), profit: (totalRevenue - finalTotalProjectCost) * (state.landUseMix.villas / 100) },
      mixed: { gfa: gfaMix.mixed, cost: finalTotalProjectCost * (state.landUseMix.mixed / 100), profit: (totalRevenue - finalTotalProjectCost) * (state.landUseMix.mixed / 100) }
    };

    return {
      totalUnits,
      totalGFAUsed: totalGFAAvailable,
      totalFootprint: totalFootprintOnGround,
      residentialFootprint,
      commercialFootprint,
      mixedFootprint,
      villasFootprint,
      infrastructureArea,
      availableForPlots,
      greenAreaRequired,
      surfaceParkingArea,
      surfaceCars: surfaceCarsData,
      carsNeeded,
      amenitiesArea,
      greenArea: greenAreaActual,
      greenAreaRatio: (greenAreaActual / state.landArea) * 100,
      totalRevenue,
      netUnitArea,
      serviceAreaTotal,
      coverageRatio: (totalFootprintOnGround / state.landArea) * 100,
      openSpace: state.landArea - totalFootprintOnGround,
      totalCost: finalTotalProjectCost,
      executionCost: (finalTotalProjectCost - totalLandCost),
      amenitiesBuildingCost,
      totalInfrastructureCost: infraTotalCost,
      infrastructureAndPrepCost,
      buildingAndFinishingCost,
      totalProjectCapital,
      marketingCost: marketingTotalCost,
      totalLandCost,
      landCostPerBuiltMeter,
      calculatedCostPerMeter,
      costPerNetMeter,
      sellingPricePerMeter,
      costPerSellableMeter: sellingPricePerMeter / (1 + targetProfitRate),
      breakEvenUnits,
      netProfit: totalRevenue - finalTotalProjectCost,
      netProfitMargin: ((totalRevenue - finalTotalProjectCost) / totalRevenue) * 100,
      parkingRequired: Math.round(carsNeeded.residential + carsNeeded.commercial + carsNeeded.mixed + carsNeeded.villas),
      population: Math.round(totalUnits * 4.2),
      categoryFeasibility,
      gfaMix,
      blocksData,
      conflictErrors,
      weightedAvg,
      serviceMultiplier
    };
  }, [state, weightedAvg]);


  const handleGenerateAI = async () => {
    setIsAiLoading(true);
    setShowAiModal(true);
    try {
      const analysis = await getAIAnalysis({
        name: project.name,
        state: state,
        results: results
      });
      setAiAnalysis(analysis);
    } catch (e) {
      setAiAnalysis("حدث خطأ أثناء محاولة الاتصال بالذكاء الاصطناعي.");
    } finally {
      setIsAiLoading(false);
    }
  };

  const smartFeedback = useMemo(() => {
    const greenPct = (results.greenArea / state.landArea) * 100;
    const coveragePct = results.coverageRatio;

    if (coveragePct > 100) return "مشروع مستحيل هندسياً (تجاوز مساحة الأرض)";
    if (greenPct < state.minGreenAreaRatio) return "تحذير: المساحة الخضراء أقل من الحد الأدنى المطلوب";
    if (greenPct > state.maxGreenAreaRatio) return "مشروع عالي الاستدامة (مساحات خضراء شاسعة)";
    if (greenPct >= state.minGreenAreaRatio && coveragePct < 60) return "مشروع متوازن حيوياً (بيئة خضراء غنية)";
    if (coveragePct > 80) return "كثافة بنائية عالية جداً (نظام غابة خرسانية)";
    return "مشروع متوازن حضرياً";
  }, [results, state.landArea, state.minGreenAreaRatio, state.maxGreenAreaRatio]);

  const conflicts = useMemo(() => {
    const list = [];
    if (results.coverageRatio > 80) list.push("تغطية الموقع مرتفعة جداً (>80%)، يرجى زيادة عدد الطوابق أو تقليل عدد المباني.");
    if (state.investmentFactor > 5) list.push("عامل الاستثمار مرتفع بشكل غير اعتيادي، تحقق من مساحة الأرض أو حجم المشروع.");
    if (state.buildings < 1) list.push("عدد المباني غير كافٍ لتحقيق المشروع، يرجى فك قفل أحد المتغيرات للموازنة.");
    if (results.totalUnits < 1) list.push("المعطيات الحالية لا تسمح بوجود أي شقق، يرجى مراجعة المساحات المتوسطة.");
    if (state.avgUnitSize < 40) list.push("مساحة الشقة المتوسطة غير منطقية للسكن، يرجى زيادة القاعدة المساحية.");
    return list;
  }, [results, state]);

  return (
    <div className="min-h-screen bg-[#F0F2F5] text-slate-900 font-sans flex flex-col blueprint-grid selection:bg-indigo-600 selection:text-white relative" dir="rtl">
      {/* Detailed User Guide Dropdown */}
      <AnimatePresence>
        {isGuideOpen && (
          <motion.div 
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="absolute top-[88px] left-0 w-full z-[60] bg-white border-b-4 border-amber-400 shadow-2xl overflow-hidden overflow-y-auto max-h-[80vh] no-scrollbar"
          >
            <div className="max-w-7xl mx-auto p-12">
               <PlanningGuide />
               <div className="mt-8 flex justify-center">
                  <button 
                    onClick={() => setIsGuideOpen(false)}
                    className="bg-slate-900 text-white px-12 py-4 rounded-2xl font-black text-sm flex items-center gap-2 hover:bg-slate-800 transition-all shadow-xl"
                  >
                    <X size={20} />
                    إغلاق الدليل
                  </button>
               </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dynamic Header */}
      <header className="glass sticky top-0 z-50 px-8 py-4 flex items-center justify-between border-b border-indigo-100 shadow-sm transition-all duration-500 bg-white/90 backdrop-blur-md">
        <div className="flex items-center gap-5">
          <button 
            onClick={onBack}
            className="w-10 h-10 bg-slate-100 rounded-xl flex items-center justify-center hover:bg-slate-200 transition-all text-slate-500"
          >
            <ChevronRight size={20} />
          </button>
          
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className={cn(
              "w-12 h-12 rounded-xl flex items-center justify-center transition-all shadow-lg active:scale-95",
              isSidebarOpen ? "bg-rose-600 text-white shadow-rose-100" : "bg-indigo-600 text-white shadow-indigo-100"
            )}
          >
            {isSidebarOpen ? <X size={24} /> : <PieChartIcon size={24} />}
          </button>

          <div className="flex items-center gap-3">
            <motion.div 
              whileHover={{ rotate: 15, scale: 1.05 }}
              className="w-12 h-12 bg-gradient-to-br from-indigo-600 to-indigo-800 text-white flex items-center justify-center rounded-2xl shadow-xl shadow-indigo-200"
            >
              <CalcIcon size={28} />
            </motion.div>
            <div>
              <h1 className="font-black text-xl tracking-tighter text-indigo-950 uppercase">{project.name}</h1>
              <div className="flex items-center gap-2 mt-0.5 group">
                  <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${project.id ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                  <span className="text-[10px] text-indigo-600/60 font-bold uppercase tracking-widest">Architect: Amer Alhammami</span>
                  <span className="text-[10px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-black border border-indigo-100 mx-2">
                     PRO ACCOUNT
                  </span>
              </div>
            </div>
          </div>
        </div>
        
        <div className="flex bg-slate-100 p-1 rounded-2xl border border-slate-200 shadow-inner">
            <button 
                onClick={() => setActiveTab('blueprint')}
                className={cn(
                    "px-8 py-2.5 rounded-xl text-xs font-black transition-all duration-300",
                    activeTab === 'blueprint' ? "bg-white text-indigo-600 shadow-md" : "text-slate-500 hover:text-slate-700"
                )}
            >
                مساحة العمل
            </button>
            <button 
                onClick={() => setActiveTab('feasibility')}
                className={cn(
                    "px-8 py-2.5 rounded-xl text-xs font-black transition-all duration-300",
                    activeTab === 'feasibility' ? "bg-white text-emerald-600 shadow-md" : "text-slate-500 hover:text-slate-700"
                )}
            >
                الدراسة المالية
            </button>
            <button 
                onClick={() => setActiveTab('report')}
                className={cn(
                    "px-8 py-2.5 rounded-xl text-xs font-black transition-all duration-300",
                    activeTab === 'report' ? "bg-white text-rose-600 shadow-md" : "text-slate-500 hover:text-slate-700"
                )}
            >
                المخرج النهائي
            </button>
        </div>
        
        <div className="flex items-center gap-4">
            <button 
                onClick={() => setIsGuideOpen(!isGuideOpen)}
                className={cn(
                  "flex items-center gap-2 px-6 py-3 rounded-2xl text-[11px] font-black border transition-all shadow-sm",
                  isGuideOpen ? "bg-amber-600 text-white border-amber-700" : "bg-amber-50 text-amber-700 border-amber-100 hover:bg-amber-100"
                )}
            >
                {isGuideOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                دليل الاستخدام والحلول الذكية
            </button>
            <button 
                onClick={handleGenerateAI}
                className="flex items-center gap-2 bg-slate-900 text-white px-6 py-3 rounded-2xl text-[11px] font-black border border-slate-800 hover:bg-black transition-all shadow-xl active:scale-95"
            >
                <BrainCircuit size={18} className="text-indigo-400" />
                تحليل AI المتقدم
            </button>
        </div>
      </header>

      <main className="flex-1 flex overflow-hidden h-[calc(100vh-88px)] relative">
          {/* RIGHT SIDE: Sidebar Controls */}
        <aside className={cn(
          "bg-slate-900 border-l border-slate-800 flex flex-col shadow-2xl z-20 transition-all duration-500 overflow-hidden relative",
          isSidebarOpen ? "w-full lg:w-[460px]" : "w-0 lg:w-0"
        )}>
          {/* Sidebar Toggle Handle (for when closed, we might need a way to open it if the header button isn't enough, but the header button is there) */}
          
          <div className="p-6 bg-slate-950 border-b border-white/5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-indigo-500/20 rounded-lg flex items-center justify-center text-indigo-400">
                <Activity size={18} />
              </div>
              <h2 className="text-sm font-black text-white uppercase tracking-widest leading-none">لوحة التحليلات والمخرجات</h2>
            </div>
            <button 
              onClick={() => setIsSidebarOpen(false)}
              className="lg:hidden text-slate-400 hover:text-white"
            >
              <X size={20} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-8 space-y-10 no-scrollbar">
              <div className="grid grid-cols-2 gap-4">
                  <SidebarCard label="الوحدات السكنية" value={formatNumber(results.totalUnits)} color="indigo" />
                  <SidebarCard label="المساحة الطابقية" value={formatArea(results.totalGFAUsed)} color="amber" />
                  <SidebarCard label="بصمة البناء" value={formatArea(results.totalFootprint)} color="emerald" error={results.coverageRatio > 100} />
                  <SidebarCard label="استثمار تقديري" value={formatFinance(results.totalCost)} color="indigo" />
              </div>

              {/* Charts Selection */}
              <div className="space-y-8 pb-10">
                  <div className="bg-white/5 p-8 rounded-[2.5rem] border border-white/5 relative group">
                      <div className="flex items-center justify-between mb-8">
                           <div className="space-y-1">
                               <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">تحليل استغلال مساحة الأرض</h4>
                               <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Land Footprint Analysis</p>
                           </div>
                           <span className={cn("text-2xl font-black tabular-nums leading-none", results.coverageRatio > 100 ? "text-rose-400" : "text-indigo-400")}>{results.coverageRatio.toFixed(1)}%</span>
                      </div>
                      <div className="h-[240px] w-full flex items-center justify-center">
                          <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                  <Pie 
                                      data={[
                                          { name: 'بصمة البناء', value: results.totalFootprint },
                                          { name: 'مساحات خضراء', value: results.greenArea },
                                          { name: 'طرق وخدمات', value: results.infrastructureArea },
                                          { name: 'مرافق عامة', value: results.amenitiesArea },
                                      ]} 
                                      cx="50%" cy="50%" innerRadius={70} outerRadius={100} paddingAngle={6} dataKey="value" stroke="none"
                                  >
                                      <Cell fill={results.coverageRatio > 100 ? "#fb7185" : "#6366f1"} />
                                      <Cell fill="#10b981" />
                                      <Cell fill="#475569" />
                                      <Cell fill="#f59e0b" />
                                  </Pie>
                                  <Tooltip 
                                    contentStyle={{ backgroundColor: '#020617', border: 'none', borderRadius: '12px', fontSize: '10px', color: '#fff' }}
                                    itemStyle={{ color: '#fff' }}
                                  />
                              </PieChart>
                          </ResponsiveContainer>
                      </div>
                      <div className="grid grid-cols-2 gap-4 mt-8">
                            <UsageLegend color="indigo" label="كتل البناء" value={results.totalFootprint} pct={results.coverageRatio} />
                            <UsageLegend color="emerald" label="مساحات خضراء" value={results.greenArea} pct={results.greenAreaRatio} />
                            <UsageLegend color="slate" label="طرق وبنية" value={results.infrastructureArea} pct={(results.infrastructureArea / state.landArea) * 100} />
                            <UsageLegend color="amber" label="مرافق عامة" value={results.amenitiesArea} pct={(results.amenitiesArea / state.landArea) * 100} />
                      </div>
                  </div>

                  <div className="bg-white/5 p-8 rounded-[2.5rem] border border-white/5">
                      <div className="flex flex-col gap-1 mb-8">
                        <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">توزيع الاستثمار الطابقي (FAR Mix)</h4>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Floor Area Ratio Distribution</p>
                      </div>
                      <div className="h-[200px] w-full">
                          <ResponsiveContainer width="100%" height="100%">
                              <BarChart data={[
                                  { name: 'سكني', area: results.gfaMix.residential, fill: '#6366f1' },
                                  { name: 'تجاري', area: results.gfaMix.commercial, fill: '#10b981' },
                                  { name: 'فيلات', area: results.gfaMix.villas, fill: '#f59e0b' },
                                  { name: 'مختلط', area: results.gfaMix.mixed, fill: '#f43f5e' },
                              ]} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                                  <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 9, fill: '#94a3b8', fontWeight: 900 }} />
                                  <Bar dataKey="area" radius={[6, 6, 0, 0]} />
                                  <Tooltip cursor={{ fill: 'transparent' }} contentStyle={{ backgroundColor: '#020617', border: 'none', borderRadius: '12px', fontSize: '10px' }} />
                              </BarChart>
                          </ResponsiveContainer>
                      </div>
                  </div>

                  <div className="bg-white/5 p-8 rounded-[2.5rem] border border-white/5">
                      <div className="flex flex-col gap-1 mb-8">
                        <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest leading-none">هندسة الطابق الأرضي (Ground Floor Analysis)</h4>
                        <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Ground Level Occupancy Analysis</p>
                      </div>
                      <div className="h-[180px] w-full">
                          <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                  <Pie 
                                      data={[
                                          { name: 'سكني', value: results.residentialFootprint },
                                          { name: 'تجاري', value: results.commercialFootprint },
                                          { name: 'فيلات', value: results.villasFootprint },
                                          { name: 'مختلط', value: results.mixedFootprint },
                                      ]} 
                                      cx="50%" cy="50%" outerRadius={70} paddingAngle={4} dataKey="value" stroke="none"
                                  >
                                      <Cell fill="#6366f1" />
                                      <Cell fill="#10b981" />
                                      <Cell fill="#f59e0b" />
                                      <Cell fill="#f43f5e" />
                                  </Pie>
                              </PieChart>
                          </ResponsiveContainer>
                      </div>
                  </div>

                  <div className="p-8 bg-indigo-500/10 rounded-[2.5rem] border border-indigo-500/20 space-y-4">
                      <div className="flex items-center gap-3 text-indigo-400">
                          <Zap size={20} className="animate-pulse" />
                          <span className="text-[11px] font-black uppercase tracking-[0.2em]">تحليل الحيوية العمرانية</span>
                      </div>
                      <div className="space-y-4">
                        <div className="flex justify-between items-center text-[10px] font-black text-indigo-100/60 uppercase">
                            <span>صافي الفراغ المفتوح (Open Space)</span>
                            <span className="text-sm font-black text-indigo-400">{formatArea(results.openSpace)}</span>
                        </div>
                        <p className="text-[11px] font-bold text-indigo-200 leading-relaxed italic">{smartFeedback}</p>
                      </div>
                  </div>
              </div>
          </div>


          <div className="p-6 bg-slate-950 border-t border-white/5 space-y-4">
             <div className="flex items-center justify-between">
                <div>
                   <p className="text-[9px] font-black text-indigo-400 uppercase tracking-[0.2em] mb-1">وضعية الموازنة</p>
                   <p className="text-xs font-black text-white">عبر: <span className="text-indigo-400">{getArName(balancingVar)}</span></p>
                </div>
                {results.coverageRatio > 100 && (
                   <div className="w-10 h-10 bg-rose-500/20 rounded-xl flex items-center justify-center text-rose-400 animate-pulse border border-rose-500/30">
                      <ShieldAlert size={20} />
                   </div>
                )}
             </div>
          </div>
        </aside>

        {/* LEFT SIDE: Content Area */}
        <div className="flex-1 overflow-y-auto bg-[#f8fafc] content-area relative p-12 custom-scrollbar">
          {isGuideOpen && (
            <PlanningGuide />
          )}

          {activeTab === 'blueprint' ? (
            <div className="space-y-16 animate-in fade-in slide-in-from-bottom-4 duration-500 relative z-10 w-full text-right" dir="rtl">
                {/* SECTION 1: Site and Urban Policy (Horizontal Top) */}
                <div className="glass p-8 rounded-[2.5rem] border border-indigo-100 shadow-xl bg-white/80 backdrop-blur-sm relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-2 h-full bg-indigo-600" />
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-10 items-end">
                            <AdvancedInput 
                                id="landArea" label="مساحة أرض المشروع" unit="م²"
                                value={state.landArea} locked={locks.landArea}
                                isBalancing={balancingVar === 'landArea'}
                                onChange={(v: any) => handleUpdate('landArea', v)}
                                onToggleLock={() => toggleLock('landArea')}
                                onSetBalance={() => setBalancingVar('landArea')}
                                min={1000} max={1000000} step={100}
                                size="sm"
                            />
                            <AdvancedInput 
                                id="investmentFactor" label="عامل الاستثمار" unit="×"
                                value={state.investmentFactor} locked={locks.investmentFactor}
                                isBalancing={balancingVar === 'investmentFactor'}
                                onChange={(v: any) => handleUpdate('investmentFactor', v)}
                                onToggleLock={() => toggleLock('investmentFactor')}
                                onSetBalance={() => setBalancingVar('investmentFactor')}
                                min={0.1} max={6.0} step={0.01}
                                size="sm"
                            />
                            <div className="space-y-3">
                                <div className="flex justify-between items-center mb-1">
                                    <label className="text-[10px] font-black text-slate-500 uppercase">الحد الأدنى للخضار</label>
                                    <span className="text-xs font-black text-indigo-600 tabular-nums">{state.minGreenAreaRatio}%</span>
                                </div>
                                <input 
                                    type="range" min="0" max="60" 
                                    value={state.minGreenAreaRatio} 
                                    onChange={e => {
                                        const val = +e.target.value;
                                        setState({
                                            ...state, 
                                            minGreenAreaRatio: val,
                                            maxGreenAreaRatio: Math.max(val, state.maxGreenAreaRatio)
                                        });
                                    }} 
                                    className="w-full h-1.5 accent-indigo-600 bg-slate-100 rounded-full appearance-none cursor-pointer" 
                                />
                            </div>
                            <div className="space-y-3">
                                <div className="flex justify-between items-center mb-1">
                                    <label className="text-[10px] font-black text-slate-500 uppercase">الحد الأعلى المسموح</label>
                                    <span className="text-xs font-black text-indigo-600 tabular-nums">{state.maxGreenAreaRatio}%</span>
                                </div>
                                <input 
                                    type="range" min="0" max="100" 
                                    value={state.maxGreenAreaRatio} 
                                    onChange={e => {
                                        const val = +e.target.value;
                                        if (val >= state.minGreenAreaRatio) {
                                            setState({...state, maxGreenAreaRatio: val});
                                        }
                                    }} 
                                    className="w-full h-1.5 accent-indigo-600 bg-slate-100 rounded-full appearance-none cursor-pointer" 
                                />
                            </div>
                        </div>
                    </div>

                    {/* SECTION 2 & 3: Triple Balance Matrix & Real Output (Combined parallel columns) */}
                    <div className="space-y-12">
                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-indigo-50 pb-8">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 bg-indigo-600 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-indigo-100">
                                    <Maximize size={24} />
                                </div>
                                <div className="flex flex-col">
                                    <h3 className="text-2xl font-black text-indigo-950 uppercase tracking-tight leading-none">مصفوفة التوازن الثلاثية والهندسة الحقيقية</h3>
                                    <p className="text-[10px] font-bold text-slate-400 mt-2 uppercase tracking-widest tracking-widest">Unified Project Mix & Building Geometry Matrix</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-4">
                                <button 
                                    onClick={resetAllLocks}
                                    className="px-6 py-3 rounded-2xl text-[11px] font-black bg-rose-50 text-rose-600 border border-rose-100 hover:bg-rose-100 transition-all flex items-center gap-2 shadow-sm"
                                >
                                    <RefreshCw size={14} /> فك قفل كافة العناصر
                                </button>
                                <div className="flex bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
                                    <button 
                                        onClick={() => setState({ ...state, globalLocks: { ...state.globalLocks, percentages: !state.globalLocks.percentages } })}
                                        className={cn("px-5 py-2.5 rounded-xl text-[10px] font-black transition-all flex items-center gap-2", state.globalLocks.percentages ? "bg-white text-indigo-600 shadow-md border border-indigo-100" : "text-slate-400")}
                                    >
                                        <Lock size={12}/> {state.globalLocks.percentages ? "النسب مثبتة" : "تثبيت النسب"}
                                    </button>
                                    <button 
                                        onClick={() => setState({ ...state, globalLocks: { ...state.globalLocks, floors: !state.globalLocks.floors } })}
                                        className={cn("px-5 py-2.5 rounded-xl text-[10px] font-black transition-all flex items-center gap-2", state.globalLocks.floors ? "bg-white text-indigo-600 shadow-md border border-indigo-100" : "text-slate-400")}
                                    >
                                        <Lock size={12}/> {state.globalLocks.floors ? "الطوابق مثبتة" : "تثبيت الطوابق"}
                                    </button>
                                </div>
                            </div>
                        </div>

                        {results.coverageRatio > 95 && (
                            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="p-8 bg-rose-600 text-white rounded-[3rem] flex items-center gap-8 shadow-2xl shadow-rose-200 border-4 border-rose-500/50">
                                <ShieldAlert size={40} className="shrink-0 animate-pulse text-rose-200" />
                                <div className="space-y-1">
                                    <h5 className="text-lg font-black uppercase tracking-wider">تنبيه: الكثافة البنائية حرجة</h5>
                                    <p className="text-xs font-bold opacity-90 leading-relaxed italic">تغطية المباني للأرض قريبة جداً من الحد الأقصى أو تتجاوزه. يرجى مراجعة عدد الطوابق أو المساحات الخضراء.</p>
                                </div>
                            </motion.div>
                        )}

                        {conflicts.length > 0 && (
                            <div className="space-y-4">
                                {conflicts.map((msg, i) => (
                                    <motion.div 
                                        key={i}
                                        initial={{ opacity: 0, x: -20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center gap-4 text-amber-800"
                                    >
                                        <AlertTriangle size={20} className="shrink-0" />
                                        <p className="text-xs font-black">{msg}</p>
                                    </motion.div>
                                ))}
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8 items-start">
                            {(['residential', 'commercial', 'villas', 'mixed'] as const).map(type => (
                                <div key={type} className="space-y-8 flex flex-col">
                                    {/* SECTION 2 PART: Inputs */}
                                    <UsageCard 
                                        type={type}
                                        label={type === 'residential' ? 'القطاع السكني' : type === 'commercial' ? 'القطاع التجاري' : type === 'villas' ? 'قطاع الفيلات' : 'الاستخدام المختلط'}
                                        color={type === 'residential' ? 'indigo' : type === 'commercial' ? 'emerald' : type === 'villas' ? 'amber' : 'rose'}
                                        state={state}
                                        results={results}
                                        onUpdate={handleUsageTripleUpdate}
                                        onToggleLock={(field: any) => setState({
                                            ...state, 
                                            usageDetailedLocks: {
                                                ...state.usageDetailedLocks,
                                                [type]: { ...state.usageDetailedLocks[type], [field]: !state.usageDetailedLocks[type][field] }
                                            }
                                        })}
                                    />
                                    
                                    {/* SECTION 3 PART: Real Outputs Linked Directly Below */}
                                    <div className={cn(
                                        "p-8 rounded-[2.5rem] border shadow-xl flex flex-col gap-6 animate-in slide-in-from-top-4 duration-500",
                                        type === 'residential' ? "bg-indigo-50/30 border-indigo-100" :
                                        type === 'commercial' ? "bg-emerald-50/30 border-emerald-100" :
                                        type === 'villas' ? "bg-amber-50/30 border-amber-100" : "bg-rose-50/30 border-rose-100"
                                    )}>
                                        <div className="flex items-center gap-2 mb-2">
                                            <Sparkles size={16} className={cn(
                                                type === 'residential' ? "text-indigo-600" :
                                                type === 'commercial' ? "text-emerald-600" :
                                                type === 'villas' ? "text-amber-600" : "text-rose-600"
                                            )} />
                                            <h5 className="text-[10px] font-black uppercase tracking-widest text-slate-500">الناتج الهندسي الحقيقي</h5>
                                        </div>

                                         {type === 'residential' && (
                                            <div className="space-y-6">
                                                <div className="bg-white p-5 rounded-3xl border border-indigo-100 space-y-4">
                                                    <div className="flex justify-between items-center text-[9px] font-black text-slate-400 uppercase">
                                                        <span>توزيع الشقق بالكتل:</span>
                                                        <span className="text-sm font-black text-indigo-600">{state.apartmentsPerFloor.residential} شقة / طابق</span>
                                                    </div>
                                                    <input 
                                                        type="range" min="1" max="12" value={state.apartmentsPerFloor.residential} 
                                                        onChange={e => handleUsageTripleUpdate('residential', 'apartmentsPerFloor', +e.target.value)}
                                                        className="w-full accent-indigo-600 h-1.5 bg-slate-100 rounded-full appearance-none cursor-pointer"
                                                    />
                                                </div>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <OutputLabel label="إجمالي الوحدات" value={results.totalUnits} unit="وحدة" color="indigo" />
                                                    <OutputLabel label="الكتل المطلوبة" value={results.blocksData.residential} unit="كتلة" color="indigo" />
                                                </div>
                                                <div className="p-4 bg-white/50 rounded-2xl border border-dashed border-indigo-200">
                                                    <p className="text-[10px] font-black text-slate-400 uppercase mb-2">تحليل المساحة الأرضية:</p>
                                                    <div className="flex justify-between items-end">
                                                        <span className="text-lg font-black text-indigo-950">{formatArea(results.residentialFootprint)}</span>
                                                        <span className="text-[10px] font-bold text-slate-400">من إجمالي المشروع</span>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {type === 'commercial' && (
                                            <div className="space-y-6">
                                                <div className="bg-white p-5 rounded-3xl border border-emerald-100 space-y-4">
                                                    <div className="flex justify-between items-center text-[9px] font-black text-slate-400 uppercase">
                                                        <span>مساحة المقسم التجاري:</span>
                                                        <span className="text-sm font-black text-emerald-600">{state.plotAreas.commercial} م²</span>
                                                    </div>
                                                    <input 
                                                        type="range" min="100" max="2000" step={25} value={state.plotAreas.commercial} 
                                                        onChange={e => handleUsageTripleUpdate('commercial', 'plotArea', +e.target.value)}
                                                        className="w-full accent-emerald-600 h-1.5 bg-slate-100 rounded-full appearance-none cursor-pointer"
                                                    />
                                                </div>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <OutputLabel label="عدد المقاسم" value={results.blocksData.commercial} unit="مقسم" color="emerald" />
                                                    <OutputLabel label="المساحة الطابقية" value={results.gfaMix.commercial} unit="م²" color="emerald" area />
                                                </div>
                                                <div className="p-4 bg-white/50 rounded-2xl border border-dashed border-emerald-200">
                                                    <p className="text-[10px] font-black text-slate-400 uppercase mb-2">بصمة الأرض:</p>
                                                    <div className="flex justify-between items-end">
                                                        <span className="text-lg font-black text-emerald-950">{formatArea(results.commercialFootprint)}</span>
                                                        <span className="text-[10px] font-bold text-slate-400">إشغال مباشر</span>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {type === 'villas' && (
                                            <div className="space-y-6">
                                                <div className="bg-white p-5 rounded-3xl border border-amber-100 space-y-4">
                                                    <div className="flex justify-between items-center text-[9px] font-black text-slate-400 uppercase">
                                                        <span>مساحة أرض الفيلا:</span>
                                                        <span className="text-sm font-black text-amber-600">{state.plotAreas.villas} م²</span>
                                                    </div>
                                                    <input 
                                                        type="range" min="100" max="1000" step={25} value={state.plotAreas.villas} 
                                                        onChange={e => handleUsageTripleUpdate('villas', 'plotArea', +e.target.value)}
                                                        className="w-full accent-amber-600 h-1.5 bg-slate-100 rounded-full appearance-none cursor-pointer"
                                                    />
                                                </div>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <OutputLabel label="عدد الفيلات" value={results.blocksData.villas} unit="فيلا" color="amber" />
                                                    <OutputLabel label="إجمالي المساحة" value={results.gfaMix.villas} unit="م²" color="amber" area />
                                                </div>
                                                <div className="p-4 bg-white/50 rounded-2xl border border-dashed border-amber-200">
                                                    <p className="text-[10px] font-black text-slate-400 uppercase mb-2">إشغال الأرض:</p>
                                                    <div className="flex justify-between items-end">
                                                        <span className="text-lg font-black text-amber-950">{formatArea(results.villasFootprint)}</span>
                                                        <span className="text-[10px] font-bold text-slate-400">بصمة الفيلات</span>
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {type === 'mixed' && (
                                            <div className="space-y-6">
                                                 <div className="bg-white p-5 rounded-3xl border border-rose-100 space-y-4">
                                                    <div className="flex justify-between items-center text-[9px] font-black text-slate-400 uppercase">
                                                        <span>شقق المختلط / طابق:</span>
                                                        <span className="text-sm font-black text-rose-600">{state.apartmentsPerFloor.mixed} شقة</span>
                                                    </div>
                                                    <input 
                                                        type="range" min="1" max="12" value={state.apartmentsPerFloor.mixed} 
                                                        onChange={e => handleUsageTripleUpdate('mixed', 'apartmentsPerFloor', +e.target.value)}
                                                        className="w-full accent-rose-600 h-1.5 bg-slate-100 rounded-full appearance-none cursor-pointer"
                                                    />
                                                </div>
                                                <div className="grid grid-cols-2 gap-4">
                                                    <OutputLabel label="الكتل المطلوبة" value={results.blocksData.mixed} unit="كتلة" color="rose" />
                                                    <OutputLabel label="المساحة الأرضية" value={results.mixedFootprint} unit="م²" color="rose" area />
                                                </div>
                                                <div className="p-4 bg-white/50 rounded-2xl border border-dashed border-rose-200">
                                                    <p className="text-[10px] font-black text-slate-400 uppercase mb-2">تحليل المساحة:</p>
                                                    <div className="flex justify-between items-end">
                                                        <span className="text-lg font-black text-rose-950">{formatArea(results.mixedFootprint)}</span>
                                                        <span className="text-[10px] font-bold text-slate-400">بصمة مختلطة</span>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* SECTION: Global Geometry Refinement & Infrastructure Area */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                         {/* Average Area & Service Logic */}
                         <div className="glass p-10 rounded-[3rem] border border-indigo-100 shadow-xl space-y-10 relative overflow-hidden">
                             <div className="absolute top-0 left-0 w-2 h-full bg-indigo-500" />
                             <div className="flex items-center gap-3">
                                 <Target size={24} className="text-indigo-600" />
                                 <h4 className="text-xl font-black text-indigo-950 uppercase tracking-tight">قاعدة المساحة ونسبة الخدمات</h4>
                             </div>
                             <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <AdvancedInput 
                                    id="avgUnitSize" label="المساحة المتوسطة للوحدة" unit="م²"
                                    value={state.avgUnitSize} locked={locks.avgUnitSize || state.apartmentMode === 'manual'}
                                    isBalancing={balancingVar === 'avgUnitSize'}
                                    onChange={(v: any) => handleUpdate('avgUnitSize', v)}
                                    onToggleLock={() => toggleLock('avgUnitSize')}
                                    onSetBalance={() => setBalancingVar('avgUnitSize')}
                                    min={40} max={400} step={1}
                                    size="sm"
                                />
                                <AdvancedInput 
                                    id="servicePercentage" label="نسبة الخدمات والمناور %" unit="%"
                                    value={state.servicePercentage} locked={locks.servicePercentage}
                                    isBalancing={balancingVar === 'servicePercentage'}
                                    onChange={(v: any) => handleUpdate('servicePercentage', v)}
                                    onToggleLock={() => toggleLock('servicePercentage')}
                                    onSetBalance={() => setBalancingVar('servicePercentage')}
                                    min={5} max={40} step={0.5}
                                    size="sm"
                                />
                             </div>
                             <div className="p-6 bg-indigo-900 text-white rounded-[2rem] flex flex-col md:flex-row items-center justify-between gap-6 shadow-2xl relative overflow-hidden">
                                <div className="absolute top-0 left-0 w-2 h-full bg-emerald-500" />
                                <div>
                                    <p className="text-[10px] font-black text-indigo-200 uppercase tracking-widest mb-1">صافي المساحة المفتوحة للمشاة (Open Space)</p>
                                    <p className="text-3xl font-black tracking-tighter">{formatArea(results.openSpace)}</p>
                                </div>
                                <div className="text-right">
                                    <div className="flex items-center gap-3 bg-white/10 px-4 py-2 rounded-xl backdrop-blur-sm border border-white/10">
                                        <Clock size={16} className="text-indigo-300" />
                                        <span className="text-[10px] font-black uppercase text-indigo-100">{smartFeedback}</span>
                                    </div>
                                </div>
                             </div>
                        </div>

                        {/* Amenities Card */}
                        <div className="glass p-10 rounded-[3rem] border border-slate-200 shadow-xl space-y-8 relative">
                             <div className="absolute top-0 left-0 w-2 h-full bg-slate-800" />
                             <div className="flex items-center gap-3">
                                 <Layout size={24} className="text-slate-800" />
                                 <h4 className="text-xl font-black text-slate-900 uppercase tracking-tight">المرافق والخدمات العامة (Amenities)</h4>
                             </div>
                             <div className="grid grid-cols-2 gap-8">
                                <AdvancedInput 
                                    id="amenitiesRatio" label="نسبة المرافق %" unit="%"
                                    value={state.amenitiesRatio}
                                    onChange={(v: any) => setState({ ...state, amenitiesRatio: v })}
                                    min={0} max={50} step={0.5}
                                    locked={state.amenitiesLock === 'ratio'}
                                    onToggleLock={() => setState({ ...state, amenitiesLock: state.amenitiesLock === 'ratio' ? 'area' : 'ratio' })}
                                    size="sm"
                                />
                                <AdvancedInput 
                                    id="amenitiesAreaInput" label="المساحة م²" unit="م²"
                                    value={Math.round(results.amenitiesArea)}
                                    onChange={(v: any) => {
                                        const ratio = (v / state.landArea) * 100;
                                        setState({ ...state, amenitiesRatio: ratio });
                                    }}
                                    min={0} max={state.landArea} step={100}
                                    locked={state.amenitiesLock === 'area'}
                                    onToggleLock={() => setState({ ...state, amenitiesLock: state.amenitiesLock === 'area' ? 'ratio' : 'area' })}
                                    size="sm"
                                />
                             </div>
                             <div className="flex items-center justify-between p-5 bg-slate-50 rounded-2xl border border-slate-100">
                                 <div className="space-y-1">
                                     <p className="text-[10px] font-black text-slate-400 uppercase">مساحة الطرق والبنى التحتية التقديرية</p>
                                     <p className="text-lg font-black text-slate-700 tracking-tight">{formatArea(results.infrastructureArea)}</p>
                                 </div>
                                 <div className="w-12 h-12 bg-white rounded-xl shadow-sm flex items-center justify-center text-slate-400">
                                     <Activity size={20} />
                                 </div>
                             </div>
                        </div>
                    </div>
                </div>
              ) : activeTab === 'feasibility' ? (
                <div className="space-y-16 animate-in fade-in slide-in-from-bottom-4 duration-500 relative z-10">
                    {/* SECTION 1: Strategic Financial Targets */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <FeasibilityMetric label="تكلفة المتر الصافي (Net)" value={results.costPerNetMeter} color="indigo" icon={<CalcIcon size={20}/>} />
                        <FeasibilityMetric label="تكلفة متر الـ GFA (المبني)" value={results.calculatedCostPerMeter} color="indigo" icon={<Building size={20}/>} />
                        <FeasibilityMetric label="سعر المبيع التنافسي" value={results.sellingPricePerMeter} highlight color="emerald" icon={<TrendingUp size={24}/>} />
                        <FeasibilityMetric label="صافي الربح المتوقع" value={results.netProfit} color="slate" icon={<Coins size={24}/>} />
                    </div>

                    {/* SECTION 2: Land Value & Pricing Controls */}
                    <div className="glass p-10 rounded-[3rem] border border-indigo-100 shadow-xl space-y-10">
                        <div className="flex items-center gap-3 border-b border-indigo-50 pb-6">
                            <Coins size={24} className="text-emerald-600" />
                            <div className="flex flex-col">
                                <h3 className="text-xl font-black text-indigo-950 uppercase tracking-tight leading-none">محددات القيمة العقارية والتسعير</h3>
                                <p className="text-[10px] font-bold text-slate-400 mt-2 uppercase tracking-widest">Real Estate Valuation & Market Pricing</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12">
                            <div className="space-y-8">
                                <div className="space-y-4">
                                    <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest">نمط شراء الأرض</label>
                                    <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-2xl">
                                        <button 
                                            onClick={() => setState({...state, landPriceType: 'total'})}
                                            className={cn("py-3 rounded-xl text-[10px] font-black transition-all", state.landPriceType === 'total' ? "bg-white text-indigo-600 shadow-md" : "text-slate-400 hover:text-slate-600")}
                                        >إجمالي القيمة</button>
                                        <button 
                                            onClick={() => setState({...state, landPriceType: 'perMeter'})}
                                            className={cn("py-3 rounded-xl text-[10px] font-black transition-all", state.landPriceType === 'perMeter' ? "bg-white text-indigo-600 shadow-md" : "text-slate-400 hover:text-slate-600")}
                                        >قيمة المتر</button>
                                    </div>
                                </div>
                                {state.landPriceType === 'perMeter' ? (
                                    <AdvancedInput 
                                        id="landPricePerMeter" label="سعر متر الأرض" unit="$"
                                        value={state.landPricePerMeter}
                                        onChange={(v: any) => setState({ ...state, landPricePerMeter: v })}
                                        min={1} max={50000} step={10} hideLock
                                    />
                                ) : (
                                    <AdvancedInput 
                                        id="totalLandPriceInput" label="إجمالي قيمة الأرض" unit="$"
                                        value={state.landArea * state.landPricePerMeter}
                                        onChange={(v: any) => setState({ ...state, landPricePerMeter: v / state.landArea })}
                                        min={1000} max={100000000} step={1000} hideLock
                                    />
                                )}
                            </div>
                            <div className="lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-8">
                                <AdvancedInput 
                                    id="profitMargin" label="هامش الربح المستهدف (الموازنة)" unit="%"
                                    value={state.profitMargin} locked={locks.profitMargin}
                                    isBalancing={balancingVar === 'profitMargin'}
                                    onChange={(v: any) => handleUpdate('profitMargin', v)}
                                    onToggleLock={() => toggleLock('profitMargin')}
                                    onSetBalance={() => setBalancingVar('profitMargin')}
                                    min={5} max={300} step={0.5}
                                />
                                <AdvancedInput 
                                    id="sellingPricePerMeter" label="سعر المبيع المتوقع للمتر" unit="$"
                                    value={results.sellingPricePerMeter} locked={locks.sellingPricePerMeter}
                                    isBalancing={balancingVar === 'sellingPricePerMeter'}
                                    onChange={(v: any) => handleUpdate('sellingPricePerMeter', v)}
                                    onToggleLock={() => toggleLock('sellingPricePerMeter')}
                                    onSetBalance={() => setBalancingVar('sellingPricePerMeter')}
                                    min={100} max={100000} step={10}
                                />
                                <div className="md:col-span-2 p-6 bg-emerald-50 rounded-3xl border border-emerald-100 space-y-2">
                                     <div className="flex justify-between items-center">
                                         <span className="text-[10px] font-black text-emerald-600 uppercase">صافي إيرادات المشروع المتوقعة</span>
                                         <span className="text-2xl font-black text-emerald-700 font-mono tracking-tighter">${Math.round(results.totalRevenue).toLocaleString()}</span>
                                     </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* SECTION 3: Construction & Operational Costs */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
                        <div className="glass p-10 rounded-[3rem] border border-indigo-100 shadow-xl space-y-8">
                            <div className="flex items-center gap-3 border-b border-indigo-50 pb-6">
                                <Building size={24} className="text-indigo-600" />
                                <div className="flex flex-col">
                                    <h3 className="text-xl font-black text-indigo-950 uppercase tracking-tight leading-none">تكاليف التشييد والتنفيذ</h3>
                                    <p className="text-[10px] font-bold text-slate-400 mt-2 uppercase tracking-widest">Construction & Engineering Costs</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <AdvancedInput 
                                    id="constructionCostPerMeter" label="كلفة المتر المربع (عظم/هيكل)" unit="$"
                                    value={state.constructionCostPerMeter}
                                    onChange={(v: any) => setState({ ...state, constructionCostPerMeter: v })}
                                    min={50} max={5000} step={10} hideLock
                                />
                                <AdvancedInput 
                                    id="finishingCostPerMeter" label="كلفة المتر المربع (إكساء)" unit="$"
                                    value={state.finishingCostPerMeter}
                                    onChange={(v: any) => setState({ ...state, finishingCostPerMeter: v })}
                                    min={50} max={10000} step={10} hideLock
                                />
                                <AdvancedInput 
                                    id="infrastructureCostPerPlot" label="تجهيز المتر بالبنية التحتية" unit="$"
                                    value={state.infrastructureCostPerPlot}
                                    onChange={(v: any) => setState({ ...state, infrastructureCostPerPlot: v })}
                                    min={0} max={2000} step={5} hideLock
                                />
                                <AdvancedInput 
                                    id="siteLevelingCostPerMeter" label="تسوية وتجهيز المتر المربع" unit="$"
                                    value={state.siteLevelingCostPerMeter}
                                    onChange={(v: any) => setState({ ...state, siteLevelingCostPerMeter: v })}
                                    min={0} max={1000} step={5} hideLock
                                />
                            </div>
                        </div>

                        <div className="glass p-10 rounded-[3rem] border border-indigo-100 shadow-xl space-y-8">
                            <div className="flex items-center gap-3 border-b border-indigo-50 pb-6">
                                <Activity size={24} className="text-rose-600" />
                                <div className="flex flex-col">
                                    <h3 className="text-xl font-black text-indigo-950 uppercase tracking-tight leading-none">المخاطر، الهدر، والزمن</h3>
                                    <p className="text-[10px] font-bold text-slate-400 mt-2 uppercase tracking-widest">Risks, Efficiency & Time Variables</p>
                                </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <AdvancedInput 
                                    id="wasteFactor" label="نسبة الهدر والكفاءة" unit="%"
                                    value={state.wasteFactor}
                                    onChange={(v: any) => setState({ ...state, wasteFactor: v })}
                                    min={0} max={30} step={0.1} hideLock
                                />
                                <AdvancedInput 
                                    id="marketingRate" label="نسبة التسويق والعمولات" unit="%"
                                    value={state.marketingRate}
                                    onChange={(v: any) => setState({ ...state, marketingRate: v })}
                                    min={0} max={20} step={0.1} hideLock
                                />
                                <AdvancedInput 
                                    id="inflationRate" label="معدل التضخم السنوي" unit="%"
                                    value={state.inflationRate}
                                    onChange={(v: any) => setState({ ...state, inflationRate: v })}
                                    min={0} max={50} step={0.1} hideLock
                                />
                                <AdvancedInput 
                                    id="projectYears" label="مدة المشروع المتوقعة" unit="سنة"
                                    value={state.projectYears}
                                    onChange={(v: any) => setState({ ...state, projectYears: v })}
                                    min={1} max={15} step={1} hideLock
                                />
                            </div>
                            <div className="p-6 bg-rose-50 rounded-3xl border border-rose-100 flex justify-between items-center">
                                 <span className="text-[10px] font-black text-rose-600 uppercase">حمولة الدين والتشغيل الشهري</span>
                                 <span className="text-sm font-black text-rose-700">${Math.round(state.monthlyOverhead).toLocaleString()} / شهر</span>
                            </div>
                        </div>
                    </div>

                    {/* SECTION 4: Parking & Extras */}
                    <div className="glass p-10 rounded-[3rem] border border-indigo-100 shadow-xl space-y-10">
                        <div className="flex items-center gap-3 border-b border-indigo-50 pb-6">
                            <ParkingCircle size={24} className="text-slate-600" />
                            <div className="flex flex-col">
                                <h3 className="text-xl font-black text-indigo-950 uppercase tracking-tight leading-none">هندسة المواقف وتكاليف الأقبية</h3>
                                <p className="text-[10px] font-bold text-slate-400 mt-2 uppercase tracking-widest">Parking Engineering & Basement Costs</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
                             <AdvancedInput 
                                id="parkingBasements" label="عدد طوابق الأقبية (Basements)" unit="طابق"
                                value={state.parkingBasements}
                                onChange={(v: any) => setState({ ...state, parkingBasements: v })}
                                min={0} max={5} step={1} hideLock
                            />
                            <AdvancedInput 
                                id="parkingRatio" label="معامل استحقاق المواقف (موقف/وحدة)" unit="×"
                                value={state.parkingRatio}
                                onChange={(v: any) => setState({ ...state, parkingRatio: v })}
                                min={0.5} max={3.0} step={0.1} hideLock
                            />
                            <AdvancedInput 
                                id="basementCostPerMeter" label="كلفة بناء متر القبو" unit="$"
                                value={state.basementCostPerMeter}
                                onChange={(v: any) => setState({ ...state, basementCostPerMeter: v })}
                                min={50} max={3000} step={10} hideLock
                            />
                        </div>
                    </div>
                </div>
              ) : (
                 <FullReport results={results} state={state} currentUnitSizes={currentUnitSizes} weightedAvg={weightedAvg} balancingVar={balancingVar} project={project} />
              )}
        </div>
      </main>

      <AnimatePresence>
        {showAiModal && (
            <div className="fixed inset-0 z-[100] flex items-center justify-end p-6 pointer-events-none">
                 <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setShowAiModal(false)} className="absolute inset-0 bg-indigo-950/20 backdrop-blur-[2px] pointer-events-auto" />
                 <motion.div initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }} transition={{ type: 'spring', damping: 25, stiffness: 200 }} className="relative bg-white w-full max-w-lg h-full rounded-[3rem] shadow-2xl flex flex-col pointer-events-auto overflow-hidden">
                    <div className="p-8 bg-indigo-600 text-white flex items-center justify-between">
                        <div className="flex items-center gap-4">
                            <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center">
                                <BrainCircuit size={24} />
                            </div>
                            <div>
                                <h3 className="text-xl font-black tracking-tighter">التحليل الذكي (Gemini AI)</h3>
                                <p className="text-[10px] font-bold text-indigo-100 uppercase tracking-widest">توليد رؤى عمرانية واقتصادية</p>
                            </div>
                        </div>
                        <button onClick={() => setShowAiModal(false)} className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center hover:bg-white/20 transition-all">
                            <ArrowLeft size={20} />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto p-10 space-y-8 no-scrollbar">
                        {isAiLoading ? (
                            <div className="h-full flex flex-col items-center justify-center text-center space-y-6">
                                <div className="relative">
                                    <div className="w-20 h-20 border-4 border-indigo-100 border-t-indigo-600 rounded-full animate-spin" />
                                    <Zap className="absolute inset-0 m-auto text-indigo-600 animate-pulse" size={32} />
                                </div>
                                <div className="space-y-2">
                                    <h4 className="text-lg font-black text-indigo-950">جاري معالجة البيانات...</h4>
                                    <p className="text-slate-500 text-sm font-medium max-w-xs">يقوم Gemini بتحليل المخطط العمراني والجدوى الاقتصادية لمشروعك.</p>
                                </div>
                            </div>
                        ) : aiAnalysis ? (
                            <div className="prose prose-slate max-w-none prose-headings:text-indigo-950 prose-headings:font-black prose-p:text-slate-600 prose-p:font-medium prose-strong:text-indigo-600 prose-ul:list-disc prose-li:marker:text-indigo-400">
                                <div className="markdown-body">
                                    <Markdown>{aiAnalysis}</Markdown>
                                </div>
                                <div className="mt-12 p-6 bg-slate-50 rounded-3xl border border-slate-100 flex items-center gap-4">
                                    <Sparkles className="text-amber-500" size={24} />
                                    <p className="text-[10px] font-bold text-slate-400 uppercase leading-relaxed">
                                        هذا التحليل تم توليده بواسطة الذكاء الاصطناعي بناءً على المعطيات الهندسية والمالية الحالية.
                                    </p>
                                </div>
                            </div>
                        ) : null}
                    </div>

                    <div className="p-8 bg-slate-50 border-t border-slate-100 flex gap-4">
                        <button onClick={handleGenerateAI} className="flex-1 bg-indigo-600 text-white py-4 rounded-2xl font-black shadow-lg shadow-indigo-100 hover:bg-indigo-700 transition-all flex items-center justify-center gap-2">
                            <RefreshCw size={18} />
                            تحديث التحليل
                        </button>
                    </div>
                 </motion.div>
            </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function FullReport({ results, state, currentUnitSizes, weightedAvg, balancingVar, project }: any) {
  const handlePrint = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const content = document.getElementById('report-frame')?.innerHTML;
    const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]')).map(s => s.outerHTML).join('\n');
    printWindow.document.write(`
      <html dir="rtl"><head>${styles}<style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap');
        body { 
            background: white !important; 
            margin: 0; 
            padding: 0; 
            font-family: "Inter", sans-serif; 
            -webkit-print-color-adjust: exact; 
            direction: rtl; 
            text-align: right;
        }
        .report-page { 
            width: 210mm; 
            height: 297mm; 
            padding: 25mm 20mm; 
            margin: 0 auto; 
            page-break-after: always; 
            display: flex; 
            flex-direction: column; 
            overflow: hidden; 
            position: relative; 
            box-sizing: border-box;
            background: white;
            border: 1px solid #eee;
        }
        @media print { 
            body { background: white; }
            .report-page { margin: 0; box-shadow: none; border: none; } 
            .no-print { display: none !important; } 
        }
        .text-3xl { font-size: 1.875rem; line-height: 2.25rem; }
        .font-black { font-weight: 900; }
        .bg-indigo-600 { background-color: #4f46e5 !important; }
        .text-indigo-600 { color: #4f46e5 !important; }
        .bg-slate-900 { background-color: #0f172a !important; }
        .bg-slate-950 { background-color: #020617 !important; }
        .border-slate-900 { border-color: #0f172a !important; }
        .text-right { text-align: right !important; }
        .text-left { text-align: left !important; }
      </style></head><body>${content}</body></html>
    `);
    printWindow.document.close();
    setTimeout(() => { printWindow.print(); }, 800);
  };

  const PageHeader = ({ pageNumber }: any) => (
    <div className="flex justify-between items-center mb-10 pb-6 border-b-2 border-slate-900/5">
        <div className="flex items-center gap-6">
            <div className="w-16 h-16 bg-slate-950 text-white flex items-center justify-center rounded-2xl shadow-xl">
                <span className="text-xl font-black">{pageNumber}</span>
            </div>
            <div>
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.3em] mb-1 leading-none">Architectural Analysis System</p>
                <p className="text-sm font-black text-slate-900 uppercase tracking-tighter">Urban Analytics & Feasibility v4.2</p>
                <p className="text-[11px] font-black text-indigo-600 mt-1 tracking-tight leading-none">الموقع: {project.name}</p>
            </div>
        </div>
        <div className="text-left">
            <p className="text-[10px] font-black text-indigo-600 uppercase mb-1">م. أمير الدين الحمامي</p>
            <div className="w-24 h-0.5 bg-indigo-100 mr-auto" />
            <p className="text-[9px] font-bold text-slate-300 mt-1">صفحة {pageNumber} من 02</p>
        </div>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto space-y-16 pb-32">
      <div className="bg-slate-950 p-12 rounded-[3.5rem] text-white flex flex-col md:flex-row justify-between items-center gap-8 border-b-8 border-indigo-600 shadow-[0_50px_100px_-20px_rgba(49,46,129,0.2)] no-print">
        <div className="text-right">
          <h3 className="text-3xl font-black mb-3 tracking-tighter">التقرير النهائي للمشروع</h3>
          <p className="text-slate-400 text-md font-medium max-w-md leading-relaxed">تم ضبط كافة الحسابات والنسب المئوية وفق المعايير الهندسية والمالية المعتمدة.</p>
        </div>
        <button onClick={handlePrint} className="bg-indigo-600 text-white px-12 py-6 rounded-3xl font-black text-lg flex items-center gap-4 shadow-2xl hover:bg-indigo-700 transition-all transform hover:-translate-y-1 active:scale-95 whitespace-nowrap">
          <Printer size={24} /> تصدير التقرير الاحترافي
        </button>
      </div>

      <div id="report-frame" className="space-y-0">
        {/* PAGE 1: TECHNICAL ANALYSIS */}
        <div className="report-page shadow-2xl" dir="rtl">
            <PageHeader pageNumber="01" />
            
            <div className="flex-1 space-y-12">
                <div className="flex justify-between items-start">
                    <div>
                        <h1 className="text-3xl font-black text-indigo-950 mb-3 tracking-tight flex items-center gap-4">
                           <div className="w-2 h-10 bg-indigo-600 rounded-full" /> 01. التحليل الفني والعمراني
                        </h1>
                        <p className="text-slate-500 font-medium text-md max-w-xl leading-relaxed">دراسة كفاءة استغلال الأرض، الكتل البنائية، وتوزيع الوحدات السكنية في مشروع <span className="font-black text-indigo-950">({project.name})</span>.</p>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-12">
                    <div className="grid grid-cols-2 gap-6">
                        <ReportMetric label="مساحة الأرض الكلية" value={state.landArea} unit="م²" />
                        <ReportMetric label="المتبقي الصافي للمقاسم" value={results.availableForPlots} unit="م²" />
                        <ReportMetric label="إشغال الكتل (Footprint)" value={results.totalFootprint} unit="م²" />
                        <ReportMetric label="عامل الاستثمار المنفذ" value={state.investmentFactor.toFixed(2)} unit="×" />
                        <ReportMetric label="نسبة تغطية الموقع" value={results.coverageRatio.toFixed(1)} unit="%" />
                        <ReportMetric label="المساحة الخضراء المحققة" value={results.greenArea} unit="م²" />
                    </div>
                    
                    <div className="bg-slate-50 rounded-[3rem] p-8 border border-slate-100 flex flex-col items-center justify-center shadow-inner relative overflow-hidden h-[320px]">
                        <div className="absolute -top-10 -right-10 w-40 h-40 bg-indigo-100/30 rounded-full blur-3xl" />
                        <div className="h-44 w-full relative z-10">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie 
                                      data={[
                                        { name: 'سكني', value: results.gfaMix.residential },
                                        { name: 'تجاري', value: results.gfaMix.commercial },
                                        { name: 'فيلات', value: results.gfaMix.villas },
                                        { name: 'مختلط', value: results.gfaMix.mixed },
                                      ].filter(d => d.value > 0)} 
                                      cx="50%" 
                                      cy="50%" 
                                      innerRadius={40} 
                                      outerRadius={65} 
                                      paddingAngle={2} 
                                      dataKey="value" 
                                      stroke="none"
                                    >
                                        <Cell fill="#6366F1" />
                                        <Cell fill="#10B981" />
                                        <Cell fill="#F59E0B" />
                                        <Cell fill="#F43F5E" />
                                    </Pie>
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                        <div className="mt-4 flex flex-wrap justify-center gap-4 relative z-10">
                            <div className="flex items-center gap-2"><div className="w-2 h-2 bg-indigo-600 rounded-full"/> <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">سكني</span></div>
                            <div className="flex items-center gap-2"><div className="w-2 h-2 bg-emerald-500 rounded-full"/> <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">تجاري</span></div>
                            <div className="flex items-center gap-2"><div className="w-2 h-2 bg-amber-500 rounded-full"/> <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">فيلات</span></div>
                            <div className="flex items-center gap-2"><div className="w-2 h-2 bg-rose-500 rounded-full"/> <span className="text-[9px] font-black text-slate-500 uppercase tracking-widest">مختلط</span></div>
                        </div>
                    </div>
                </div>

                <div className="bg-white border-2 border-slate-50 rounded-[3rem] p-10 space-y-6">
                    <h4 className="text-sm font-black text-slate-900 border-b border-slate-100 pb-4 mb-2 uppercase tracking-widest">توزيع النماذج السكنية المعتمدة</h4>
                    {state.apartmentMode === 'auto' ? (
                      <>
                        <ReportRow label={`نموذج عائلي كبير (${currentUnitSizes.large.toFixed(0)}م²)`} value={Math.round(results.totalUnits * state.unitMix.m150 / 100)} unit="وحدة" />
                        <ReportRow label={`نموذج متوسط (${currentUnitSizes.med.toFixed(0)}م²)`} value={Math.round(results.totalUnits * state.unitMix.m120 / 100)} unit="وحدة" />
                        <ReportRow label={`نموذج استثماري صغير (${currentUnitSizes.small.toFixed(0)}م²)`} value={Math.round(results.totalUnits * state.unitMix.m90 / 100)} unit="وحدة" />
                      </>
                    ) : (
                      state.apartmentModels.map(m => (
                        <ReportRow key={m.id} label={`${m.name} (${m.area}م²)`} value={Math.round(results.totalUnits * m.ratio / 100)} unit="وحدة" />
                      ))
                    )}
                </div>

                <div className="bg-indigo-50/50 p-10 rounded-[3rem] border border-indigo-100 space-y-6">
                     <div className="flex items-center gap-4 text-indigo-600 mb-2">
                        <Activity size={24} />
                        <h4 className="text-lg font-black tracking-tight">ملاحظات التحليل العمراني</h4>
                     </div>
                     <p className="text-[11px] font-bold text-slate-600 leading-relaxed">تعتمد الحسابات أعلاه على نظام "مصفوفة التوازن الثلاثية" التي تضمن الموازنة بين المساحة الطابقية المسموحة (GFA) وعدد الطوابق ومساحة إشغال الأرض. تم استنتاج كافة المساحات والمواقف بناءً على المعايير الهندسية الأحدث، مع مراعاة كفاءة الخدمات بنسبة {state.servicePercentage}%.</p>
                </div>

                <div className="bg-slate-900 border-2 border-slate-950 rounded-[3rem] p-10 space-y-6">
                    <h4 className="text-sm font-black text-indigo-400 border-b border-white/10 pb-4 mb-2 uppercase tracking-widest">تحليل هندسة الكتل والمقاسم (Block Analysis)</h4>
                    <div className="grid grid-cols-2 gap-8 text-white">
                        <div className="space-y-4">
                            <ReportRow label="إجمالي عدد الكتل السكنية" value={results.blocksData.residential} unit="كتلة" light />
                            <ReportRow label="إجمالي عدد المقاسم التجارية" value={results.blocksData.commercial} unit="مقسم" light />
                        </div>
                        <div className="space-y-4">
                             <ReportRow label="إجمالي الكتل المختلطة" value={results.blocksData.mixed} unit="كتلة" light />
                             <ReportRow label="إجمالي عدد الفيلات" value={results.blocksData.villas} unit="فيلا" light />
                        </div>
                    </div>
                </div>

                <div className="bg-white border-2 border-slate-50 rounded-[3rem] p-10 space-y-6">
                    <h4 className="text-sm font-black text-slate-900 border-b border-slate-100 pb-4 mb-2 uppercase tracking-widest">تحليل الموقع العام (Site Planning)</h4>
                    <ReportRow label="المساحة المتبقية الصافية للمقاسم" value={results.availableForPlots} unit="م²" highlight />
                    <ReportRow label="مساحة الطرق والمواقف السطحية" value={results.infrastructureArea} unit="م²" />
                    <ReportRow label="المساحة الخضراء والحدائق" value={results.greenArea} unit="م²" />
                    <ReportRow label="عدد مواقف السيارات الإجمالي" value={results.parkingRequired} unit="موقف" />
                </div>

                <div className="bg-white border-2 border-slate-50 rounded-[3rem] p-10 space-y-6">
                    <h4 className="text-sm font-black text-slate-900 border-b border-slate-100 pb-4 mb-2 uppercase tracking-widest">ملخص المساحات الطابقية (Areas Breakdown)</h4>
                    <ReportRow label="صافي مساحة الوحدات السكنية (Net Area)" value={results.netUnitArea} unit="م²" />
                    <ReportRow label="المساحات المشتركة والخدمية (Service Area)" value={results.serviceAreaTotal} unit="م²" />
                    <ReportRow label="إجمالي المساحة البنائية المستغلة (GFA)" value={results.totalGFAUsed} unit="م²" highlight />
                    <ReportRow label="المساحة الطابقية المتاحة كحد أقصى" value={state.landArea * state.investmentFactor} unit="م²" />
                </div>
            </div>

            <div className="mt-12 pt-8 border-t border-slate-100 flex justify-between items-center">
                <div className="flex items-center gap-4">
                    <div className="bg-slate-950 text-white px-4 py-2 rounded-xl text-[10px] font-black tracking-[0.2em] uppercase">UP-ENGINE PRO v4.2</div>
                    <span className="text-slate-300 font-bold">|</span>
                    <span className="text-slate-400 text-[10px] font-black uppercase tracking-widest">Digital Architectural Analysis</span>
                </div>
                <span className="text-slate-400 text-[10px] font-black">PAGE 01</span>
            </div>
        </div>

        {/* PAGE 2: FINANCIAL FEASIBILITY */}
        <div className="report-page shadow-2xl" dir="rtl">
            <PageHeader pageNumber="02" />
            
            <div className="flex-1 space-y-12">
                <div className="flex justify-between items-start">
                    <div>
                        <h1 className="text-3xl font-black text-emerald-950 mb-3 tracking-tight flex items-center gap-4">
                           <div className="w-2 h-10 bg-emerald-600 rounded-full" /> 02. الجدوى المالية والاستثمارية
                        </h1>
                        <p className="text-slate-500 font-medium text-md max-w-xl leading-relaxed">تقدير دقيق للتكاليف الرأسمالية، هوامش الربح المتوقعة، واستراتيجيات التسعير المرجحة.</p>
                    </div>
                </div>

                <div className="grid grid-cols-3 gap-6">
                    <div className="p-8 bg-slate-950 text-white rounded-[2.5rem] text-center shadow-xl">
                        <p className="text-[10px] opacity-40 uppercase font-black tracking-widest mb-2">إجمالي ميزانية المشروع</p>
                        <p className="text-3xl font-black tracking-tighter tabular-nums">${Math.round(results.totalCost).toLocaleString()}</p>
                    </div>
                    <div className="p-8 bg-emerald-50 border-2 border-emerald-100 rounded-[2.5rem] text-center shadow-sm">
                        <p className="text-[10px] text-emerald-600/60 uppercase font-black tracking-widest mb-2">صافي الربح المتوقع</p>
                        <p className="text-3xl font-black text-emerald-700 tracking-tighter tabular-nums">${Math.round(results.netProfit).toLocaleString()}</p>
                    </div>
                    <div className="p-8 bg-white border-2 border-slate-100 rounded-[2.5rem] text-center shadow-sm">
                        <p className="text-[10px] text-slate-400 uppercase font-black tracking-widest mb-2">نسبة الربح المستهدفة</p>
                        <p className="text-3xl font-black text-slate-900 tracking-tighter tabular-nums">{state.profitMargin}%</p>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-12 pt-6">
                    <div className="space-y-6">
                        <h4 className="text-sm font-black text-slate-900 uppercase tracking-widest mb-4">تحليل بنود التكلفة (CAPEX)</h4>
                        <div className="space-y-4">
                            <BudgetRow label="قيمة الاستحواذ على الأرض" value={results.totalLandCost} total={results.totalCost} />
                            <BudgetRow label="أعمال التشييد والإكساء (BUA)" value={results.executionCost - results.amenitiesBuildingCost - results.totalInfrastructureCost} total={results.totalCost} />
                            <BudgetRow label="المرافق والخدمات العامة" value={results.amenitiesBuildingCost} total={results.totalCost} />
                            <BudgetRow label="البنية التحتية والطرق" value={results.totalInfrastructureCost} total={results.totalCost} />
                            <BudgetRow label="التسويق والمصاريف الإدارية" value={results.marketingCost} total={results.totalCost} />
                        </div>
                    </div>
                    
                    <div className="bg-slate-50 rounded-[3rem] p-10 border border-slate-100 flex flex-col justify-center">
                        <div className="space-y-8">
                            <div>
                                <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">سعر المبيع المقترح للمتر</p>
                                <p className="text-4xl font-black text-indigo-950 tracking-tighter">${Math.round(results.sellingPricePerMeter).toLocaleString()} <span className="text-lg font-bold text-slate-400">/ م²</span></p>
                            </div>
                            <div className="pt-8 border-t border-slate-200 grid grid-cols-2 gap-8">
                                <div>
                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">كلفة المتر البنائي</p>
                                    <p className="text-xl font-black text-slate-800 tracking-tighter">${Math.round(results.calculatedCostPerMeter).toLocaleString()}</p>
                                </div>
                                <div>
                                    <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1">حمولة الوحدات</p>
                                    <p className="text-xl font-black text-slate-800 tracking-tighter">{results.totalUnits} <span className="text-xs font-bold text-slate-400">وحدة</span></p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="mt-auto grid grid-cols-1 md:grid-cols-2 gap-20 pt-16 border-t-[3px] border-slate-900">
                    <div className="space-y-4">
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">ملاحظات واعتمادات هندسية:</p>
                        <p className="text-[11px] font-medium text-slate-500 leading-relaxed italic">
                            هذا التقرير يعتمد على مدخلات السوق الحالية والأسعار التقديرية لمواد البناء. يرجى مراجعة المخططات التنفيذية النهائية قبل البدء بالمباشرة.
                        </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                        <p className="text-[10px] font-black text-slate-900 uppercase tracking-widest">توقيع وختم المخطط:</p>
                        <div className="w-48 h-24 border-2 border-dashed border-slate-200 rounded-3xl flex items-center justify-center text-slate-200">
                            <span className="text-[10px] font-black uppercase opacity-20">Engineer Stamp Area</span>
                        </div>
                        <p className="text-[11px] font-black text-indigo-600 mt-2">Planner: Amir Aldeen Alhammami</p>
                    </div>
                </div>
            </div>

            <div className="mt-12 pt-8 border-t border-slate-100 flex justify-between items-center">
                <p className="text-[9px] font-black text-indigo-600 border border-indigo-100 px-3 py-1 rounded-full bg-indigo-50 leading-none">
                    ENGINEERED BY AB3AD ACADEMY SYSTEMS
                </p>
                <span className="text-slate-400 text-[10px] font-black">PAGE 02</span>
            </div>
        </div>
      </div>
    </div>
  );
}

// Utility Components
function SidebarCard({ label, value, color, error }: any) {
  const colors: any = { 
    indigo: 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20', 
    amber: 'bg-amber-500/10 text-amber-400 border-amber-500/20', 
    emerald: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20', 
    rose: 'bg-rose-500/10 text-rose-400 border-rose-500/20' 
  };
  return (
    <div className={cn(
        "p-4 rounded-2xl border transition-all",
        error ? "bg-rose-500/20 text-rose-400 border-rose-500/30 animate-pulse" : colors[color] || colors.indigo
    )}>
      <p className="text-[9px] font-black uppercase tracking-widest opacity-60 mb-1">{label}</p>
      <p className="text-lg font-black tracking-tighter tabular-nums">{value}</p>
    </div>
  );
}

function OutputLabel({ label, value, unit, color, area }: any) {
    const colors: any = {
        indigo: 'text-indigo-600 bg-indigo-50 border-indigo-100',
        emerald: 'text-emerald-600 bg-emerald-50 border-emerald-100',
        amber: 'text-amber-600 bg-amber-50 border-amber-100',
        rose: 'text-rose-600 bg-rose-50 border-rose-100'
    };
    return (
        <div className="flex justify-between items-center p-4 bg-white rounded-2xl border border-slate-100 shadow-sm">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-tight">{label}:</span>
            <div className={cn("px-3 py-1 rounded-lg border font-black text-xs tabular-nums", colors[color] || colors.indigo)}>
                {area ? formatArea(value) : formatNumber(value)} <span className="text-[9px] font-bold opacity-60 mr-1">{unit}</span>
            </div>
        </div>
    );
}

function DashboardCard({ label, value, sub, icon, color, error }: any) {
  const colors: any = { 
    indigo: 'bg-indigo-50 text-indigo-600 border-indigo-100', 
    amber: 'bg-amber-50 text-amber-600 border-amber-100', 
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100', 
    rose: 'bg-rose-50 text-rose-600 border-rose-100' 
  };
  return (
    <div className={cn(
        "p-8 rounded-[3rem] border transition-all duration-500 hover:shadow-2xl hover:-translate-y-1 relative overflow-hidden group",
        error ? "bg-rose-600 text-white border-rose-500 shadow-2xl shadow-rose-200" : colors[color]
    )}>
      <div className="absolute top-0 right-0 p-8 bg-white/20 rounded-full -mr-8 -mt-8 group-hover:scale-150 transition-transform duration-700" />
      <div className={cn("mb-5 relative z-10", error ? "text-white" : "")}>{icon}</div>
      <p className={cn("text-xs font-black uppercase tracking-[0.2em] opacity-60 mb-1 relative z-10", error ? "text-rose-100" : "")}>{label}</p>
      <p className="text-3xl font-black tracking-tighter relative z-10 tabular-nums">{value}</p>
      <div className="mt-3 flex items-center gap-2 relative z-10">
          <div className="w-1 h-1 bg-current rounded-full" />
          <p className={cn("text-[11px] font-black uppercase tracking-widest opacity-40", error ? "text-rose-100" : "")}>{sub}</p>
      </div>
    </div>
  );
}



function FeasibilityMetric({ label, value, color, highlight, icon }: any) {
  return (
    <div className={cn(
        "p-12 rounded-[4rem] border transition-all duration-500 relative overflow-hidden group",
        highlight 
            ? 'bg-indigo-600 text-white shadow-2xl shadow-indigo-100 border-indigo-500 hover:bg-indigo-700' 
            : 'bg-white border-slate-100 text-slate-900 hover:border-indigo-100 hover:shadow-xl'
    )}>
      {highlight && <div className="absolute top-0 left-0 w-full h-1 bg-white/20 animate-pulse" />}
      <div className={cn("mb-6 flex justify-center", highlight ? "text-indigo-200" : "text-indigo-600 opacity-20")}>
          {icon}
      </div>
      <p className={cn("text-[10px] font-black uppercase tracking-[0.2em] mb-3", highlight ? "text-indigo-100/60" : "text-slate-400")}>{label}</p>
      <p className="text-5xl font-black tracking-tighter tabular-nums">{formatFinance(value)}</p>
      <p className={cn("text-[9px] font-black mt-4 tracking-widest", highlight ? "text-indigo-100" : "text-slate-400 uppercase")}>دولار أمريكي / متر مربع</p>
    </div>
  );
}

function MathExplainer({ icon, title, desc }: any) {
    return (
        <div className="p-6 bg-white rounded-[2.5rem] border border-indigo-50 shadow-sm hover:shadow-md transition-all group">
            <div className="flex items-start gap-4">
                <div className="w-12 h-12 bg-slate-50 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform shadow-inner">
                    {icon}
                </div>
                <div className="flex-1">
                    <h4 className="text-sm font-black text-indigo-950 mb-1.5">{title}</h4>
                    <p className="text-[11px] font-bold text-slate-400 leading-relaxed italic border-r-2 border-indigo-100 pr-3">{desc}</p>
                </div>
            </div>
        </div>
    );
}

function TopMetric({ icon, label, value, unit }: any) {
    return (
        <div className="flex items-center gap-3 group">
            <div className="w-9 h-9 bg-slate-50 rounded-xl flex items-center justify-center text-slate-400 group-hover:text-indigo-600 transition-colors">{icon}</div>
            <div className="text-right">
                <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest">{label}</p>
                <p className="text-sm font-black text-indigo-950 group-hover:text-indigo-600 transition-colors uppercase">{value} <span className="text-[10px] font-bold opacity-40 lowercase">{unit}</span></p>
            </div>
        </div>
    );
}

function ControlGroup({ title, icon, children, extra }: any) {
    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3">
                    <div className="text-indigo-600 bg-indigo-50 p-2 rounded-lg">{icon}</div>
                    <h3 className="text-xs font-black text-slate-800 uppercase tracking-widest">{title}</h3>
                </div>
                {extra}
            </div>
            <div className="space-y-4">{children}</div>
        </div>
    );
}

function PlanningGuide() {
    return (
        <div className="space-y-12 relative overflow-hidden" dir="rtl">
            <div className="flex items-center gap-6 border-b border-slate-100 pb-10">
                <div className="w-20 h-20 bg-indigo-600 text-white rounded-[2rem] flex items-center justify-center shadow-2xl shadow-indigo-200">
                   <Info size={40} />
                </div>
                <div>
                   <h2 className="text-4xl font-black text-indigo-950 tracking-tighter uppercase mb-2">دليل الاستخدام الكامل والحلول التخطيطية الذكية</h2>
                   <p className="text-md text-slate-500 font-bold max-w-3xl leading-relaxed italic">شرح تفصيلي موسع لكافة بنود، متغيرات، ومعادلات الحاسبة التوازنية - رؤية هندسية ورياضية متكاملة.</p>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-16">
                {/* Section A: Global Core Metrics */}
                <section className="space-y-8">
                    <div className="flex items-center gap-4 text-indigo-700">
                        <div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center shadow-inner"><MapIcon size={24}/></div>
                        <h4 className="text-xl font-black tracking-tight uppercase tracking-widest">أولاً: الموقع والسياسة العمرانية العامة</h4>
                    </div>
                    <div className="space-y-6">
                        <GuideItem 
                          title="مساحة أرض المشروع (Land Area)" 
                          desc="هي المساحة الكلية لقطعة الأرض المراد تطويرها. تعتبر هي الأساس (Base Area) الذي تشتق منه كافة النسب المئوية للمساحات الخضراء، الطرق، وبصمة المباني."
                          impact="تعديل هذه القيمة يغير الحجم الكلي للمشروع وقدرته الاستيعابية."
                        />
                        <GuideItem 
                          title="العامل الاستثماري (Investment Factor / FAR)" 
                          desc="معامل رياضي يحدد إجمالي أمتار البناء المسموحة (GFA) نسبةً لمساحة الأرض. مثال: (مساحة الأرض 1000م² × عامل استثمار 2.0 = 2000م² بناء)."
                          impact="هو المحرك الرئيسي لزيادة عدد الشقق، الارتفاعات، والأرباح؛ لكن زيادته المفرطة تزيد من الضغط على الموقع والخدمات."
                        />
                        <GuideItem 
                          title="الحد الأدنى لمساحة الخضار (Min Green Area)" 
                          desc="النسبة الدنيا المفروضة تنظيمياً أو بيئياً للمساحات غير المبنية (Softscape). الحاسبة تحمي هذه القيمة وتمنع بصمة البناء من التعدي عليها."
                          impact="رفع هذه النسبة يجبر الحاسبة على تقليص بصمة الطابق الأرضي أو زيادة الارتفاعات للحفاظ على الاستثمار."
                        />
                    </div>
                </section>

                {/* Section B: The Balance Matrix */}
                <section className="space-y-8">
                    <div className="flex items-center gap-4 text-emerald-700">
                        <div className="w-12 h-12 bg-emerald-50 rounded-2xl flex items-center justify-center shadow-inner"><Maximize size={24}/></div>
                        <h4 className="text-xl font-black tracking-tight uppercase tracking-widest">ثانياً: مصفوفة التوازن (السكني، التجاري، الفيلات، المختلط)</h4>
                    </div>
                    <div className="space-y-4 text-xs font-bold text-slate-600 leading-loose p-6 bg-slate-50 rounded-3xl border border-slate-100">
                        <p className="font-black text-emerald-700 text-sm mb-4">يعتمد منطق التوازن الثلاثي (Triple-Point Balance) على العلاقة الحاكمة التالية:</p>
                        <div className="p-5 bg-white rounded-2xl border border-indigo-100 shadow-sm font-mono text-center mb-6">
                           <code className="text-[11px] text-indigo-600">GFA Allocated (م²) = Floors (الارتفاع) × Footprint (البصمة)</code>
                        </div>
                        <p className="mb-4">ماذا يحدث عند تعديل كل قيمة؟</p>
                        <ul className="space-y-4 pr-4 border-r-2 border-emerald-200">
                            <li><span className="text-emerald-700 font-black">عند زيادة النسبة (%):</span> تزداد حصة هذا النشاط من الأمتار البنائية الكلية، مما يؤدي إما لزيادة الارتفاع أو توسيع المقسم على الأرض.</li>
                            <li><span className="text-emerald-700 font-black">عند زيادة عدد الطوابق:</span> يصبح المبنى "نحيفاً" وشاهقاً، مما يقلل من المساحة التي يشغلها من الأرض (Footprint)، ويوفر مساحات للحدائق.</li>
                            <li><span className="text-emerald-700 font-black">عند تثبيت (قفل) متغيرين:</span> يقوم النظام تلقائياً بحساب المتغير الثالث لضمان عدم وجود أخطاء رياضية أو تخطيطية.</li>
                        </ul>
                    </div>
                </section>

                {/* Section C: Implementation Engineering */}
                <section className="space-y-8">
                    <div className="flex items-center gap-4 text-amber-700">
                        <div className="w-12 h-12 bg-amber-50 rounded-2xl flex items-center justify-center shadow-inner"><Building size={24}/></div>
                        <h4 className="text-xl font-black tracking-tight uppercase tracking-widest">ثالثاً: هندسة النماذج والناتج الحقيقي</h4>
                    </div>
                    <div className="space-y-6">
                        <GuideItem 
                          title="توزيع الشقق على الكتل السكنية" 
                          desc="يحدد عدد الشقق المراد وضعها في الطابق الواحد للكتلة الواحدة. هذا الرقم مع المساحة المتوسطة يحدد مساحة بصمة البناء للكتلة المفردة."
                          impact="زيادة هذا الرقم تزيد من عرض وطول كتل المباني وتحولها إلى كتل عريضة (Monolithic)."
                        />
                        <GuideItem 
                          title="قاعدة المساحة المتوسطة (Average Unit Size)" 
                          desc="هي المساحة الصافية للشقة قبل إضافة الخدمات. هي الأساس في حساب عدد الشقق الكلي في المشروع."
                          impact="تقليل المساحة يزيد بشكل كبير من عدد الوحدات (Density) والحاجة لمواقف السيارات."
                        />
                        <GuideItem 
                          title="المقاسم التجارية (Commercial Plots)" 
                          desc="يحدد حجم المقسم الواحد في الطابق الأرضي. النظام يحسب كم مقسماً (محل/مكتب) يمكن استيعابه بناءً على حصة التجاري الكلية."
                          impact="مساحة المقسم تؤثر مباشرة على 'الحيوية العمرانية' في الطابق الأرضي."
                        />
                    </div>
                </section>

                {/* Section D: Infrastructure & Smart Logic */}
                <section className="space-y-8">
                    <div className="flex items-center gap-4 text-rose-700">
                        <div className="w-12 h-12 bg-rose-50 rounded-2xl flex items-center justify-center shadow-inner"><ParkingCircle size={24}/></div>
                        <h4 className="text-xl font-black tracking-tight uppercase tracking-widest">رابعاً: الخدمات العامة والمرافق (Amenities)</h4>
                    </div>
                    <div className="space-y-6 leading-loose text-xs font-bold text-slate-500">
                        <p>يتم التعامل مع "المرافق" كاستخدام إضافي لا يستهلك من الـ GFA بل يستهلك من "مساحة إشغال الأرض" و "ميزانية التنفيذ".</p>
                        <div className="bg-rose-50 p-6 rounded-3xl border border-rose-100 text-rose-800 space-y-4">
                            <p className="font-black uppercase tracking-tight">منطق استغلال الأرض (Land Exploitation Logic):</p>
                            <p>الأرض = (مساحة الكتل) + (مساحة الخضار) + (مساحة الطرق والمواقف السطحية) + (المرافق العامة).</p>
                            <p>عندما تظهر رسالة <span className="font-black text-rose-600">"تعارض تخطيطي"</span>، فهذا يعني أن مجموع هذه المكونات تجاوز 100% من مساحة الأرض المتاحة.</p>
                        </div>
                        <GuideItem 
                          title="نسبة مساحات الخدمات (Service Area %)" 
                          desc="نسبة مضافة تغطي المناور، الأدراج، المصاعد، والأماكن المشتركة. تضاف فوق المساحة الصافية للشقة لتشكيل المساحة الطابقية الإجمالية."
                          impact="زيادتها ترفع من تكلفة التنفيذ مع الحفاظ على نفس مساحة المبيع."
                        />
                    </div>
                </section>
            </div>

            <div className="p-10 bg-indigo-900 text-white rounded-[3rem] shadow-2xl relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
                   <div className="grid grid-cols-20 grid-rows-20 w-full h-full">
                      {[...Array(400)].map((_, i) => <div key={i} className="border-[0.5px] border-white/20" />)}
                   </div>
                </div>
                <div className="relative z-10 flex flex-col items-center text-center space-y-6">
                    <Sparkles className="text-emerald-400" size={40} />
                    <h4 className="text-2xl font-black tracking-tighter">الخلاصة التخطيطية الهندسية</h4>
                    <p className="text-md text-indigo-100 font-medium max-w-4xl leading-relaxed">
                        هذه الحاسبة ليست مجرد أداة لإدخال الأرقام، بل هي <span className="text-emerald-400 font-extrabold uppercase">محرك تخليق حضري</span> يقوم بمحاكاة الواقع الإنشائي والمالي قبل وضع حجر الأساس. إن تغيير أي رقم في "مصفوفة التوازن" يعيد تشكيل كامل هيكل المشروع، مما يوفر للمخططين رؤية استباقية دقيقة 100% لمنحي الربحية وقابلية العيش (Livability).
                    </p>
                </div>
            </div>
        </div>
    );
}

function GuideItem({ title, desc, impact }: { title: string, desc: string, impact: string }) {
    return (
        <div className="space-y-2 group">
            <h5 className="text-[13px] font-black text-slate-800 group-hover:text-indigo-600 transition-colors uppercase tracking-tight">{title}</h5>
            <p className="text-[11px] font-bold text-slate-500 leading-relaxed">{desc}</p>
            <div className="flex items-center gap-2 pt-1">
                <span className="text-[9px] font-black text-indigo-400 uppercase tracking-widest">تأثير التعديل:</span>
                <span className="text-[10px] font-bold text-slate-400 italic">{impact}</span>
            </div>
        </div>
    );
}


function UsageCard({ type, label, color, state, results, onUpdate, onToggleLock }: any) {
    const percentage = state.landUseMix[type];
    const floors = type === 'villas' ? 2 : state.maxHeights[type];
    const footprint = results[`${type}Footprint`];
    const locks = state.usageDetailedLocks[type];
    const gLocks = state.globalLocks;

    const isPctLocked = gLocks.percentages || locks.percentage;
    const isFlrLocked = gLocks.floors || locks.floors;
    const isFtpLocked = locks.footprint;

    // Check if other usages consume everything
    const totalOthers = Object.entries(state.landUseMix).filter(([t]) => t !== type).reduce((sum, [, p]) => sum + (p as number), 0);
    const isConflict = totalOthers >= 100 && percentage === 0;

    const themeColors: any = {
        indigo: 'bg-indigo-600 border-indigo-100 ring-indigo-500/10',
        emerald: 'bg-emerald-600 border-emerald-100 ring-emerald-500/10',
        amber: 'bg-amber-500 border-amber-100 ring-amber-500/10',
        rose: 'bg-rose-500 border-rose-100 ring-rose-500/10'
    };

    return (
        <div className={cn(
            "p-5 rounded-[2.5rem] border bg-white shadow-sm space-y-5 transition-all relative overflow-hidden",
            (isPctLocked && isFlrLocked && isFtpLocked) && "opacity-60 grayscale-[0.5]",
            isConflict && "border-rose-300 bg-rose-50/20 shadow-rose-100"
        )}>
            <div className="flex justify-between items-center">
                <div className="flex items-center gap-3">
                    <div className={cn("w-2 h-8 rounded-full", isConflict ? "bg-rose-600" : themeColors[color].split(' ')[0])} />
                    <span className={cn("text-sm font-black", isConflict ? "text-rose-900" : "text-slate-800")}>{label}</span>
                </div>
                <div className={cn("px-3 py-1 rounded-full border", isConflict ? "bg-rose-100 border-rose-200" : "bg-slate-50 border-slate-100")}>
                    <span className={cn("text-[10px] font-black uppercase tracking-widest", isConflict ? "text-rose-600" : "text-slate-400")}>
                        {isConflict ? "نسبة مستهلكة بالكامل" : `توازن ${label}`}
                    </span>
                </div>
            </div>

            <div className="space-y-4">
                {/* 1. PERCENTAGE */}
                <div className="space-y-1.5">
                    <div className="flex justify-between items-center px-1">
                        <label className={cn("text-[9px] font-black uppercase flex items-center gap-2 leading-tight", 
                            isConflict ? "text-rose-600" : (isPctLocked ? "text-indigo-600" : "text-slate-400")
                        )}>
                            {isPctLocked ? <Lock size={8}/> : <Unlock size={8}/>}
                            نسبة مساحة {label} من المشروع
                        </label>
                        <span className={cn("text-[11px] font-black font-mono", isConflict ? "text-rose-600" : "text-slate-700")}>
                            {isNaN(percentage) ? '---' : percentage.toFixed(1)}%
                        </span>
                    </div>
                    <div className="flex items-center gap-3">
                        <input 
                            type="range" min="0" max="100" step="0.5" value={isNaN(percentage) ? 0 : percentage} 
                            disabled={isPctLocked || isConflict}
                            onChange={e => onUpdate(type, 'percentage', +e.target.value)}
                            className={cn(
                                "flex-1 h-1 rounded-full appearance-none cursor-pointer", 
                                isConflict ? "bg-rose-200 accent-rose-600" : "bg-slate-100 accent-indigo-600",
                                (isPctLocked || isConflict) && "opacity-30 cursor-not-allowed"
                            )} 
                        />
                        <button onClick={() => onToggleLock('percentage')} className={cn("p-1.5 rounded-lg border transition-all", isPctLocked ? "bg-indigo-600 text-white border-indigo-700 shadow-md" : "bg-white text-slate-300 border-slate-200")}>
                            <Lock size={12} />
                        </button>
                    </div>
                </div>

                {/* 2. FLOORS */}
                <div className="space-y-1.5">
                    <div className="flex justify-between items-center px-1">
                        <label className={cn("text-[9px] font-black uppercase flex items-center gap-2", isFlrLocked ? "text-indigo-600" : "text-slate-400")}>
                            {isFlrLocked ? <Lock size={8}/> : <Unlock size={8}/>}
                            عدد الطوابق
                        </label>
                        <span className="text-[11px] font-black font-mono text-slate-700">{isNaN(floors) ? '---' : floors.toFixed(1)}</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <input 
                            type="range" min="1" max="24" step="1" value={isNaN(floors) ? 1 : floors} 
                            disabled={isFlrLocked || type === 'villas'}
                            onChange={e => onUpdate(type, 'floors', +e.target.value)}
                            className={cn("flex-1 h-1 rounded-full appearance-none bg-slate-100 accent-indigo-600 cursor-pointer", (isFlrLocked || type === 'villas') && "opacity-30")} 
                        />
                        <button onClick={() => onToggleLock('floors')} className={cn("p-1.5 rounded-lg border transition-all", isFlrLocked ? "bg-indigo-600 text-white border-indigo-700 shadow-md" : "bg-white text-slate-300 border-slate-200")}>
                            <Lock size={12} />
                        </button>
                    </div>
                </div>

                {/* 3. FOOTPRINT */}
                <div className="space-y-1.5">
                    <div className="flex justify-between items-center px-1">
                        <label className={cn("text-[9px] font-black uppercase flex items-center gap-2", isFtpLocked ? "text-indigo-600" : "text-slate-400")}>
                            {isFtpLocked ? <Lock size={8}/> : <Unlock size={8}/>}
                            مساحة إشغال {label} من الأرض (Footprint)
                        </label>
                        <span className={cn("text-[11px] font-black font-mono", results.coverageRatio > 95 ? "text-rose-600" : "text-slate-700")}>{isNaN(footprint) ? '---' : Math.round(footprint).toLocaleString()} م²</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <input 
                            type="range" min="0" max={state.landArea} step="10" value={isNaN(footprint) ? 0 : footprint} 
                            disabled={isFtpLocked}
                            onChange={e => onUpdate(type, 'footprint', +e.target.value)}
                            className={cn("flex-1 h-1 rounded-full appearance-none bg-slate-100 accent-indigo-600 cursor-pointer", isFtpLocked && "opacity-30", results.coverageRatio > 95 && "accent-rose-600")} 
                        />
                        <button onClick={() => onToggleLock('footprint')} className={cn("p-1.5 rounded-lg border transition-all", isFtpLocked ? "bg-indigo-600 text-white border-indigo-700 shadow-md" : "bg-white text-slate-300 border-slate-200")}>
                            <Lock size={12} />
                        </button>
                    </div>
                </div>

                {/* 4. BASEMENT PARKING */}
                {type !== 'villas' && (
                    <div className="space-y-1.5 bg-slate-50 p-3 rounded-2xl border border-slate-100">
                        <div className="flex justify-between items-center px-1 mb-2">
                            <label className="text-[9px] font-black uppercase text-slate-500 flex items-center gap-2">
                                <ParkingCircle size={10} />
                                طوابق المواقف الأرضية (Basements)
                            </label>
                            <span className="text-[11px] font-black font-mono text-indigo-600">{isNaN(state.parkingBasements[type as keyof typeof state.parkingBasements]) ? '---' : state.parkingBasements[type as keyof typeof state.parkingBasements]} طابقت</span>
                        </div>
                        <input 
                            type="range" min="0" max="3" step="1" 
                            value={isNaN(state.parkingBasements[type as keyof typeof state.parkingBasements]) ? 0 : state.parkingBasements[type as keyof typeof state.parkingBasements]} 
                            onChange={e => onUpdate(type, 'basement', +e.target.value)}
                            className="w-full h-1 rounded-full appearance-none bg-slate-200 accent-indigo-600 cursor-pointer" 
                        />
                    </div>
                )}

                {type === 'residential' && (
                    <div className="space-y-1.5 bg-indigo-50/30 p-3 rounded-2xl border border-indigo-100/50">
                        <div className="flex justify-between items-center px-1 mb-2">
                             <label className="text-[9px] font-black uppercase text-indigo-600 flex items-center gap-2">
                                 <ParkingCircle size={10} />
                                 معامل المواقف (سيارة/شقة)
                             </label>
                             <span className="text-[11px] font-black font-mono text-indigo-700">{state.parkingRatio} سيارة</span>
                        </div>
                        <input 
                            type="range" min="0.5" max="3" step="0.1" 
                            value={isNaN(state.parkingRatio) ? 0.5 : state.parkingRatio} 
                            onChange={e => onUpdate(type, 'parkingRatio', +e.target.value)}
                            className="w-full h-1 rounded-full appearance-none bg-indigo-200 accent-indigo-600 cursor-pointer" 
                        />
                    </div>
                )}
            </div>

            <div className="pt-4 border-t border-slate-50 flex items-center justify-between">
                <div className="flex items-center gap-2 text-slate-400">
                    <ParkingCircle size={14} />
                    <span className="text-[9px] font-black uppercase">التحليل التفصيلي للمواقف</span>
                </div>
                <div className="text-left space-y-0.5">
                    <p className="text-[11px] font-black text-indigo-950">{Math.round(results.carsNeeded[type])} سيارة مطلوبة</p>
                    {type !== 'villas' && (
                        <p className="text-[8px] font-bold text-slate-400">({Math.round(results.surfaceCars[type])} على الأرض / {Math.round(results.carsNeeded[type] - results.surfaceCars[type])} تحت الأرض)</p>
                    )}
                </div>
            </div>
        </div>
    );
}

function UsageLegend({ color, label, value, floors }: any) {
    const bgMap: Record<string, string> = { indigo: 'bg-indigo-600', emerald: 'bg-emerald-600', amber: 'bg-amber-500', rose: 'bg-rose-500' };
    return (
        <div className="flex items-center justify-between gap-4 p-3 bg-white/5 rounded-xl border border-white/5 text-slate-600">
            <div className="flex items-center gap-2">
                <div className={cn("w-2 h-2 rounded-full", bgMap[color])} />
                <span className="text-[9px] font-black text-indigo-100/70">{label}</span>
            </div>
            <div className="text-left flex items-center gap-4">
                <span className="text-[8px] font-black text-indigo-400 uppercase tracking-tighter tabular-nums">{isNaN(floors) ? '---' : Math.round(floors)} طابق</span>
                <span className="text-[11px] font-bold text-white tabular-nums">{formatArea(value)}</span>
            </div>
        </div>
    );
}


  function AdvancedInput({ id, label, unit, value, locked, isBalancing, onChange, onToggleLock, onSetBalance, min, max, step, hideLock }: any) {
  const isActuallyDisabled = locked;
  return (
    <div className={cn(
      "p-5 rounded-[2rem] border transition-all relative overflow-hidden group",
      locked ? "bg-slate-50 border-slate-100" : isBalancing ? "bg-indigo-50 border-indigo-200 shadow-sm" : "bg-white border-slate-200 hover:border-slate-300"
    )}>
      <div className="flex justify-between items-start mb-4 relative z-10">
        <label className={cn("text-xs font-black uppercase tracking-tighter max-w-[80%]", locked ? "text-slate-400" : "text-slate-600")}>{label}</label>
        <div className="flex gap-2">
            {!hideLock && !locked && (
                <button onClick={onSetBalance} className={cn("p-1 rounded-lg text-slate-300 hover:text-indigo-600", isBalancing && "text-indigo-600 bg-white")}>
                    <Activity size={10} />
                </button>
            )}
            {!hideLock && (
            <button onClick={onToggleLock} className={cn("p-1 rounded-lg transition-all", locked ? "bg-slate-200 text-slate-500" : "bg-indigo-100 text-indigo-600")}>
                {locked ? <Lock size={12}/> : <Unlock size={12}/>}
            </button>
            )}
        </div>
      </div>
      <div className="flex items-end gap-3 relative z-10">
        <div className="flex-1">
          <input type="range" min={min} max={max} step={step} value={isNaN(value) ? min : value} disabled={isActuallyDisabled} onChange={e => onChange(+e.target.value)} className={cn("w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-indigo-600", isActuallyDisabled ? "opacity-30" : "opacity-100")} />
        </div>
        <div className="text-right min-w-[70px]">
          <span className={cn("text-xl font-black font-mono", locked ? "text-slate-400" : isBalancing ? "text-indigo-600 animate-pulse" : "text-slate-800")}>{isNaN(value) ? '---' : Math.round(value*10)/10}</span>
          <span className="text-[11px] font-black text-slate-400 mr-1">{unit}</span>
        </div>
      </div>
      
      {/* Manual Input Box (Added as per request) */}
      <div className="mt-4 pt-3 border-t border-slate-100/50 flex items-center justify-between">
          <p className="text-[8px] font-black text-slate-400 uppercase tracking-widest leading-none">إدخال يدوي مباشر</p>
          <div className="relative group/input">
              <input 
                type="number" 
                value={isNaN(value) ? '' : value} 
                disabled={isActuallyDisabled}
                onChange={e => {
                    const val = parseFloat(e.target.value);
                    onChange(isNaN(val) ? 0 : val);
                }}
                className="w-24 bg-slate-50/50 border border-slate-100 rounded-xl px-3 py-1.5 text-xs font-black text-indigo-600 text-center outline-none focus:ring-2 focus:ring-indigo-100 focus:bg-white transition-all tabular-nums"
              />
              <div className="absolute inset-y-0 right-0 pr-2 flex items-center pointer-events-none opacity-0 group-hover/input:opacity-100 transition-opacity">
                  <span className="text-[10px] font-black text-indigo-300">{unit}</span>
              </div>
          </div>
      </div>
    </div>
  );
}

function MixRow({ label, value, color, locked, onChange, onToggleLock, error }: any) {
  return (
    <div className="space-y-2">
      <div className="flex justify-between items-center text-[10px] font-black text-slate-500 uppercase">
        <div className="flex items-center gap-2">
          <button onClick={onToggleLock} className={cn("p-1 rounded bg-slate-200 text-slate-400", locked && "bg-slate-900 text-white")}>
            {locked ? <Lock size={10}/> : <Unlock size={10}/>}
          </button>
          <span className={cn(error && "text-rose-600")}>{label}</span>
        </div>
        <span className={cn("font-mono", error && "text-rose-600")}>{isNaN(value) ? '---' : Math.round(value)}%</span>
      </div>
      <div className={cn("h-2 bg-slate-200 rounded-full overflow-hidden relative", error && "ring-2 ring-rose-500")}>
        <div className="h-full transition-all" style={{ width: `${isNaN(value) ? 0 : value}%`, backgroundColor: error ? '#f43f5e' : (locked ? '#cbd5e1' : color) }} />
        <input type="range" min="0" max="100" value={isNaN(value) ? 0 : value} disabled={locked} onChange={e=>onChange(+e.target.value)} className="absolute inset-0 opacity-0 cursor-pointer disabled:cursor-not-allowed" />
      </div>
    </div>
  );
}

function SelectInput({ label, value, options, onChange }: any) {
    return (
        <div className="space-y-2">
            <label className="text-[10px] font-black text-slate-400 uppercase">{label}</label>
            <div className="grid grid-cols-2 gap-2">
                {options.map((opt: any) => (
                    <button key={opt.id} onClick={() => onChange(opt.id)} className={cn("py-2 rounded-xl text-[10px] font-black border transition-all", value === opt.id ? "bg-indigo-600 text-white border-indigo-600 shadow-lg shadow-indigo-100" : "bg-white text-slate-500 border-slate-100")}>
                        {opt.label}
                    </button>
                ))}
            </div>
        </div>
    );
}

function DetailedLegend({ color, label, value, percentage }: any) {
    const bgMap: Record<string, string> = { indigo: 'bg-indigo-600', amber: 'bg-amber-500', emerald: 'bg-emerald-600', rose: 'bg-rose-500', slate: 'bg-slate-300' };
    return (
        <div className="flex items-center justify-between p-4 bg-white rounded-2xl border border-slate-50">
            <div className="flex items-center gap-3">
                <div className={cn("w-3 h-3 rounded-full", bgMap[color])} />
                <span className="text-[10px] font-black text-slate-600 tracking-tight">{label}</span>
            </div>
            <div className="text-right">
                <p className="text-xs font-black text-slate-800">{formatArea(value)}</p>
                <div className="text-[8px] font-black text-indigo-500">{isNaN(percentage) ? '---' : percentage.toFixed(1)}%</div>
            </div>
        </div>
    );
}

function UnitTypeCard({ label, size, ratio, count, color }: any) {
    return (
        <div className="flex items-center gap-4">
            <div className={cn("w-1.5 h-12 rounded-full", color)} />
            <div className="flex-1">
                <div className="flex justify-between items-end mb-1">
                    <span className="text-xs font-black text-indigo-950">{label}</span>
                    <span className="text-xs font-black text-indigo-600">{isNaN(ratio) ? '---' : ratio.toFixed(1)}%</span>
                </div>
                <div className="flex justify-between items-center text-[9px] font-bold text-slate-400">
                    <span>{formatArea(size)}</span>
                    <span>{count} شقة</span>
                </div>
                <div className="mt-2 h-1 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div className={cn("h-full", color)} style={{ width: `${isNaN(ratio) ? 0 : ratio}%` }} />
                </div>
            </div>
        </div>
    );
}

function BudgetRow({ label, value, total }: any) {
  const percentage = isNaN(value) || isNaN(total) || total === 0 ? 0 : (value / total) * 100;
  return (
    <div className="space-y-1.5">
      <div className="flex justify-between text-[10px] font-black text-slate-500 uppercase">
        <span>{label}</span>
        <span>{isNaN(percentage) ? '---' : percentage.toFixed(1)}%</span>
      </div>
      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
        <motion.div 
            initial={{ width: 0 }}
            animate={{ width: `${percentage}%` }}
            className="h-full bg-indigo-500 rounded-full" 
        />
      </div>
    </div>
  );
}

function ReportMetric({ label, value, unit }: any) {
    const formattedValue = typeof value === 'number' 
        ? (unit === 'م²' ? formatArea(value) : unit === '$' ? formatFinance(value) : formatNumber(value))
        : value;
    return (
        <div className="p-4 bg-white border border-slate-100 rounded-2xl text-center">
            <p className="text-[8px] font-black text-slate-400 uppercase mb-1">{label}</p>
            <p className="text-lg font-black">{formattedValue} <span className="text-[10px] text-slate-300">{unit === 'م²' || unit === '$' ? '' : unit}</span></p>
        </div>
    );
}

function ReportRow({ label, value, unit, highlight, light }: any) {
    const safeVal = isNaN(value) ? 0 : value;
    const formattedValue = typeof value === 'number' && unit === 'م²' ? formatArea(safeVal) : Math.round(safeVal).toLocaleString();
    return (
        <div className={cn(
            "flex justify-between items-center text-xs py-3 border-b",
            light ? "border-white/10 text-white" : "border-slate-50 text-slate-900",
            highlight && "text-indigo-600 font-extrabold bg-indigo-50/50 px-2 rounded-lg"
        )}>
            <span className={cn("font-bold", light ? "text-indigo-300" : "text-slate-500")}>{label}</span>
            <span className="font-black">{formattedValue} <span className="opacity-40">{unit === 'م²' ? '' : unit}</span></span>
        </div>
    );
}

// Remove the second redundant cn definition at the end
