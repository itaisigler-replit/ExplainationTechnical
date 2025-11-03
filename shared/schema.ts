import { pgTable, serial, text, varchar, integer, numeric, timestamp, jsonb, pgEnum } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Re-export browser-safe types from shared/types.ts
export * from "./types";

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
  "failed",
  "cancelled"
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

export const downloadJobStatusEnum = pgEnum("download_job_status", [
  "pending",
  "downloading",
  "processing",
  "completed",
  "failed",
  "paused"
]);

export const reactionTypeEnum = pgEnum("reaction_type", [
  "oxidation",
  "heat",
  "base_hydrolysis",
  "acid_hydrolysis",
  "photolytic"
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
// PHASE 2: LARGE-SCALE MOLECULE DATABASE TABLES
// ============================================================================

export const databaseSources = pgTable("database_sources", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  fullName: text("full_name").notNull(),
  website: text("website"),
  description: text("description"),
  totalMolecules: integer("total_molecules").default(0),
  lastUpdated: timestamp("last_updated"),
  priority: integer("priority").default(5),
});

export const masterCompounds = pgTable("master_compounds", {
  id: serial("id").primaryKey(),
  iupacName: text("iupac_name"),
  casNumber: varchar("cas_number", { length: 50 }),
  molecularFormula: varchar("molecular_formula", { length: 200 }),
  smiles: text("smiles").notNull(),
  inchi: text("inchi"),
  inchiKey: varchar("inchi_key", { length: 27 }).notNull().unique(),
  monoisotopicMass: numeric("monoisotopic_mass", { precision: 15, scale: 6 }),
  averageMolecularWeight: numeric("average_molecular_weight", { precision: 15, scale: 6 }),
  nominalMass: integer("nominal_mass"),
  sourceId: integer("source_id").references(() => databaseSources.id),
  externalId: text("external_id"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const downloadJobs = pgTable("download_jobs", {
  id: serial("id").primaryKey(),
  databaseName: varchar("database_name", { length: 100 }).notNull(),
  status: downloadJobStatusEnum("status").notNull().default("pending"),
  totalRecords: integer("total_records").default(0),
  downloadedRecords: integer("downloaded_records").default(0),
  processedRecords: integer("processed_records").default(0),
  validRecords: integer("valid_records").default(0),
  invalidRecords: integer("invalid_records").default(0),
  duplicateRecords: integer("duplicate_records").default(0),
  progressPercent: numeric("progress_percent", { precision: 5, scale: 2 }).default("0"),
  errorMessage: text("error_message"),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const vendorProducts = pgTable("vendor_products", {
  id: serial("id").primaryKey(),
  vendorName: varchar("vendor_name", { length: 100 }).notNull(),
  catalogNumber: varchar("catalog_number", { length: 100 }).notNull(),
  productName: text("product_name").notNull(),
  casNumber: varchar("cas_number", { length: 50 }),
  smiles: text("smiles"),
  purity: varchar("purity", { length: 50 }),
  price: numeric("price", { precision: 10, scale: 2 }),
  currency: varchar("currency", { length: 10 }),
  availability: text("availability"),
  productUrl: text("product_url"),
  compoundId: integer("compound_id").references(() => masterCompounds.id),
  lastUpdated: timestamp("last_updated").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const reactionProducts = pgTable("reaction_products", {
  id: serial("id").primaryKey(),
  parentCompoundId: integer("parent_compound_id").notNull().references(() => compounds.id, { onDelete: "cascade" }),
  reactionType: reactionTypeEnum("reaction_type").notNull(),
  productName: text("product_name").notNull(),
  productSmiles: text("product_smiles").notNull(),
  productFormula: varchar("product_formula", { length: 200 }),
  productMass: numeric("product_mass", { precision: 15, scale: 6 }),
  mechanism: text("mechanism"),
  confidence: varchar("confidence", { length: 20 }),
  references: text("references").array(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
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
  status: z.enum(["pending", "processing", "completed", "failed", "cancelled"]).optional(),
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

export const insertDatabaseSourceSchema = createInsertSchema(databaseSources, {
  name: z.string().min(1).max(100),
  fullName: z.string().min(1),
  website: z.string().url().optional(),
  description: z.string().optional(),
  totalMolecules: z.number().int().nonnegative().optional(),
  priority: z.number().int().min(1).max(10).optional(),
}).omit({ id: true });

export const insertMasterCompoundSchema = createInsertSchema(masterCompounds, {
  smiles: z.string().min(1),
  inchiKey: z.string().length(27),
  iupacName: z.string().optional(),
  casNumber: z.string().optional(),
  molecularFormula: z.string().optional(),
  inchi: z.string().optional(),
  monoisotopicMass: z.string().or(z.number()).optional(),
  averageMolecularWeight: z.string().or(z.number()).optional(),
  nominalMass: z.number().int().optional(),
  sourceId: z.number().int().positive().optional(),
  externalId: z.string().optional(),
}).omit({ id: true, createdAt: true, updatedAt: true });

export const insertDownloadJobSchema = createInsertSchema(downloadJobs, {
  databaseName: z.string().min(1).max(100),
  status: z.enum(["pending", "downloading", "processing", "completed", "failed", "paused"]).optional(),
  totalRecords: z.number().int().nonnegative().optional(),
  downloadedRecords: z.number().int().nonnegative().optional(),
  processedRecords: z.number().int().nonnegative().optional(),
  validRecords: z.number().int().nonnegative().optional(),
  invalidRecords: z.number().int().nonnegative().optional(),
  duplicateRecords: z.number().int().nonnegative().optional(),
  progressPercent: z.string().or(z.number()).optional(),
  errorMessage: z.string().optional(),
}).omit({ id: true, createdAt: true });

export const insertVendorProductSchema = createInsertSchema(vendorProducts, {
  vendorName: z.string().min(1).max(100),
  catalogNumber: z.string().min(1).max(100),
  productName: z.string().min(1),
  casNumber: z.string().optional(),
  smiles: z.string().optional(),
  purity: z.string().optional(),
  price: z.string().or(z.number()).optional(),
  currency: z.string().max(10).optional(),
  availability: z.string().optional(),
  productUrl: z.string().url().optional(),
  compoundId: z.number().int().positive().optional(),
}).omit({ id: true, createdAt: true, lastUpdated: true });

export const insertReactionProductSchema = createInsertSchema(reactionProducts, {
  parentCompoundId: z.number().int().positive(),
  reactionType: z.enum(["oxidation", "heat", "base_hydrolysis", "acid_hydrolysis", "photolytic"]),
  productName: z.string().min(1),
  productSmiles: z.string().min(1),
  productFormula: z.string().optional(),
  productMass: z.string().or(z.number()).optional(),
  mechanism: z.string().optional(),
  confidence: z.string().optional(),
  references: z.array(z.string()).optional(),
}).omit({ id: true, createdAt: true });

// ============================================================================
// INSERT TYPES
// ============================================================================

export type InsertCompound = z.infer<typeof insertCompoundSchema>;
export type InsertAnalysisResult = z.infer<typeof insertAnalysisResultSchema>;
export type InsertBatchJob = z.infer<typeof insertBatchJobSchema>;
export type InsertFragment = z.infer<typeof insertFragmentSchema>;
export type InsertDatabaseSource = z.infer<typeof insertDatabaseSourceSchema>;
export type InsertMasterCompound = z.infer<typeof insertMasterCompoundSchema>;
export type InsertDownloadJob = z.infer<typeof insertDownloadJobSchema>;
export type InsertVendorProduct = z.infer<typeof insertVendorProductSchema>;
export type InsertReactionProduct = z.infer<typeof insertReactionProductSchema>;

// ============================================================================
// SELECT TYPES
// ============================================================================

export type Compound = typeof compounds.$inferSelect;
export type AnalysisResult = typeof analysisResults.$inferSelect;
export type BatchJob = typeof batchJobs.$inferSelect;
export type Fragment = typeof fragments.$inferSelect;
export type DatabaseSource = typeof databaseSources.$inferSelect;
export type MasterCompound = typeof masterCompounds.$inferSelect;
export type DownloadJob = typeof downloadJobs.$inferSelect;
export type VendorProduct = typeof vendorProducts.$inferSelect;
export type ReactionProduct = typeof reactionProducts.$inferSelect;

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

// Example molecules exported from shared/types.ts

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
