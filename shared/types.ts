import { z } from "zod";

// ============================================================================
// BROWSER-SAFE TYPE EXPORTS
// This file contains only TypeScript types and Zod schemas.
// NO database imports (drizzle-orm) to keep it browser-compatible.
// ============================================================================

// ============================================================================
// API RESPONSE TYPES
// ============================================================================

export interface IupacConversionResponse {
  smiles: string;
  molecularFormula?: string;
  molecularWeight?: number;
  source?: string;
}

export interface IdentifyCompoundResponse {
  id?: number;
  iupac_name: string;
  common_names: string[];
  cas_number?: string;
  molecular_formula: string;
  smiles: string;
  inchi?: string;
  monoisotopic_mass: number;
  average_molecular_weight: number;
  nominal_mass: number;
}

export interface PredictMsResponse {
  esi_positive: {
    adducts: Array<{
      adduct_type: string;
      mz: number;
      intensity_prediction: string;
      formula: string;
    }>;
    neutral_losses: Array<{
      fragment_formula: string;
      mz: number;
      loss_description: string;
      intensity_prediction: string;
    }>;
  };
  esi_negative: {
    adducts: Array<{
      adduct_type: string;
      mz: number;
      intensity_prediction: string;
      formula: string;
    }>;
    neutral_losses: Array<{
      fragment_formula: string;
      mz: number;
      loss_description: string;
      intensity_prediction: string;
    }>;
  };
  isotope_pattern: Array<{
    mass: number;
    abundance: number;
  }>;
}

export interface BatchJobResponse {
  job_id: number;
  status: string;
  total_compounds: number;
  processed_compounds: number;
}

export interface BatchResultsResponse {
  job_id: number;
  status: string;
  total_compounds: number;
  processed_compounds: number;
  results?: Array<{
    identifier: string;
    success: boolean;
    compound?: IdentifyCompoundResponse;
    ms_analysis?: PredictMsResponse;
    error?: string;
  }>;
  error_message?: string;
}

// ============================================================================
// EXAMPLE MOLECULES
// ============================================================================

export const EXAMPLE_MOLECULES = [
  { name: "Aspirin", iupac: "2-acetoxybenzoic acid" },
  { name: "Caffeine", iupac: "1,3,7-trimethylpurine-2,6-dione" },
  { name: "Glucose", iupac: "(2R,3S,4R,5R)-2,3,4,5,6-pentahydroxyhexanal" },
  { name: "Ethanol", iupac: "ethanol" },
  { name: "Benzene", iupac: "benzene" },
  { name: "Paracetamol", iupac: "N-(4-hydroxyphenyl)acetamide" },
  { name: "Water", iupac: "oxidane" },
];

// ============================================================================
// ZOD VALIDATION SCHEMAS
// ============================================================================

export const identifyCompoundSchema = z.object({
  name: z.string().optional(),
  cas: z.string().optional(),
  smiles: z.string().optional(),
  inchi: z.string().optional(),
  formula: z.string().optional(),
});

export const batchInputSchema = z.object({
  compounds: z.array(
    z.object({
      identifier: z.string(),
      type: z.enum(["name", "cas", "smiles", "inchi", "formula"]),
    })
  ),
});
