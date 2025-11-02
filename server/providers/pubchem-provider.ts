/**
 * PubChem PUG REST API Provider
 * Docs: https://pubchem.ncbi.nlm.nih.gov/docs/pug-rest
 */

import { BaseProvider, MoleculeDTO, SearchOptions, ProviderCapabilities } from './base-provider';

export class PubChemProvider extends BaseProvider {
  name = 'PubChem';
  baseUrl = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
  
  capabilities: ProviderCapabilities = {
    supportedModes: ['name', 'cas', 'smiles', 'inchi', 'formula'],
    maxResultsPerRequest: 1000,
    rateLimit: {
      requestsPerSecond: 5,
      requestsPerMinute: 400,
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
          url = `${this.baseUrl}/compound/name/${encodeURIComponent(query)}/property/IUPACName,MolecularFormula,MolecularWeight,InChI,InChIKey,IsomericSMILES,MonoisotopicMass/JSON`;
          break;
        case 'cas':
          // PubChem allows CAS search via name endpoint
          url = `${this.baseUrl}/compound/name/${encodeURIComponent(query)}/property/IUPACName,MolecularFormula,MolecularWeight,InChI,InChIKey,IsomericSMILES,MonoisotopicMass/JSON`;
          break;
        case 'smiles':
          url = `${this.baseUrl}/compound/smiles/${encodeURIComponent(query)}/property/IUPACName,MolecularFormula,MolecularWeight,InChI,InChIKey,IsomericSMILES,MonoisotopicMass/JSON`;
          break;
        case 'inchi':
          url = `${this.baseUrl}/compound/inchi/${encodeURIComponent(query)}/property/IUPACName,MolecularFormula,MolecularWeight,InChI,InChIKey,IsomericSMILES,MonoisotopicMass/JSON`;
          break;
        case 'formula':
          url = `${this.baseUrl}/compound/fastformula/${encodeURIComponent(query)}/cids/JSON?MaxRecords=${limit}`;
          // Formula search returns CIDs, need second request for properties
          const cidsResponse = await fetch(url, { signal: AbortSignal.timeout(10000) });
          if (!cidsResponse.ok) return [];
          const cidsData = await cidsResponse.json();
          const cids = cidsData.IdentifierList?.CID || [];
          if (cids.length === 0) return [];
          
          // Batch fetch properties for CIDs
          const propsUrl = `${this.baseUrl}/compound/cid/${cids.slice(0, limit).join(',')}/property/IUPACName,MolecularFormula,MolecularWeight,InChI,InChIKey,IsomericSMILES,MonoisotopicMass/JSON`;
          url = propsUrl;
          break;
        default:
          return [];
      }
      
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      
      if (!response.ok) {
        console.log(`PubChem ${mode} search failed:`, response.status, response.statusText);
        return [];
      }
      
      const data = await response.json();
      const results = this.normalizeResponse(data);
      console.log(`PubChem ${mode} search for "${query}":`, results.length, 'results');
      return results;
    } catch (error) {
      console.error('PubChem search error:', error);
      return [];
    }
  }

  async fetchByIdentifier(identifier: string, type: 'cas' | 'smiles' | 'inchi' | 'inchikey'): Promise<MoleculeDTO | null> {
    try {
      let url: string;
      
      switch (type) {
        case 'cas':
          url = `${this.baseUrl}/compound/name/${encodeURIComponent(identifier)}/property/IUPACName,MolecularFormula,MolecularWeight,InChI,InChIKey,IsomericSMILES,MonoisotopicMass/JSON`;
          break;
        case 'smiles':
          url = `${this.baseUrl}/compound/smiles/${encodeURIComponent(identifier)}/property/IUPACName,MolecularFormula,MolecularWeight,InChI,InChIKey,IsomericSMILES,MonoisotopicMass/JSON`;
          break;
        case 'inchi':
          url = `${this.baseUrl}/compound/inchi/${encodeURIComponent(identifier)}/property/IUPACName,MolecularFormula,MolecularWeight,InChI,InChIKey,IsomericSMILES,MonoisotopicMass/JSON`;
          break;
        case 'inchikey':
          url = `${this.baseUrl}/compound/inchikey/${identifier}/property/IUPACName,MolecularFormula,MolecularWeight,InChI,InChIKey,IsomericSMILES,MonoisotopicMass/JSON`;
          break;
      }
      
      const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
      
      if (!response.ok) {
        return null;
      }
      
      const data = await response.json();
      const results = this.normalizeResponse(data);
      return results[0] || null;
    } catch (error) {
      console.error('PubChem fetch error:', error);
      return null;
    }
  }

  protected normalizeResponse(data: any): MoleculeDTO[] {
    if (!data || !data.PropertyTable || !data.PropertyTable.Properties) {
      return [];
    }
    
    return data.PropertyTable.Properties.map((prop: any) => ({
      smiles: prop.IsomericSMILES || prop.SMILES || prop.CanonicalSMILES || '',
      inchiKey: prop.InChIKey || '',
      inchi: prop.InChI,
      iupacName: prop.IUPACName,
      molecularFormula: prop.MolecularFormula,
      molecularWeight: parseFloat(prop.MolecularWeight) || 0,
      monoisotopicMass: parseFloat(prop.MonoisotopicMass) || 0,
      source: 'PubChem',
      sourceId: prop.CID?.toString(),
      sourceUrl: prop.CID ? `https://pubchem.ncbi.nlm.nih.gov/compound/${prop.CID}` : undefined,
      confidence: 95, // High confidence for PubChem data
    })).filter((mol: MoleculeDTO) => mol.smiles && mol.inchiKey);
  }
}
