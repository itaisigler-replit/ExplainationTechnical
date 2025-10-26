/**
 * Mass Calculation Module
 * Provides functions for calculating monoisotopic mass, average molecular weight,
 * nominal mass, and isotope patterns for chemical compounds.
 * 
 * NOW SUPPORTS:
 * - Parentheses: Ca(OH)2, Fe2(SO4)3
 * - Hydrates: CuSO4·5H2O
 * - Complex formulas with nested structures
 */

// Atomic masses (monoisotopic - most abundant isotope)
// Expanded with NIST-accurate values for common elements
const MONOISOTOPIC_MASSES: Record<string, number> = {
  H: 1.007825,
  C: 12.000000,
  N: 14.003074,
  O: 15.994915,
  F: 18.998403,
  P: 30.973762,
  S: 31.972071,
  Cl: 34.968853,
  Br: 78.918338,
  I: 126.904473,
  // Metals
  Na: 22.98976928,
  Mg: 23.985041700,
  K: 38.96370668,
  Ca: 39.96259098,
  Fe: 55.9349375,
  Cu: 62.9295975,
  Zn: 63.9291422,
  Ag: 106.905097,
  Au: 196.966569,
  Pt: 194.964791,
  // Other elements
  Si: 27.9769265325,
  B: 11.0093054,
  As: 74.9215965,
  Se: 79.9165213,
  Al: 26.9815385,
  Mn: 54.9380451,
  Ni: 57.9353429,
  Co: 58.9331950,
};

// Average atomic weights (weighted by natural abundance)
const AVERAGE_ATOMIC_WEIGHTS: Record<string, number> = {
  H: 1.008,
  C: 12.011,
  N: 14.007,
  O: 15.999,
  F: 18.998,
  P: 30.974,
  S: 32.06,
  Cl: 35.45,
  Br: 79.904,
  I: 126.904,
  // Metals
  Na: 22.990,
  Mg: 24.305,
  K: 39.098,
  Ca: 40.078,
  Fe: 55.845,
  Cu: 63.546,
  Zn: 65.38,
  Ag: 107.868,
  Au: 196.967,
  Pt: 195.084,
  // Other elements
  Si: 28.085,
  B: 10.81,
  As: 74.922,
  Se: 78.971,
  Al: 26.982,
  Mn: 54.938,
  Ni: 58.693,
  Co: 58.933,
};

// Nominal masses (integer mass of most abundant isotope)
const NOMINAL_MASSES: Record<string, number> = {
  H: 1,
  C: 12,
  N: 14,
  O: 16,
  F: 19,
  P: 31,
  S: 32,
  Cl: 35,
  Br: 79,
  I: 127,
  // Metals
  Na: 23,
  Mg: 24,
  K: 39,
  Ca: 40,
  Fe: 56,
  Cu: 63,
  Zn: 64,
  Ag: 107,
  Au: 197,
  Pt: 195,
  // Other elements
  Si: 28,
  B: 11,
  As: 75,
  Se: 80,
  Al: 27,
  Mn: 55,
  Ni: 58,
  Co: 59,
};

// Natural isotope abundances for isotope pattern calculation
const ISOTOPE_DATA: Record<string, Array<{ mass: number; abundance: number }>> = {
  C: [
    { mass: 12.000000, abundance: 0.9893 },
    { mass: 13.003355, abundance: 0.0107 },
  ],
  H: [
    { mass: 1.007825, abundance: 0.999885 },
    { mass: 2.014102, abundance: 0.000115 },
  ],
  N: [
    { mass: 14.003074, abundance: 0.99636 },
    { mass: 15.000109, abundance: 0.00364 },
  ],
  O: [
    { mass: 15.994915, abundance: 0.99757 },
    { mass: 16.999132, abundance: 0.00038 },
    { mass: 17.999160, abundance: 0.00205 },
  ],
  S: [
    { mass: 31.972071, abundance: 0.9499 },
    { mass: 32.971459, abundance: 0.0075 },
    { mass: 33.967867, abundance: 0.0425 },
  ],
  Cl: [
    { mass: 34.968853, abundance: 0.7576 },
    { mass: 36.965903, abundance: 0.2424 },
  ],
  Br: [
    { mass: 78.918338, abundance: 0.5069 },
    { mass: 80.916291, abundance: 0.4931 },
  ],
};

export interface ElementCount {
  [element: string]: number;
}

/**
 * Helper function to parse a formula part (without hydration dots)
 * Uses stack-based approach to handle parentheses
 * Example: "Ca(OH)2" -> Map { Ca: 1, O: 2, H: 2 }
 * Example: "Fe2(SO4)3" -> Map { Fe: 2, S: 3, O: 12 }
 * Example: "5H2O" (hydrate part) -> Map { H: 10, O: 5 }
 */
function parseFormulaPart(formula: string): Map<string, number> {
  const stack: Map<string, number>[] = [new Map()];
  let i = 0;
  
  // Check if formula starts with a leading coefficient (e.g., "5H2O" in hydrates)
  let leadingMultiplier = 1;
  const leadingMatch = formula.match(/^(\d+)/);
  if (leadingMatch) {
    leadingMultiplier = parseInt(leadingMatch[1]);
    i = leadingMatch[0].length;
  }
  
  while (i < formula.length) {
    if (formula[i] === '(') {
      // Start new parenthesis context
      stack.push(new Map());
      i++;
    } else if (formula[i] === ')') {
      // End parenthesis context
      i++;
      // Get the multiplier after the closing parenthesis
      const multiplierMatch = formula.substring(i).match(/^(\d+)/);
      const multiplier = multiplierMatch ? parseInt(multiplierMatch[1]) : 1;
      i += multiplierMatch ? multiplierMatch[1].length : 0;
      
      // Pop the top context and merge into parent with multiplier
      const top = stack.pop()!;
      const current = stack[stack.length - 1];
      for (const entry of Array.from(top.entries())) {
        const [element, count] = entry;
        current.set(element, (current.get(element) || 0) + count * multiplier);
      }
    } else if (/[A-Z]/.test(formula[i])) {
      // Parse element symbol and count
      const elementMatch = formula.substring(i).match(/^([A-Z][a-z]?)(\d*)/);
      if (elementMatch) {
        const element = elementMatch[1];
        const count = elementMatch[2] ? parseInt(elementMatch[2]) : 1;
        const current = stack[stack.length - 1];
        current.set(element, (current.get(element) || 0) + count);
        i += elementMatch[0].length;
      } else {
        i++;
      }
    } else {
      // Skip unknown characters
      i++;
    }
  }
  
  // Apply leading multiplier to all elements
  const result = stack[0];
  if (leadingMultiplier > 1) {
    for (const entry of Array.from(result.entries())) {
      const [element, count] = entry;
      result.set(element, count * leadingMultiplier);
    }
  }
  
  return result;
}

/**
 * Parse a molecular formula into element counts
 * NOW SUPPORTS:
 * - Simple: "C6H12O6" -> { C: 6, H: 12, O: 6 }
 * - Parentheses: "Ca(OH)2" -> { Ca: 1, O: 2, H: 2 }
 * - Nested: "Fe2(SO4)3" -> { Fe: 2, S: 3, O: 12 }
 * - Hydrates: "CuSO4·5H2O" -> { Cu: 1, S: 1, O: 9, H: 10 }
 * - Complex: "Mg(NO3)2·6H2O" -> { Mg: 1, N: 2, O: 12, H: 12 }
 */
export function parseMolecularFormula(formula: string): ElementCount {
  // Remove spaces
  formula = formula.replace(/\s/g, '');
  
  // Split on hydration dots (· or •)
  const hydrateParts = formula.split(/[·•]/);
  
  const elementCounts = new Map<string, number>();
  
  // Parse each hydrate part separately and accumulate
  for (const part of hydrateParts) {
    const counts = parseFormulaPart(part);
    for (const entry of Array.from(counts.entries())) {
      const [element, count] = entry;
      elementCounts.set(element, (elementCounts.get(element) || 0) + count);
    }
  }
  
  // Convert Map to plain object for backward compatibility
  const result: ElementCount = {};
  for (const entry of Array.from(elementCounts.entries())) {
    const [element, count] = entry;
    result[element] = count;
  }
  
  return result;
}

/**
 * Calculate monoisotopic mass from molecular formula
 * Uses the mass of the most abundant isotope for each element
 * Precision: ±0.0001 Da
 */
export function calculateMonoisotopicMass(formula: string): number {
  try {
    const elementCounts = parseMolecularFormula(formula);
    let mass = 0;
    
    for (const [element, count] of Object.entries(elementCounts)) {
      if (!MONOISOTOPIC_MASSES[element]) {
        const supportedElements = Object.keys(MONOISOTOPIC_MASSES).sort().join(', ');
        throw new Error(
          `Unknown element: ${element}. Supported elements: ${supportedElements}`
        );
      }
      mass += MONOISOTOPIC_MASSES[element] * count;
    }
    
    // Round to 4 decimal places for ±0.0001 Da precision
    return Math.round(mass * 10000) / 10000;
  } catch (error: any) {
    throw new Error(`Failed to calculate monoisotopic mass for formula "${formula}": ${error.message}`);
  }
}

/**
 * Calculate average molecular weight from molecular formula
 * Uses weighted average of all naturally occurring isotopes
 */
export function calculateAverageMolecularWeight(formula: string): number {
  try {
    const elementCounts = parseMolecularFormula(formula);
    let weight = 0;
    
    for (const [element, count] of Object.entries(elementCounts)) {
      if (!AVERAGE_ATOMIC_WEIGHTS[element]) {
        const supportedElements = Object.keys(AVERAGE_ATOMIC_WEIGHTS).sort().join(', ');
        throw new Error(
          `Unknown element: ${element}. Supported elements: ${supportedElements}`
        );
      }
      weight += AVERAGE_ATOMIC_WEIGHTS[element] * count;
    }
    
    // Round to 4 decimal places
    return Math.round(weight * 10000) / 10000;
  } catch (error: any) {
    throw new Error(`Failed to calculate average molecular weight for formula "${formula}": ${error.message}`);
  }
}

/**
 * Calculate nominal mass from molecular formula
 * Uses integer mass of most abundant isotope
 * Returns integer value
 */
export function calculateNominalMass(formula: string): number {
  try {
    const elementCounts = parseMolecularFormula(formula);
    let mass = 0;
    
    for (const [element, count] of Object.entries(elementCounts)) {
      if (!NOMINAL_MASSES[element]) {
        const supportedElements = Object.keys(NOMINAL_MASSES).sort().join(', ');
        throw new Error(
          `Unknown element: ${element}. Supported elements: ${supportedElements}`
        );
      }
      mass += NOMINAL_MASSES[element] * count;
    }
    
    return Math.round(mass);
  } catch (error: any) {
    throw new Error(`Failed to calculate nominal mass for formula "${formula}": ${error.message}`);
  }
}

export interface IsotopePeak {
  mz: number;
  abundance: number;
}

/**
 * Generate theoretical isotope pattern for a molecular formula
 * Returns array of {mz, abundance} pairs
 * Includes M, M+1, M+2, and potentially M+3 peaks
 */
export function generateIsotopePattern(formula: string): IsotopePeak[] {
  const elementCounts = parseMolecularFormula(formula);
  
  // Start with M peak (all most abundant isotopes)
  let peaks: IsotopePeak[] = [{ mz: calculateMonoisotopicMass(formula), abundance: 1.0 }];
  
  // Calculate M+1 contribution (mainly from 13C, 15N, 2H)
  let m1Abundance = 0;
  
  if (elementCounts.C) {
    // 13C contribution: 1.07% per carbon
    m1Abundance += elementCounts.C * 0.0107;
  }
  
  if (elementCounts.N) {
    // 15N contribution: 0.364% per nitrogen
    m1Abundance += elementCounts.N * 0.00364;
  }
  
  if (elementCounts.H) {
    // 2H contribution: 0.0115% per hydrogen
    m1Abundance += elementCounts.H * 0.000115;
  }
  
  if (elementCounts.S) {
    // 33S contribution: 0.75% per sulfur
    m1Abundance += elementCounts.S * 0.0075;
  }
  
  // Calculate M+2 contribution (mainly from 18O, 34S, Cl, Br isotopes)
  let m2Abundance = 0;
  
  if (elementCounts.C && elementCounts.C > 1) {
    // Double 13C: C(C-1)/2 * (0.0107)^2
    m2Abundance += (elementCounts.C * (elementCounts.C - 1) / 2) * Math.pow(0.0107, 2);
  }
  
  if (elementCounts.O) {
    // 18O contribution: 0.205% per oxygen
    m2Abundance += elementCounts.O * 0.00205;
  }
  
  if (elementCounts.S) {
    // 34S contribution: 4.25% per sulfur (significant!)
    m2Abundance += elementCounts.S * 0.0425;
  }
  
  if (elementCounts.Cl) {
    // 37Cl contribution: 24.24% per chlorine (very significant!)
    m2Abundance += elementCounts.Cl * 0.2424;
  }
  
  if (elementCounts.Br) {
    // 81Br contribution: ~49.31% per bromine (nearly 1:1 ratio!)
    m2Abundance += elementCounts.Br * 0.4931;
  }
  
  // Add M+1 peak if significant (>0.5% of base peak)
  if (m1Abundance > 0.005) {
    peaks.push({
      mz: peaks[0].mz + 1.003355, // Mass difference for 13C
      abundance: m1Abundance,
    });
  }
  
  // Add M+2 peak if significant
  if (m2Abundance > 0.005) {
    peaks.push({
      mz: peaks[0].mz + 2.00671, // Approximate mass difference
      abundance: m2Abundance,
    });
  }
  
  // Normalize abundances to make the highest peak 100%
  const maxAbundance = Math.max(...peaks.map(p => p.abundance));
  peaks = peaks.map(p => ({
    mz: Math.round(p.mz * 10000) / 10000,
    abundance: Math.round((p.abundance / maxAbundance) * 1000) / 1000,
  }));
  
  // Sort by m/z
  peaks.sort((a, b) => a.mz - b.mz);
  
  return peaks;
}

/**
 * Helper function to calculate mass from SMILES by first converting to formula
 * This is a simplified version - in production you'd use RDKit or similar
 * For now, this requires the formula to be provided separately
 */
export function calculateMassFromSMILES(smiles: string, formula: string): {
  monoisotopicMass: number;
  averageMolecularWeight: number;
  nominalMass: number;
} {
  return {
    monoisotopicMass: calculateMonoisotopicMass(formula),
    averageMolecularWeight: calculateAverageMolecularWeight(formula),
    nominalMass: calculateNominalMass(formula),
  };
}
