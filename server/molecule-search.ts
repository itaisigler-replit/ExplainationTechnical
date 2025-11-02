import { db } from "./db";
import { masterCompounds, databaseSources } from "@shared/schema";
import { eq, like, and, or, sql, ilike, desc } from "drizzle-orm";

export interface SearchOptions {
  mode: 'name' | 'cas' | 'smiles' | 'inchi' | 'inchikey' | 'formula' | 'fuzzy';
  query: string;
  limit?: number;
  offset?: number;
  filters?: {
    sourceId?: number;
    minMass?: number;
    maxMass?: number;
  };
}

export interface SearchResult {
  id: number;
  iupacName: string | null;
  casNumber: string | null;
  molecularFormula: string | null;
  smiles: string;
  inchiKey: string;
  monoisotopicMass: string | null;
  sourceName?: string;
  similarity?: number;
}

export class MoleculeSearchEngine {
  /**
   * Search molecules by exact name
   */
  async searchByName(query: string, limit: number = 100): Promise<SearchResult[]> {
    const results = await db
      .select({
        id: masterCompounds.id,
        iupacName: masterCompounds.iupacName,
        casNumber: masterCompounds.casNumber,
        molecularFormula: masterCompounds.molecularFormula,
        smiles: masterCompounds.smiles,
        inchiKey: masterCompounds.inchiKey,
        monoisotopicMass: masterCompounds.monoisotopicMass,
        sourceName: databaseSources.name,
      })
      .from(masterCompounds)
      .leftJoin(databaseSources, eq(masterCompounds.sourceId, databaseSources.id))
      .where(ilike(masterCompounds.iupacName, `%${query}%`))
      .limit(limit);

    return results.map(r => ({
      ...r,
      iupacName: r.iupacName || null,
      casNumber: r.casNumber || null,
      molecularFormula: r.molecularFormula || null,
      monoisotopicMass: r.monoisotopicMass || null,
    }));
  }

  /**
   * Search molecules by CAS number
   */
  async searchByCAS(cas: string): Promise<SearchResult | null> {
    const results = await db
      .select({
        id: masterCompounds.id,
        iupacName: masterCompounds.iupacName,
        casNumber: masterCompounds.casNumber,
        molecularFormula: masterCompounds.molecularFormula,
        smiles: masterCompounds.smiles,
        inchiKey: masterCompounds.inchiKey,
        monoisotopicMass: masterCompounds.monoisotopicMass,
        sourceName: databaseSources.name,
      })
      .from(masterCompounds)
      .leftJoin(databaseSources, eq(masterCompounds.sourceId, databaseSources.id))
      .where(eq(masterCompounds.casNumber, cas))
      .limit(1);

    if (results.length === 0) return null;

    const r = results[0];
    return {
      ...r,
      iupacName: r.iupacName || null,
      casNumber: r.casNumber || null,
      molecularFormula: r.molecularFormula || null,
      monoisotopicMass: r.monoisotopicMass || null,
    };
  }

  /**
   * Search molecules by SMILES
   */
  async searchBySMILES(smiles: string): Promise<SearchResult | null> {
    const results = await db
      .select({
        id: masterCompounds.id,
        iupacName: masterCompounds.iupacName,
        casNumber: masterCompounds.casNumber,
        molecularFormula: masterCompounds.molecularFormula,
        smiles: masterCompounds.smiles,
        inchiKey: masterCompounds.inchiKey,
        monoisotopicMass: masterCompounds.monoisotopicMass,
        sourceName: databaseSources.name,
      })
      .from(masterCompounds)
      .leftJoin(databaseSources, eq(masterCompounds.sourceId, databaseSources.id))
      .where(eq(masterCompounds.smiles, smiles))
      .limit(1);

    if (results.length === 0) return null;

    const r = results[0];
    return {
      ...r,
      iupacName: r.iupacName || null,
      casNumber: r.casNumber || null,
      molecularFormula: r.molecularFormula || null,
      monoisotopicMass: r.monoisotopicMass || null,
    };
  }

  /**
   * Search molecules by InChIKey
   */
  async searchByInChIKey(inchiKey: string): Promise<SearchResult | null> {
    const results = await db
      .select({
        id: masterCompounds.id,
        iupacName: masterCompounds.iupacName,
        casNumber: masterCompounds.casNumber,
        molecularFormula: masterCompounds.molecularFormula,
        smiles: masterCompounds.smiles,
        inchiKey: masterCompounds.inchiKey,
        monoisotopicMass: masterCompounds.monoisotopicMass,
        sourceName: databaseSources.name,
      })
      .from(masterCompounds)
      .leftJoin(databaseSources, eq(masterCompounds.sourceId, databaseSources.id))
      .where(eq(masterCompounds.inchiKey, inchiKey))
      .limit(1);

    if (results.length === 0) return null;

    const r = results[0];
    return {
      ...r,
      iupacName: r.iupacName || null,
      casNumber: r.casNumber || null,
      molecularFormula: r.molecularFormula || null,
      monoisotopicMass: r.monoisotopicMass || null,
    };
  }

  /**
   * Search molecules by molecular formula
   */
  async searchByFormula(formula: string, limit: number = 100): Promise<SearchResult[]> {
    const results = await db
      .select({
        id: masterCompounds.id,
        iupacName: masterCompounds.iupacName,
        casNumber: masterCompounds.casNumber,
        molecularFormula: masterCompounds.molecularFormula,
        smiles: masterCompounds.smiles,
        inchiKey: masterCompounds.inchiKey,
        monoisotopicMass: masterCompounds.monoisotopicMass,
        sourceName: databaseSources.name,
      })
      .from(masterCompounds)
      .leftJoin(databaseSources, eq(masterCompounds.sourceId, databaseSources.id))
      .where(eq(masterCompounds.molecularFormula, formula))
      .limit(limit);

    return results.map(r => ({
      ...r,
      iupacName: r.iupacName || null,
      casNumber: r.casNumber || null,
      molecularFormula: r.molecularFormula || null,
      monoisotopicMass: r.monoisotopicMass || null,
    }));
  }

  /**
   * Fuzzy search molecules by name using trigram similarity
   */
  async fuzzySearchByName(query: string, limit: number = 50): Promise<SearchResult[]> {
    // Use ILIKE for partial matching (PostgreSQL's case-insensitive LIKE)
    const results = await db
      .select({
        id: masterCompounds.id,
        iupacName: masterCompounds.iupacName,
        casNumber: masterCompounds.casNumber,
        molecularFormula: masterCompounds.molecularFormula,
        smiles: masterCompounds.smiles,
        inchiKey: masterCompounds.inchiKey,
        monoisotopicMass: masterCompounds.monoisotopicMass,
        sourceName: databaseSources.name,
      })
      .from(masterCompounds)
      .leftJoin(databaseSources, eq(masterCompounds.sourceId, databaseSources.id))
      .where(ilike(masterCompounds.iupacName, `%${query}%`))
      .limit(limit);

    return results.map(r => ({
      ...r,
      iupacName: r.iupacName || null,
      casNumber: r.casNumber || null,
      molecularFormula: r.molecularFormula || null,
      monoisotopicMass: r.monoisotopicMass || null,
    }));
  }

  /**
   * Universal search function
   */
  async search(options: SearchOptions): Promise<SearchResult[]> {
    switch (options.mode) {
      case 'name':
        return this.searchByName(options.query, options.limit);
      case 'cas':
        const casResult = await this.searchByCAS(options.query);
        return casResult ? [casResult] : [];
      case 'smiles':
        const smilesResult = await this.searchBySMILES(options.query);
        return smilesResult ? [smilesResult] : [];
      case 'inchikey':
        const inchikeyResult = await this.searchByInChIKey(options.query);
        return inchikeyResult ? [inchikeyResult] : [];
      case 'formula':
        return this.searchByFormula(options.query, options.limit);
      case 'fuzzy':
        return this.fuzzySearchByName(options.query, options.limit);
      default:
        return [];
    }
  }

  /**
   * Get database statistics
   */
  async getStatistics() {
    try {
      const totalCompounds = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(masterCompounds);

      const sourceStats = await db
        .select({
          source: databaseSources.name,
          count: sql<number>`count(*)::int`,
        })
        .from(masterCompounds)
        .leftJoin(databaseSources, eq(masterCompounds.sourceId, databaseSources.id))
        .groupBy(databaseSources.name);

      return {
        totalCompounds: totalCompounds?.[0]?.count || 0,
        bySource: sourceStats || [],
      };
    } catch (error) {
      console.error("Error getting statistics:", error);
      return {
        totalCompounds: 0,
        bySource: [],
      };
    }
  }
}
