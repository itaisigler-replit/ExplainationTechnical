/**
 * HMDB (Human Metabolome Database) API Provider
 * Docs: https://hmdb.ca/
 */

import { BaseProvider, MoleculeDTO, SearchOptions, ProviderCapabilities } from './base-provider';

export class HMDBProvider extends BaseProvider {
  name = 'HMDB';
  baseUrl = 'https://hmdb.ca/metabolites';
  
  capabilities: ProviderCapabilities = {
    supportedModes: ['name', 'cas'],
    maxResultsPerRequest: 50,
    rateLimit: {
      requestsPerSecond: 0.5,
      requestsPerMinute: 20,
    },
    requiresAuth: false,
    supportsPagination: false,
  };

  async search(options: SearchOptions): Promise<MoleculeDTO[]> {
    try {
      const { mode, query, limit = 20 } = options;
      
      // HMDB has a search API endpoint
      const url = `https://hmdb.ca/unearth/q?utf8=✓&query=${encodeURIComponent(query)}&searcher=metabolites&button=`;
      
      const response = await fetch(url, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'MolecuLab/1.0'
        },
        signal: AbortSignal.timeout(15000)
      });
      
      if (!response.ok) {
        return [];
      }
      
      const data = await response.json();
      return this.normalizeResponse(data);
    } catch (error) {
      console.error('HMDB search error:', error);
      return [];
    }
  }

  async fetchByIdentifier(identifier: string, type: 'cas' | 'smiles' | 'inchi' | 'inchikey'): Promise<MoleculeDTO | null> {
    try {
      const results = await this.search({
        mode: type === 'cas' ? 'cas' : 'name',
        query: identifier,
        limit: 1
      });
      
      return results[0] || null;
    } catch (error) {
      console.error('HMDB fetch error:', error);
      return null;
    }
  }

  protected normalizeResponse(data: any): MoleculeDTO[] {
    if (!data || !Array.isArray(data)) {
      return [];
    }
    
    return data.map((item: any) => ({
      smiles: item.smiles || '',
      inchiKey: item.inchikey || '',
      inchi: item.inchi,
      casNumber: item.cas_registry_number,
      iupacName: item.iupac_name,
      commonName: item.name,
      synonyms: item.synonyms || [],
      molecularFormula: item.chemical_formula,
      molecularWeight: item.average_molecular_weight ? parseFloat(item.average_molecular_weight) : undefined,
      monoisotopicMass: item.monisotopic_molecular_weight ? parseFloat(item.monisotopic_molecular_weight) : undefined,
      source: 'HMDB',
      sourceId: item.accession,
      sourceUrl: `https://hmdb.ca/metabolites/${item.accession}`,
      confidence: 85,
    })).filter((mol: MoleculeDTO) => mol.smiles || mol.inchiKey);
  }

  /**
   * HMDB health check - fail fast due to known timeout issues
   * Override base health check to prevent blocking provider status endpoint
   */
  async healthCheck(): Promise<boolean> {
    // HMDB frequently times out (>15s) - return false to mark as disconnected
    // This prevents the provider status endpoint from hanging
    // TODO: Fix HMDB API endpoint or implement working health check
    return false;
  }
}
