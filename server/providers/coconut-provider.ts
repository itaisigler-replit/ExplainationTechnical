/**
 * COCONUT (COlleCtion of Open Natural prodUcTs) Provider
 * Docs: https://coconut.naturalproducts.net/
 */

import { BaseProvider, MoleculeDTO, SearchOptions, ProviderCapabilities } from './base-provider';

export class COCONUTProvider extends BaseProvider {
  name = 'COCONUT';
  baseUrl = 'https://coconut.naturalproducts.net/api/v1';
  
  capabilities: ProviderCapabilities = {
    supportedModes: ['name', 'smiles', 'inchi'],
    maxResultsPerRequest: 100,
    rateLimit: {
      requestsPerSecond: 2,
      requestsPerMinute: 100,
    },
    requiresAuth: false,
    supportsPagination: true,
  };

  async search(options: SearchOptions): Promise<MoleculeDTO[]> {
    try {
      const { mode, query, limit = 20 } = options;
      
      let url: string;
      
      switch (mode) {
        case 'name':
          url = `${this.baseUrl}/search?query=${encodeURIComponent(query)}&type=name&size=${limit}`;
          break;
        case 'smiles':
          url = `${this.baseUrl}/search?query=${encodeURIComponent(query)}&type=smiles&size=${limit}`;
          break;
        case 'inchi':
          url = `${this.baseUrl}/search?query=${encodeURIComponent(query)}&type=inchi&size=${limit}`;
          break;
        default:
          return [];
      }
      
      const response = await fetch(url, {
        headers: { 'Accept': 'application/json' },
        signal: AbortSignal.timeout(15000)
      });
      
      if (!response.ok) {
        return [];
      }
      
      const data = await response.json();
      return this.normalizeResponse(data);
    } catch (error) {
      console.error('COCONUT search error:', error);
      return [];
    }
  }

  async fetchByIdentifier(identifier: string, type: 'cas' | 'smiles' | 'inchi' | 'inchikey'): Promise<MoleculeDTO | null> {
    try {
      let searchMode: 'name' | 'smiles' | 'inchi' | 'formula' | 'mass' = 'name';
      
      if (type === 'smiles') searchMode = 'smiles';
      else if (type === 'inchi') searchMode = 'inchi';
      
      const results = await this.search({
        mode: searchMode,
        query: identifier,
        limit: 1
      });
      
      return results[0] || null;
    } catch (error) {
      console.error('COCONUT fetch error:', error);
      return null;
    }
  }

  protected normalizeResponse(data: any): MoleculeDTO[] {
    if (!data || !data.results) {
      return [];
    }
    
    return data.results.map((item: any) => ({
      smiles: item.smiles || item.canonical_smiles || '',
      inchiKey: item.inchikey || '',
      inchi: item.inchi,
      iupacName: item.iupac_name,
      commonName: item.name,
      synonyms: item.synonyms || [],
      molecularFormula: item.molecular_formula,
      molecularWeight: item.molecular_weight,
      source: 'COCONUT',
      sourceId: item.coconut_id,
      sourceUrl: `https://coconut.naturalproducts.net/compound/${item.coconut_id}`,
      confidence: 80,
    })).filter((mol: MoleculeDTO) => mol.smiles && mol.inchiKey);
  }

  /**
   * COCONUT health check - fail fast due to API endpoint issues
   * Override base health check to prevent blocking provider status endpoint
   */
  async healthCheck(): Promise<boolean> {
    // COCONUT API returns "route not found" errors - return false to mark as disconnected
    // This prevents the provider status endpoint from hanging
    // TODO: Fix COCONUT API endpoint URL or implement working health check
    return false;
  }
}
