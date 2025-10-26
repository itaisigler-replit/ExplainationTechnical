/**
 * Fragmentation Prediction Module
 * Predicts ESI+ and ESI- mass spectrometry fragments and adducts
 */

export interface PredictedFragment {
  name: string;
  mz: number;
  formula: string;
  intensity: 'high' | 'medium' | 'low';
  description?: string;
}

// Common adduct masses (exact masses)
const ADDUCT_MASSES = {
  PROTON: 1.007825,          // H+
  SODIUM: 22.989769,         // Na+
  POTASSIUM: 38.963707,      // K+
  AMMONIUM: 18.033823,       // NH4+
  CHLORIDE: 34.968853,       // Cl-
  FORMATE: 44.998201,        // HCOO-
  ACETATE: 59.013851,        // CH3COO-
};

// Neutral loss masses
const NEUTRAL_LOSSES = {
  WATER: 18.010565,          // H2O
  AMMONIA: 17.026549,        // NH3
  CO: 27.994915,             // Carbon monoxide
  CO2: 43.989829,            // Carbon dioxide
};

/**
 * Analyze SMILES to detect functional groups
 * This is a simplified pattern matching - in production use RDKit
 */
function analyzeFunctionalGroups(smiles: string): {
  hasCarboxylicAcid: boolean;
  hasAmine: boolean;
  hasHydroxyl: boolean;
  hasCarbonyl: boolean;
  hasNitrogen: boolean;
  hasOxygen: boolean;
} {
  return {
    // Carboxylic acid: C(=O)O or COOH patterns
    hasCarboxylicAcid: /C\(=O\)O|COOH/i.test(smiles),
    
    // Amine: N pattern (simplified)
    hasAmine: /N(?![a-z])/i.test(smiles),
    
    // Hydroxyl: OH pattern
    hasHydroxyl: /OH|O(?![=])/i.test(smiles),
    
    // Carbonyl: C=O pattern
    hasCarbonyl: /C=O|C\(=O\)/i.test(smiles),
    
    // Contains nitrogen
    hasNitrogen: /N/i.test(smiles),
    
    // Contains oxygen
    hasOxygen: /O/i.test(smiles),
  };
}

/**
 * Analyze fragment intensity based on functional groups and fragment type
 */
export function analyzeFragmentIntensity(
  smiles: string,
  fragmentType: string
): 'high' | 'medium' | 'low' {
  const groups = analyzeFunctionalGroups(smiles);
  
  // [M+H]+ - amines ionize well in positive mode
  if (fragmentType === '[M+H]+' && groups.hasAmine) {
    return 'high';
  }
  
  // [M-H]- - carboxylic acids ionize well in negative mode
  if (fragmentType === '[M-H]-' && groups.hasCarboxylicAcid) {
    return 'high';
  }
  
  // Sodium/potassium adducts - moderate intensity
  if (fragmentType.includes('Na') || fragmentType.includes('K')) {
    return 'medium';
  }
  
  // Water/ammonia loss - depends on presence of groups
  if (fragmentType.includes('H2O') && groups.hasHydroxyl) {
    return 'medium';
  }
  
  if (fragmentType.includes('NH3') && groups.hasAmine) {
    return 'medium';
  }
  
  // CO2 loss from carboxylic acids
  if (fragmentType.includes('CO2') && groups.hasCarboxylicAcid) {
    return 'high';
  }
  
  // Default to low/medium
  return fragmentType.includes('[M+H]+') || fragmentType.includes('[M-H]-') 
    ? 'medium' 
    : 'low';
}

/**
 * Predict ESI positive mode fragments and adducts
 */
export function predictESIPositiveFragments(
  smiles: string,
  molecularWeight: number,
  molecularFormula?: string
): PredictedFragment[] {
  const groups = analyzeFunctionalGroups(smiles);
  const fragments: PredictedFragment[] = [];
  
  // [M+H]+ - Protonated molecule (most common in ESI+)
  fragments.push({
    name: '[M+H]+',
    mz: molecularWeight + ADDUCT_MASSES.PROTON,
    formula: molecularFormula ? addProton(molecularFormula) : 'M+H',
    intensity: analyzeFragmentIntensity(smiles, '[M+H]+'),
    description: 'Protonated molecule',
  });
  
  // [M+Na]+ - Sodium adduct (very common)
  fragments.push({
    name: '[M+Na]+',
    mz: molecularWeight + ADDUCT_MASSES.SODIUM,
    formula: molecularFormula ? `${molecularFormula}Na` : 'M+Na',
    intensity: 'medium',
    description: 'Sodium adduct',
  });
  
  // [M+K]+ - Potassium adduct (common)
  fragments.push({
    name: '[M+K]+',
    mz: molecularWeight + ADDUCT_MASSES.POTASSIUM,
    formula: molecularFormula ? `${molecularFormula}K` : 'M+K',
    intensity: 'medium',
    description: 'Potassium adduct',
  });
  
  // [M+NH4]+ - Ammonium adduct (common with mobile phase additives)
  fragments.push({
    name: '[M+NH4]+',
    mz: molecularWeight + ADDUCT_MASSES.AMMONIUM,
    formula: molecularFormula ? `${molecularFormula}NH4` : 'M+NH4',
    intensity: 'medium',
    description: 'Ammonium adduct',
  });
  
  // [M+H-H2O]+ - Loss of water (if hydroxyl or carboxylic acid present)
  if (groups.hasHydroxyl || groups.hasCarboxylicAcid) {
    fragments.push({
      name: '[M+H-H2O]+',
      mz: molecularWeight + ADDUCT_MASSES.PROTON - NEUTRAL_LOSSES.WATER,
      formula: molecularFormula ? subtractWater(addProton(molecularFormula)) : 'M+H-H2O',
      intensity: analyzeFragmentIntensity(smiles, '[M+H-H2O]+'),
      description: 'Protonated molecule with loss of water',
    });
  }
  
  // [M+H-NH3]+ - Loss of ammonia (if nitrogen present)
  if (groups.hasNitrogen) {
    fragments.push({
      name: '[M+H-NH3]+',
      mz: molecularWeight + ADDUCT_MASSES.PROTON - NEUTRAL_LOSSES.AMMONIA,
      formula: molecularFormula ? subtractAmmonia(addProton(molecularFormula)) : 'M+H-NH3',
      intensity: analyzeFragmentIntensity(smiles, '[M+H-NH3]+'),
      description: 'Protonated molecule with loss of ammonia',
    });
  }
  
  // [M+H-CO]+ - Loss of CO (if carbonyl present)
  if (groups.hasCarbonyl) {
    fragments.push({
      name: '[M+H-CO]+',
      mz: molecularWeight + ADDUCT_MASSES.PROTON - NEUTRAL_LOSSES.CO,
      formula: molecularFormula ? subtractCO(addProton(molecularFormula)) : 'M+H-CO',
      intensity: 'low',
      description: 'Protonated molecule with loss of carbon monoxide',
    });
  }
  
  // Round all m/z values to 4 decimal places
  fragments.forEach(f => {
    f.mz = Math.round(f.mz * 10000) / 10000;
  });
  
  // Sort by m/z value
  fragments.sort((a, b) => b.mz - a.mz);
  
  return fragments;
}

/**
 * Predict ESI negative mode fragments and adducts
 */
export function predictESINegativeFragments(
  smiles: string,
  molecularWeight: number,
  molecularFormula?: string
): PredictedFragment[] {
  const groups = analyzeFunctionalGroups(smiles);
  const fragments: PredictedFragment[] = [];
  
  // [M-H]- - Deprotonated molecule (most common in ESI-)
  fragments.push({
    name: '[M-H]-',
    mz: molecularWeight - ADDUCT_MASSES.PROTON,
    formula: molecularFormula ? subtractProton(molecularFormula) : 'M-H',
    intensity: analyzeFragmentIntensity(smiles, '[M-H]-'),
    description: 'Deprotonated molecule',
  });
  
  // [M+Cl]- - Chloride adduct (common with chloride-containing mobile phases)
  fragments.push({
    name: '[M+Cl]-',
    mz: molecularWeight + ADDUCT_MASSES.CHLORIDE,
    formula: molecularFormula ? `${molecularFormula}Cl` : 'M+Cl',
    intensity: 'low',
    description: 'Chloride adduct',
  });
  
  // [M+FA-H]- - Formate adduct (common with formic acid in mobile phase)
  fragments.push({
    name: '[M+FA-H]-',
    mz: molecularWeight + ADDUCT_MASSES.FORMATE,
    formula: molecularFormula ? `${molecularFormula}HCOO` : 'M+HCOO',
    intensity: 'medium',
    description: 'Formate adduct',
  });
  
  // [M+Ac-H]- - Acetate adduct (common with acetic acid in mobile phase)
  fragments.push({
    name: '[M+Ac-H]-',
    mz: molecularWeight + ADDUCT_MASSES.ACETATE,
    formula: molecularFormula ? `${molecularFormula}CH3COO` : 'M+CH3COO',
    intensity: 'medium',
    description: 'Acetate adduct',
  });
  
  // [M-H-H2O]- - Loss of water (if hydroxyl or carboxylic acid present)
  if (groups.hasHydroxyl || groups.hasCarboxylicAcid) {
    fragments.push({
      name: '[M-H-H2O]-',
      mz: molecularWeight - ADDUCT_MASSES.PROTON - NEUTRAL_LOSSES.WATER,
      formula: molecularFormula ? subtractWater(subtractProton(molecularFormula)) : 'M-H-H2O',
      intensity: 'low',
      description: 'Deprotonated molecule with loss of water',
    });
  }
  
  // [M-H-CO2]- - Loss of CO2 (very common for carboxylic acids)
  if (groups.hasCarboxylicAcid) {
    fragments.push({
      name: '[M-H-CO2]-',
      mz: molecularWeight - ADDUCT_MASSES.PROTON - NEUTRAL_LOSSES.CO2,
      formula: molecularFormula ? subtractCO2(subtractProton(molecularFormula)) : 'M-H-CO2',
      intensity: analyzeFragmentIntensity(smiles, '[M-H-CO2]-'),
      description: 'Deprotonated molecule with loss of carbon dioxide',
    });
  }
  
  // Round all m/z values to 4 decimal places
  fragments.forEach(f => {
    f.mz = Math.round(f.mz * 10000) / 10000;
  });
  
  // Sort by m/z value
  fragments.sort((a, b) => b.mz - a.mz);
  
  return fragments;
}

// Helper functions for formula manipulation (simplified)
function addProton(formula: string): string {
  // Simple approach: just append H+ notation
  return `${formula}H`;
}

function subtractProton(formula: string): string {
  // Simple approach: indicate deprotonation
  return formula; // In reality, would need to parse and subtract H
}

function subtractWater(formula: string): string {
  return `${formula}-H2O`;
}

function subtractAmmonia(formula: string): string {
  return `${formula}-NH3`;
}

function subtractCO(formula: string): string {
  return `${formula}-CO`;
}

function subtractCO2(formula: string): string {
  return `${formula}-CO2`;
}
