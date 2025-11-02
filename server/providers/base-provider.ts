/**
 * Base interface for external chemical database providers
 */

export interface MoleculeDTO {
  // Unique identifiers
  smiles: string;
  inchiKey: string;
  inchi?: string;
  casNumber?: string;
  
  // Names
  iupacName?: string;
  commonName?: string;
  synonyms?: string[];
  
  // Properties
  molecularFormula?: string;
  molecularWeight?: number;
  monoisotopicMass?: number;
  
  // Metadata
  source: string;
  sourceId?: string;
  sourceUrl?: string;
  confidence: number; // 0-100
}

export interface SearchOptions {
  mode: 'name' | 'cas' | 'smiles' | 'inchi' | 'formula' | 'mass';
  query: string;
  limit?: number;
  offset?: number;
}

export interface ProviderCapabilities {
  supportedModes: ('name' | 'cas' | 'smiles' | 'inchi' | 'formula' | 'mass')[];
  maxResultsPerRequest: number;
  rateLimit: {
    requestsPerSecond: number;
    requestsPerMinute: number;
  };
  requiresAuth: boolean;
  supportsPagination: boolean;
}

export abstract class BaseProvider {
  abstract name: string;
  abstract baseUrl: string;
  abstract capabilities: ProviderCapabilities;
  
  /**
   * Search for molecules using various query modes
   */
  abstract search(options: SearchOptions): Promise<MoleculeDTO[]>;
  
  /**
   * Fetch a single molecule by identifier
   */
  abstract fetchByIdentifier(identifier: string, type: 'cas' | 'smiles' | 'inchi' | 'inchikey'): Promise<MoleculeDTO | null>;
  
  /**
   * Normalize provider-specific response to standard DTO
   */
  protected abstract normalizeResponse(data: any): MoleculeDTO[];
  
  /**
   * Check provider health
   */
  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch(this.baseUrl, { method: 'HEAD', signal: AbortSignal.timeout(5000) });
      return response.ok;
    } catch {
      return false;
    }
  }
}
