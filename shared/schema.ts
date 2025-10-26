import { pgTable, serial, text, varchar, integer, numeric, timestamp, jsonb, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// ============================================================================
// ENUMS
// ============================================================================

export const analysisTypeEnum = pgEnum("analysis_type", [
  "esi_positive",
  "esi_negative",
  "full"
]);

export const batchJobStatusEnum = pgEnum("batch_job_status", [
  "pending",
  "processing",
  "completed",
  "failed"
]);

export const inputFormatEnum = pgEnum("input_format", [
  "csv",
  "sdf",
  "json"
]);

export const fragmentTypeEnum = pgEnum("fragment_type", [
  "adduct",
  "neutral_loss",
  "structural"
]);

export const intensityPredictionEnum = pgEnum("intensity_prediction", [
  "high",
  "medium",
  "low"
]);

// ============================================================================
// TABLES
// ============================================================================

export const compounds = pgTable("compounds", {
  id: serial("id").primaryKey(),
  iupacName: text("iupac_name").notNull(),
  commonNames: text("common_names").array().notNull().default([]),
  casNumber: varchar("cas_number", { length: 50 }),
  molecularFormula: varchar("molecular_formula", { length: 200 }).notNull(),
  smiles: text("smiles").notNull(),
  inchi: text("inchi"),
  monoisotopicMass: numeric("monoisotopic_mass", { precision: 15, scale: 6 }).notNull(),
  averageMolecularWeight: numeric("average_molecular_weight", { precision: 15, scale: 6 }).notNull(),
  nominalMass: integer("nominal_mass").notNull(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const analysisResults = pgTable("analysis_results", {
  id: serial("id").primaryKey(),
  compoundId: integer("compound_id").notNull().references(() => compounds.id, { onDelete: "cascade" }),
  analysisType: analysisTypeEnum("analysis_type").notNull(),
  predictedFragments: jsonb("predicted_fragments").notNull().default([]),
  predictedAdducts: jsonb("predicted_adducts").notNull().default([]),
  isotopePattern: jsonb("isotope_pattern").notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const batchJobs = pgTable("batch_jobs", {
  id: serial("id").primaryKey(),
  status: batchJobStatusEnum("status").notNull().default("pending"),
  totalCompounds: integer("total_compounds").notNull().default(0),
  processedCompounds: integer("processed_compounds").notNull().default(0),
  inputFormat: inputFormatEnum("input_format").notNull(),
  results: jsonb("results"),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
});

export const fragments = pgTable("fragments", {
  id: serial("id").primaryKey(),
  analysisResultId: integer("analysis_result_id").notNull().references(() => analysisResults.id, { onDelete: "cascade" }),
  fragmentType: fragmentTypeEnum("fragment_type").notNull(),
  mzValue: numeric("mz_value", { precision: 15, scale: 6 }).notNull(),
  formula: varchar("formula", { length: 200 }).notNull(),
  intensityPrediction: intensityPredictionEnum("intensity_prediction"),
  description: text("description"),
});

// ============================================================================
// INSERT SCHEMAS (Zod validation schemas)
// ============================================================================

export const insertCompoundSchema = createInsertSchema(compounds, {
  iupacName: z.string().min(1, "IUPAC name is required"),
  molecularFormula: z.string().min(1, "Molecular formula is required"),
  smiles: z.string().min(1, "SMILES notation is required"),
  monoisotopicMass: z.string().or(z.number()),
  averageMolecularWeight: z.string().or(z.number()),
  nominalMass: z.number().int().positive(),
  commonNames: z.array(z.string()).optional(),
}).omit({ id: true, createdAt: true });

export const insertAnalysisResultSchema = createInsertSchema(analysisResults, {
  compoundId: z.number().int().positive(),
  analysisType: z.enum(["esi_positive", "esi_negative", "full"]),
  predictedFragments: z.array(z.object({
    mz: z.number(),
    formula: z.string(),
    intensity: z.string(),
  })).optional(),
  predictedAdducts: z.array(z.object({
    name: z.string(),
    mz: z.number(),
    formula: z.string(),
  })).optional(),
  isotopePattern: z.array(z.object({
    mz: z.number(),
    abundance: z.number(),
  })).optional(),
}).omit({ id: true, createdAt: true });

export const insertBatchJobSchema = createInsertSchema(batchJobs, {
  status: z.enum(["pending", "processing", "completed", "failed"]).optional(),
  totalCompounds: z.number().int().nonnegative().optional(),
  processedCompounds: z.number().int().nonnegative().optional(),
  inputFormat: z.enum(["csv", "sdf", "json"]),
  results: z.any().optional(),
  errorMessage: z.string().optional(),
}).omit({ id: true, createdAt: true });

export const insertFragmentSchema = createInsertSchema(fragments, {
  analysisResultId: z.number().int().positive(),
  fragmentType: z.enum(["adduct", "neutral_loss", "structural"]),
  mzValue: z.string().or(z.number()),
  formula: z.string().min(1, "Formula is required"),
  intensityPrediction: z.enum(["high", "medium", "low"]).optional(),
  description: z.string().optional(),
}).omit({ id: true });

// ============================================================================
// INSERT TYPES
// ============================================================================

export type InsertCompound = z.infer<typeof insertCompoundSchema>;
export type InsertAnalysisResult = z.infer<typeof insertAnalysisResultSchema>;
export type InsertBatchJob = z.infer<typeof insertBatchJobSchema>;
export type InsertFragment = z.infer<typeof insertFragmentSchema>;

// ============================================================================
// SELECT TYPES
// ============================================================================

export type Compound = typeof compounds.$inferSelect;
export type AnalysisResult = typeof analysisResults.$inferSelect;
export type BatchJob = typeof batchJobs.$inferSelect;
export type Fragment = typeof fragments.$inferSelect;

// ============================================================================
// LEGACY SCHEMAS (kept for backward compatibility)
// ============================================================================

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

// ============================================================================
// NEW API REQUEST/RESPONSE SCHEMAS
// ============================================================================

// Identify Compound API
export const identifyCompoundRequestSchema = z.object({
  name: z.string().optional(),
  cas: z.string().optional(),
  smiles: z.string().optional(),
  inchi: z.string().optional(),
  formula: z.string().optional(),
}).refine(
  (data) => data.name || data.cas || data.smiles || data.inchi || data.formula,
  { message: "At least one identifier (name, cas, smiles, inchi, or formula) must be provided" }
);

export const identifyCompoundResponseSchema = z.object({
  success: z.boolean(),
  compound: z.object({
    id: z.number().optional(),
    iupac_name: z.string(),
    common_names: z.array(z.string()),
    cas_number: z.string().nullable(),
    molecular_formula: z.string(),
    smiles: z.string(),
    inchi: z.string().nullable(),
    monoisotopic_mass: z.number(),
    average_molecular_weight: z.number(),
    nominal_mass: z.number(),
  }).optional(),
  error: z.string().optional(),
});

export type IdentifyCompoundRequest = z.infer<typeof identifyCompoundRequestSchema>;
export type IdentifyCompoundResponse = z.infer<typeof identifyCompoundResponseSchema>;

// Predict MS API
export const predictMsRequestSchema = z.object({
  compound_id: z.number().int().positive(),
  analysis_type: z.enum(["esi_positive", "esi_negative", "full"]),
});

export const predictMsResponseSchema = z.object({
  success: z.boolean(),
  analysis_result: z.object({
    id: z.number(),
    predicted_fragments: z.array(z.object({
      name: z.string(),
      mz: z.number(),
      formula: z.string(),
      intensity: z.string(),
    })),
    predicted_adducts: z.array(z.object({
      name: z.string(),
      mz: z.number(),
      formula: z.string(),
    })),
    isotope_pattern: z.array(z.object({
      mz: z.number(),
      abundance: z.number(),
    })),
  }).optional(),
  error: z.string().optional(),
});

export type PredictMsRequest = z.infer<typeof predictMsRequestSchema>;
export type PredictMsResponse = z.infer<typeof predictMsResponseSchema>;

// Batch Process API
export const batchProcessResponseSchema = z.object({
  success: z.boolean(),
  batch_job_id: z.number().optional(),
  status: z.enum(["pending", "processing", "completed", "failed"]).optional(),
  total_compounds: z.number().optional(),
  error: z.string().optional(),
});

export const batchStatusResponseSchema = z.object({
  success: z.boolean(),
  status: z.enum(["pending", "processing", "completed", "failed"]).optional(),
  total_compounds: z.number().optional(),
  processed_compounds: z.number().optional(),
  results: z.array(z.object({
    compound_id: z.number().nullable(),
    success: z.boolean(),
    error: z.string().optional(),
  })).nullable().optional(),
  error: z.string().optional(),
});

export type BatchProcessResponse = z.infer<typeof batchProcessResponseSchema>;
export type BatchStatusResponse = z.infer<typeof batchStatusResponseSchema>;

// ============================================================================
// REST API v1 ENDPOINTS (for automation)
// ============================================================================

// Analyze Compound API (GET /api/v1/analyze/:identifier)
export const analyzeCompoundQuerySchema = z.object({
  type: z.enum(["name", "smiles", "inchi", "cas", "formula"]).optional(),
});

export const analyzeCompoundResponseSchema = z.object({
  success: z.boolean(),
  compound: z.object({
    iupac_name: z.string(),
    common_names: z.array(z.string()),
    cas_number: z.string().nullable(),
    molecular_formula: z.string(),
    smiles: z.string(),
    inchi: z.string().nullable(),
    monoisotopic_mass: z.number(),
    average_molecular_weight: z.number(),
    nominal_mass: z.number(),
  }).optional(),
  analysis: z.object({
    esi_positive: z.array(z.object({
      name: z.string(),
      mz: z.number(),
      formula: z.string(),
      intensity: z.string(),
    })),
    esi_negative: z.array(z.object({
      name: z.string(),
      mz: z.number(),
      formula: z.string(),
      intensity: z.string(),
    })),
    isotope_pattern: z.array(z.object({
      mz: z.number(),
      abundance: z.number(),
    })),
  }).optional(),
  error: z.string().optional(),
});

export type AnalyzeCompoundQuery = z.infer<typeof analyzeCompoundQuerySchema>;
export type AnalyzeCompoundResponse = z.infer<typeof analyzeCompoundResponseSchema>;

// Batch Analysis API (POST /api/v1/batch)
export const batchAnalysisRequestSchema = z.object({
  compounds: z.array(z.object({
    identifier: z.string().min(1, "Identifier is required"),
    type: z.enum(["name", "smiles", "inchi", "cas", "formula"], {
      errorMap: () => ({ message: "Type must be one of: name, smiles, inchi, cas, formula" })
    }),
  })).min(1, "At least one compound is required").max(10000, "Maximum 10,000 compounds allowed"),
});

export const batchAnalysisResponseSchema = z.object({
  success: z.boolean(),
  job_id: z.number().optional(),
  error: z.string().optional(),
});

export type BatchAnalysisRequest = z.infer<typeof batchAnalysisRequestSchema>;
export type BatchAnalysisResponse = z.infer<typeof batchAnalysisResponseSchema>;
