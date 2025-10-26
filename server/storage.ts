import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq, and, desc } from "drizzle-orm";
import {
  compounds,
  analysisResults,
  batchJobs,
  fragments,
  type Compound,
  type AnalysisResult,
  type BatchJob,
  type Fragment,
  type InsertCompound,
  type InsertAnalysisResult,
  type InsertBatchJob,
  type InsertFragment,
} from "@shared/schema";

// ============================================================================
// STORAGE INTERFACE
// ============================================================================

export interface IStorage {
  // Compound operations
  createCompound(data: InsertCompound): Promise<Compound>;
  getCompound(id: number): Promise<Compound | undefined>;
  updateCompound(id: number, data: Partial<InsertCompound>): Promise<Compound | undefined>;
  listCompounds(): Promise<Compound[]>;
  deleteCompound(id: number): Promise<boolean>;

  // Analysis result operations
  createAnalysisResult(data: InsertAnalysisResult): Promise<AnalysisResult>;
  getAnalysisResult(id: number): Promise<AnalysisResult | undefined>;
  getAnalysisResultsByCompound(compoundId: number): Promise<AnalysisResult[]>;
  listAnalysisResults(): Promise<AnalysisResult[]>;
  deleteAnalysisResult(id: number): Promise<boolean>;

  // Batch job operations
  createBatchJob(data: InsertBatchJob): Promise<BatchJob>;
  getBatchJob(id: number): Promise<BatchJob | undefined>;
  updateBatchJob(id: number, data: Partial<InsertBatchJob>): Promise<BatchJob | undefined>;
  listBatchJobs(): Promise<BatchJob[]>;
  deleteBatchJob(id: number): Promise<boolean>;

  // Fragment operations
  createFragment(data: InsertFragment): Promise<Fragment>;
  getFragment(id: number): Promise<Fragment | undefined>;
  getFragmentsByAnalysisResult(analysisResultId: number): Promise<Fragment[]>;
  listFragments(): Promise<Fragment[]>;
  deleteFragment(id: number): Promise<boolean>;
}

// ============================================================================
// IN-MEMORY STORAGE IMPLEMENTATION
// ============================================================================

export class MemStorage implements IStorage {
  private compounds: Map<number, Compound> = new Map();
  private analysisResults: Map<number, AnalysisResult> = new Map();
  private batchJobs: Map<number, BatchJob> = new Map();
  private fragments: Map<number, Fragment> = new Map();
  
  private compoundIdCounter = 1;
  private analysisResultIdCounter = 1;
  private batchJobIdCounter = 1;
  private fragmentIdCounter = 1;

  // Compound operations
  async createCompound(data: InsertCompound): Promise<Compound> {
    const compound: Compound = {
      id: this.compoundIdCounter++,
      iupacName: data.iupacName,
      commonNames: data.commonNames || [],
      casNumber: data.casNumber || null,
      molecularFormula: data.molecularFormula,
      smiles: data.smiles,
      inchi: data.inchi || null,
      monoisotopicMass: String(data.monoisotopicMass),
      averageMolecularWeight: String(data.averageMolecularWeight),
      nominalMass: data.nominalMass,
      createdAt: new Date(),
    };
    this.compounds.set(compound.id, compound);
    return compound;
  }

  async getCompound(id: number): Promise<Compound | undefined> {
    return this.compounds.get(id);
  }

  async updateCompound(id: number, data: Partial<InsertCompound>): Promise<Compound | undefined> {
    const compound = this.compounds.get(id);
    if (!compound) return undefined;

    const updated: Compound = {
      ...compound,
      ...(data.iupacName !== undefined && { iupacName: data.iupacName }),
      ...(data.commonNames !== undefined && { commonNames: data.commonNames }),
      ...(data.casNumber !== undefined && { casNumber: data.casNumber }),
      ...(data.molecularFormula !== undefined && { molecularFormula: data.molecularFormula }),
      ...(data.smiles !== undefined && { smiles: data.smiles }),
      ...(data.inchi !== undefined && { inchi: data.inchi }),
      ...(data.monoisotopicMass !== undefined && { monoisotopicMass: String(data.monoisotopicMass) }),
      ...(data.averageMolecularWeight !== undefined && { averageMolecularWeight: String(data.averageMolecularWeight) }),
      ...(data.nominalMass !== undefined && { nominalMass: data.nominalMass }),
    };
    this.compounds.set(id, updated);
    return updated;
  }

  async listCompounds(): Promise<Compound[]> {
    return Array.from(this.compounds.values());
  }

  async deleteCompound(id: number): Promise<boolean> {
    return this.compounds.delete(id);
  }

  // Analysis result operations
  async createAnalysisResult(data: InsertAnalysisResult): Promise<AnalysisResult> {
    const result: AnalysisResult = {
      id: this.analysisResultIdCounter++,
      compoundId: data.compoundId,
      analysisType: data.analysisType,
      predictedFragments: data.predictedFragments || [],
      predictedAdducts: data.predictedAdducts || [],
      isotopePattern: data.isotopePattern || [],
      createdAt: new Date(),
    };
    this.analysisResults.set(result.id, result);
    return result;
  }

  async getAnalysisResult(id: number): Promise<AnalysisResult | undefined> {
    return this.analysisResults.get(id);
  }

  async getAnalysisResultsByCompound(compoundId: number): Promise<AnalysisResult[]> {
    return Array.from(this.analysisResults.values()).filter(
      result => result.compoundId === compoundId
    );
  }

  async listAnalysisResults(): Promise<AnalysisResult[]> {
    return Array.from(this.analysisResults.values());
  }

  async deleteAnalysisResult(id: number): Promise<boolean> {
    return this.analysisResults.delete(id);
  }

  // Batch job operations
  async createBatchJob(data: InsertBatchJob): Promise<BatchJob> {
    const job: BatchJob = {
      id: this.batchJobIdCounter++,
      status: data.status || "pending",
      totalCompounds: data.totalCompounds || 0,
      processedCompounds: data.processedCompounds || 0,
      inputFormat: data.inputFormat,
      results: data.results || null,
      errorMessage: data.errorMessage || null,
      createdAt: new Date(),
      completedAt: data.completedAt || null,
    };
    this.batchJobs.set(job.id, job);
    return job;
  }

  async getBatchJob(id: number): Promise<BatchJob | undefined> {
    return this.batchJobs.get(id);
  }

  async updateBatchJob(id: number, data: Partial<InsertBatchJob>): Promise<BatchJob | undefined> {
    const job = this.batchJobs.get(id);
    if (!job) return undefined;

    const updated: BatchJob = {
      ...job,
      ...(data.status !== undefined && { status: data.status }),
      ...(data.totalCompounds !== undefined && { totalCompounds: data.totalCompounds }),
      ...(data.processedCompounds !== undefined && { processedCompounds: data.processedCompounds }),
      ...(data.inputFormat !== undefined && { inputFormat: data.inputFormat }),
      ...(data.results !== undefined && { results: data.results }),
      ...(data.errorMessage !== undefined && { errorMessage: data.errorMessage }),
      ...(data.completedAt !== undefined && { completedAt: data.completedAt }),
    };
    this.batchJobs.set(id, updated);
    return updated;
  }

  async listBatchJobs(): Promise<BatchJob[]> {
    return Array.from(this.batchJobs.values());
  }

  async deleteBatchJob(id: number): Promise<boolean> {
    return this.batchJobs.delete(id);
  }

  // Fragment operations
  async createFragment(data: InsertFragment): Promise<Fragment> {
    const fragment: Fragment = {
      id: this.fragmentIdCounter++,
      analysisResultId: data.analysisResultId,
      fragmentType: data.fragmentType,
      mzValue: String(data.mzValue),
      formula: data.formula,
      intensityPrediction: data.intensityPrediction || null,
      description: data.description || null,
    };
    this.fragments.set(fragment.id, fragment);
    return fragment;
  }

  async getFragment(id: number): Promise<Fragment | undefined> {
    return this.fragments.get(id);
  }

  async getFragmentsByAnalysisResult(analysisResultId: number): Promise<Fragment[]> {
    return Array.from(this.fragments.values()).filter(
      fragment => fragment.analysisResultId === analysisResultId
    );
  }

  async listFragments(): Promise<Fragment[]> {
    return Array.from(this.fragments.values());
  }

  async deleteFragment(id: number): Promise<boolean> {
    return this.fragments.delete(id);
  }
}

// ============================================================================
// DATABASE STORAGE IMPLEMENTATION
// ============================================================================

export class DbStorage implements IStorage {
  private db: ReturnType<typeof drizzle>;

  constructor() {
    const sql = neon(process.env.DATABASE_URL!);
    this.db = drizzle(sql);
  }

  // Compound operations
  async createCompound(data: InsertCompound): Promise<Compound> {
    const insertData = {
      ...data,
      monoisotopicMass: String(data.monoisotopicMass),
      averageMolecularWeight: String(data.averageMolecularWeight),
    };
    
    const result = await this.db.insert(compounds).values(insertData).returning();
    
    if (result && result.length > 0) {
      return result[0];
    }
    
    const [compound] = await this.db
      .select()
      .from(compounds)
      .where(eq(compounds.smiles, data.smiles))
      .orderBy(desc(compounds.id))
      .limit(1);
    
    return compound;
  }

  async getCompound(id: number): Promise<Compound | undefined> {
    const [compound] = await this.db.select().from(compounds).where(eq(compounds.id, id));
    return compound;
  }

  async updateCompound(id: number, data: Partial<InsertCompound>): Promise<Compound | undefined> {
    const updateData: any = { ...data };
    if (data.monoisotopicMass !== undefined) {
      updateData.monoisotopicMass = String(data.monoisotopicMass);
    }
    if (data.averageMolecularWeight !== undefined) {
      updateData.averageMolecularWeight = String(data.averageMolecularWeight);
    }
    const [compound] = await this.db
      .update(compounds)
      .set(updateData)
      .where(eq(compounds.id, id))
      .returning();
    return compound;
  }

  async listCompounds(): Promise<Compound[]> {
    return await this.db.select().from(compounds);
  }

  async deleteCompound(id: number): Promise<boolean> {
    const result = await this.db.delete(compounds).where(eq(compounds.id, id)).returning();
    return result.length > 0;
  }

  // Analysis result operations
  async createAnalysisResult(data: InsertAnalysisResult): Promise<AnalysisResult> {
    const resultArray = await this.db.insert(analysisResults).values(data).returning();
    
    if (resultArray && resultArray.length > 0) {
      return resultArray[0];
    }
    
    const [result] = await this.db
      .select()
      .from(analysisResults)
      .where(eq(analysisResults.compoundId, data.compoundId))
      .orderBy(desc(analysisResults.id))
      .limit(1);
    
    return result;
  }

  async getAnalysisResult(id: number): Promise<AnalysisResult | undefined> {
    const [result] = await this.db.select().from(analysisResults).where(eq(analysisResults.id, id));
    return result;
  }

  async getAnalysisResultsByCompound(compoundId: number): Promise<AnalysisResult[]> {
    return await this.db
      .select()
      .from(analysisResults)
      .where(eq(analysisResults.compoundId, compoundId));
  }

  async listAnalysisResults(): Promise<AnalysisResult[]> {
    return await this.db.select().from(analysisResults);
  }

  async deleteAnalysisResult(id: number): Promise<boolean> {
    const result = await this.db.delete(analysisResults).where(eq(analysisResults.id, id)).returning();
    return result.length > 0;
  }

  // Batch job operations
  async createBatchJob(data: InsertBatchJob): Promise<BatchJob> {
    const resultArray = await this.db.insert(batchJobs).values(data).returning();
    
    if (resultArray && resultArray.length > 0) {
      return resultArray[0];
    }
    
    const [job] = await this.db
      .select()
      .from(batchJobs)
      .orderBy(desc(batchJobs.id))
      .limit(1);
    
    return job;
  }

  async getBatchJob(id: number): Promise<BatchJob | undefined> {
    const [job] = await this.db.select().from(batchJobs).where(eq(batchJobs.id, id));
    return job;
  }

  async updateBatchJob(id: number, data: Partial<InsertBatchJob>): Promise<BatchJob | undefined> {
    const [job] = await this.db
      .update(batchJobs)
      .set(data)
      .where(eq(batchJobs.id, id))
      .returning();
    return job;
  }

  async listBatchJobs(): Promise<BatchJob[]> {
    return await this.db.select().from(batchJobs);
  }

  async deleteBatchJob(id: number): Promise<boolean> {
    const result = await this.db.delete(batchJobs).where(eq(batchJobs.id, id)).returning();
    return result.length > 0;
  }

  // Fragment operations
  async createFragment(data: InsertFragment): Promise<Fragment> {
    const insertData = {
      ...data,
      mzValue: String(data.mzValue),
    };
    
    const resultArray = await this.db.insert(fragments).values(insertData).returning();
    
    if (resultArray && resultArray.length > 0) {
      return resultArray[0];
    }
    
    const [fragment] = await this.db
      .select()
      .from(fragments)
      .where(eq(fragments.analysisResultId, data.analysisResultId))
      .orderBy(desc(fragments.id))
      .limit(1);
    
    return fragment;
  }

  async getFragment(id: number): Promise<Fragment | undefined> {
    const [fragment] = await this.db.select().from(fragments).where(eq(fragments.id, id));
    return fragment;
  }

  async getFragmentsByAnalysisResult(analysisResultId: number): Promise<Fragment[]> {
    return await this.db
      .select()
      .from(fragments)
      .where(eq(fragments.analysisResultId, analysisResultId));
  }

  async listFragments(): Promise<Fragment[]> {
    return await this.db.select().from(fragments);
  }

  async deleteFragment(id: number): Promise<boolean> {
    const result = await this.db.delete(fragments).where(eq(fragments.id, id)).returning();
    return result.length > 0;
  }
}

// ============================================================================
// STORAGE INSTANCE (default to in-memory for now)
// ============================================================================

// Use DbStorage if DATABASE_URL is available, otherwise use MemStorage
export const storage: IStorage = process.env.DATABASE_URL
  ? new DbStorage()
  : new MemStorage();
