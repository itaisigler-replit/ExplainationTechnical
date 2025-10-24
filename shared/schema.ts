import { z } from "zod";

// IUPAC to SMILES conversion request/response
export const iupacConversionRequestSchema = z.object({
  iupacName: z.string().min(1, "IUPAC name is required").max(500, "IUPAC name too long"),
});

export const iupacConversionResponseSchema = z.object({
  smiles: z.string(),
  iupacName: z.string(),
  success: z.boolean(),
  error: z.string().optional(),
  source: z.enum(["cactus", "pubchem"]).optional(),
  molecularFormula: z.string().optional(),
  molecularWeight: z.number().optional(),
});

export type IupacConversionRequest = z.infer<typeof iupacConversionRequestSchema>;
export type IupacConversionResponse = z.infer<typeof iupacConversionResponseSchema>;

// Molecule information derived from SMILES
export interface MoleculeInfo {
  smiles: string;
  iupacName: string;
  molecularFormula?: string;
  molecularWeight?: number;
}

// Example molecules for testing
export const EXAMPLE_MOLECULES = [
  { label: "Methane", value: "methane" },
  { label: "Ethanol", value: "ethanol" },
  { label: "2-Methylpropane", value: "2-methylpropane" },
  { label: "Benzene", value: "benzene" },
  { label: "2,3-Dimethylpentane", value: "2,3-dimethylpentane" },
  { label: "Cyclohexane", value: "cyclohexane" },
  { label: "Propanoic Acid", value: "propanoic acid" },
  { label: "Acetone (Propanone)", value: "acetone" },
  { label: "Butyl Ethanoate", value: "butyl ethanoate" },
  { label: "4-Chloro-2-methylhexane", value: "4-chloro-2-methylhexane" },
] as const;
