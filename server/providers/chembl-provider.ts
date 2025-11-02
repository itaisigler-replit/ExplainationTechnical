/**
 * ChEMBL REST API Provider
 * Docs: https://chembl.gitbook.io/chembl-interface-documentation/web-services/chembl-data-web-services
 */

import { BaseProvider, MoleculeDTO, SearchOptions, ProviderCapabilities } from './base-provider';

export class ChEMBLProvider extends BaseProvider {
  name = 'ChEMBL';
  baseUrl = 'https://www.ebi.ac.uk/chembl/api/data';
  
  capabilities: ProviderCapabilities = {
    supportedModes: ['name', 'smiles', 'inchi'],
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
      
      let url: string;
      
      switch (mode) {
        case 'name':
          // Search by molecule name/synonym
          url = `${this.baseUrl}/molecule/search.json?q=${encodeURIComponent(query)}&limit=${limit}`;
          break;
        case 'smiles':
          // Exact structure search
          url = `${this.baseUrl}/molecule/search.json?molecule_structures__canonical_smiles__flexmatch=${encodeURIComponent(query)}&limit=${limit}`;
          break;
        case 'inchi':
          // Search by InChI
          url = `${this.baseUrl}/molecule/search.json?molecule_structures__standard_inchi=${encodeURIComponent(query)}&limit=${limit}`;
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
      console.error('ChEMBL search error:', error);
      return [];
    }
  }

  async fetchByIdentifier(identifier: string, type: 'cas' | 'smiles' | 'inchi' | 'inchikey'): Promise<MoleculeDTO | null> {
    try {
      let url: string;
      
      switch (type) {
        case 'smiles':
          url = `${this.baseUrl}/molecule/search.json?molecule_structures__canonical_smiles__flexmatch=${encodeURIComponent(identifier)}&limit=1`;
          break;
        case 'inchi':
          url = `${this.baseUrl}/molecule/search.json?molecule_structures__standard_inchi=${encodeURIComponent(identifier)}&limit=1`;
          break;
        case 'inchikey':
          url = `${this.baseUrl}/molecule/search.json?molecule_structures__standard_inchi_key=${identifier}&limit=1`;
          break;
        default:
          return null;
      }
      
      const response = await fetch(url, { 
        headers: { 'Accept': 'application/json' },
        signal: AbortSignal.timeout(10000) 
      });
      
      if (!response.ok) {
        return null;
      }
      
      const data = await response.json();
      const results = this.normalizeResponse(data);
      return results[0] || null;
    } catch (error) {
      console.error('ChEMBL fetch error:', error);
      return null;
    }
  }

  protected normalizeResponse(data: any): MoleculeDTO[] {
    if (!data || !data.molecules) {
      return [];
    }
    
    return data.molecules.map((mol: any) => ({
      smiles: mol.molecule_structures?.canonical_smiles || '',
      inchiKey: mol.molecule_structures?.standard_inchi_key || '',
      inchi: mol.molecule_structures?.standard_inchi,
      iupacName: mol.pref_name,
      commonName: mol.molecule_synonyms?.[0]?.molecule_synonym,
      synonyms: mol.molecule_synonyms?.map((s: any) => s.molecule_synonym) || [],
      molecularFormula: mol.molecule_properties?.full_molformula,
      molecularWeight: mol.molecule_properties?.full_mwt,
      source: 'ChEMBL',
      sourceId: mol.molecule_chembl_id,
      sourceUrl: `https://www.ebi.ac.uk/chembl/compound_report_card/${mol.molecule_chembl_id}`,
      confidence: 90,
    })).filter((mol: MoleculeDTO) => mol.smiles && mol.inchiKey);
  }
}
