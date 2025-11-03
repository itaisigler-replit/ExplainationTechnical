/**
 * ChEBI (Chemical Entities of Biological Interest) Provider
 * Docs: https://www.ebi.ac.uk/chebi/webServices.do
 */

import { BaseProvider, MoleculeDTO, SearchOptions, ProviderCapabilities } from './base-provider';

export class ChEBIProvider extends BaseProvider {
  name = 'ChEBI';
  baseUrl = 'https://www.ebi.ac.uk/webservices/chebi/2.0/test';
  
  capabilities: ProviderCapabilities = {
    supportedModes: ['name', 'formula'],
    maxResultsPerRequest: 100,
    rateLimit: {
      requestsPerSecond: 1,
      requestsPerMinute: 60,
    },
    requiresAuth: false,
    supportsPagination: true,
  };

  async search(options: SearchOptions): Promise<MoleculeDTO[]> {
    try {
      const { mode, query, limit = 20 } = options;
      
      // ChEBI uses SOAP/REST hybrid - we'll use the getLiteEntity endpoint
      let searchUrl: string;
      
      if (mode === 'name') {
        searchUrl = `${this.baseUrl}/getLiteEntity?search=${encodeURIComponent(query)}&searchCategory=CHEBI%20NAME&maximumResults=${limit}&stars=ALL`;
      } else if (mode === 'formula') {
        searchUrl = `${this.baseUrl}/getLiteEntity?search=${encodeURIComponent(query)}&searchCategory=FORMULA&maximumResults=${limit}&stars=ALL`;
      } else {
        return [];
      }
      
      const response = await fetch(searchUrl, {
        headers: { 'Accept': 'application/json' },
        signal: AbortSignal.timeout(15000)
      });
      
      if (!response.ok) {
        return [];
      }
      
      const data = await response.json();
      return this.normalizeResponse(data);
    } catch (error) {
      console.error('ChEBI search error:', error);
      return [];
    }
  }

  async fetchByIdentifier(identifier: string, type: 'cas' | 'smiles' | 'inchi' | 'inchikey'): Promise<MoleculeDTO | null> {
    try {
      // ChEBI primarily searches by name
      const results = await this.search({
        mode: 'name',
        query: identifier,
        limit: 1
      });
      
      return results[0] || null;
    } catch (error) {
      console.error('ChEBI fetch error:', error);
      return null;
    }
  }

  protected normalizeResponse(data: any): MoleculeDTO[] {
    if (!data || !data.ListElement) {
      return [];
    }
    
    const elements = Array.isArray(data.ListElement) ? data.ListElement : [data.ListElement];
    
    return elements.map((item: any) => ({
      smiles: item.smiles || '',
      inchiKey: item.inchiKey || '',
      inchi: item.inchi,
      iupacName: item.chebiAsciiName,
      commonName: item.chebiId,
      molecularFormula: item.Formulae,
      source: 'ChEBI',
      sourceId: item.chebiId,
      sourceUrl: `https://www.ebi.ac.uk/chebi/searchId.do?chebiId=${item.chebiId}`,
      confidence: 85,
    })).filter((mol: MoleculeDTO) => mol.smiles || mol.inchiKey);
  }

  /**
   * ChEBI health check - fail fast due to test endpoint issues
   * Override base health check to prevent blocking provider status endpoint
   */
  async healthCheck(): Promise<boolean> {
    // ChEBI test endpoint returns 500 errors - return false to mark as disconnected
    // This prevents the provider status endpoint from hanging
    // TODO: Find working ChEBI health check endpoint or fix API integration
    return false;
  }
}
