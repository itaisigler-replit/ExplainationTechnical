/**
 * Proxy API Service - Orchestrates parallel queries to external databases
 */

import { PubChemProvider } from './providers/pubchem-provider';
import { ChEMBLProvider } from './providers/chembl-provider';
import { HMDBProvider } from './providers/hmdb-provider';
import { ChEBIProvider } from './providers/chebi-provider';
import { COCONUTProvider } from './providers/coconut-provider';
import { MoleculeDTO, SearchOptions, BaseProvider } from './providers/base-provider';
import { LRUCache } from './lru-cache';

interface ProxySearchOptions extends SearchOptions {
  providers?: string[]; // Optional: specify which providers to use
  timeout?: number; // Optional: max time to wait for all providers
}

interface AggregatedResult {
  molecules: MoleculeDTO[];
  metadata: {
    totalResults: number;
    providers: {
      name: string;
      count: number;
      responseTime: number;
      status: 'success' | 'error' | 'timeout';
    }[];
    queryTime: number;
  };
}

export class ProxyAPIService {
  private providers: Map<string, BaseProvider>;
  private cache: LRUCache<MoleculeDTO[]>;

  constructor() {
    this.providers = new Map<string, BaseProvider>();
    this.providers.set('pubchem', new PubChemProvider());
    this.providers.set('chembl', new ChEMBLProvider());
    this.providers.set('hmdb', new HMDBProvider());
    this.providers.set('chebi', new ChEBIProvider());
    this.providers.set('coconut', new COCONUTProvider());
    
    // Bounded LRU cache: max 1000 entries, 15-minute TTL
    this.cache = new LRUCache<MoleculeDTO[]>(1000, 15 * 60 * 1000);
  }

  /**
   * Autocomplete search - returns top suggestions quickly
   */
  async autocomplete(query: string, mode: string, limit: number = 10): Promise<any> {
    const cacheKey = `autocomplete:${mode}:${query}`;
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return { suggestions: cached.slice(0, limit) };
    }

    // Use fastest providers for autocomplete
    const fastProviders = ['pubchem', 'chembl'];
    const providers = Array.from(this.providers.entries())
      .filter(([name]) => fastProviders.includes(name));

    const searchOptions: SearchOptions = {
      query,
      mode: mode as any,
      limit: 20, // Get more to filter
    };

    const results = await Promise.race([
      Promise.all(
        providers.map(async ([name, provider]) => {
          try {
            const molecules = await provider.search(searchOptions);
            return molecules.map(m => ({
              id: `${name}:${m.inchiKey || m.smiles || ''}`,
              name: m.commonName || '',
              cas: m.casNumber || '',
              smiles: m.smiles || '',
              formula: m.molecularFormula || '',
              source: name,
              preview: null, // Would need structure generation
            }));
          } catch {
            return [];
          }
        })
      ),
      new Promise<any[]>(resolve => setTimeout(() => resolve([]), 2000)), // 2s timeout
    ]);

    const suggestions = results
      .flat()
      .filter((s, i, arr) => arr.findIndex(x => x.name === s.name) === i) // Dedupe
      .slice(0, limit);

    // Cache for 5 minutes
    this.cache.set(cacheKey, suggestions);
    
    return { suggestions };
  }

  /**
   * Search across all providers in parallel
   */
  async search(options: ProxySearchOptions): Promise<AggregatedResult> {
    const startTime = Date.now();
    const cacheKey = this.getCacheKey(options);
    
    // Check cache first
    const cached = this.cache.get(cacheKey);
    if (cached) {
      return {
        molecules: cached,
        metadata: {
          totalResults: cached.length,
          providers: [{ name: 'cache', count: cached.length, responseTime: 0, status: 'success' }],
          queryTime: Date.now() - startTime,
        },
      };
    }
    
    // Select providers based on query mode
    const selectedProviders = this.selectProviders(options);
    
    // Execute searches in parallel
    const searchPromises = selectedProviders.map(async ([name, provider]) => {
      const providerStart = Date.now();
      try {
        const results = await Promise.race([
          provider.search(options),
          new Promise<MoleculeDTO[]>((_, reject) => 
            setTimeout(() => reject(new Error('Timeout')), options.timeout || 10000)
          )
        ]);
        
        return {
          name,
          results: results || [],
          responseTime: Date.now() - providerStart,
          status: 'success' as const,
        };
      } catch (error) {
        return {
          name,
          results: [],
          responseTime: Date.now() - providerStart,
          status: error instanceof Error && error.message === 'Timeout' ? 'timeout' as const : 'error' as const,
        };
      }
    });
    
    const providerResults = await Promise.all(searchPromises);
    
    // Aggregate and deduplicate results
    const { molecules, duplicateCount } = this.aggregateResults(providerResults.flatMap(r => r.results));
    
    // Cache results in bounded LRU cache
    this.cache.set(cacheKey, molecules);
    
    return {
      molecules,
      metadata: {
        totalResults: molecules.length + duplicateCount,
        providers: providerResults.map(r => ({
          name: r.name,
          count: r.results.length,
          responseTime: r.responseTime,
          status: r.status,
        })),
        queryTime: Date.now() - startTime,
      },
    };
  }

  /**
   * Fetch a single compound from the best provider
   */
  async fetchCompound(identifier: string, type: 'cas' | 'smiles' | 'inchi' | 'inchikey'): Promise<MoleculeDTO | null> {
    // Try providers in order of reliability
    const providerOrder = ['pubchem', 'chembl', 'hmdb', 'coconut', 'chebi'];
    
    for (const providerName of providerOrder) {
      const provider = this.providers.get(providerName);
      if (!provider) continue;
      
      try {
        const result = await provider.fetchByIdentifier(identifier, type);
        if (result) {
          return result;
        }
      } catch (error) {
        console.error(`Error fetching from ${providerName}:`, error);
        continue;
      }
    }
    
    return null;
  }

  /**
   * Get provider health status with database metadata
   */
  async getProviderStatus(): Promise<{ 
    name: string; 
    healthy: boolean; 
    responseTime: number;
    compoundCount: number;
    description: string;
    status: 'connected' | 'disconnected' | 'timeout';
  }[]> {
    // Database sizes (approximate, from official documentation)
    const databaseSizes: Record<string, { count: number; description: string }> = {
      'pubchem': { 
        count: 119000000, 
        description: 'Largest public chemical database with bioactivity data' 
      },
      'chembl': { 
        count: 2500000, 
        description: 'Bioactive molecules with drug-like properties' 
      },
      'hmdb': { 
        count: 220000, 
        description: 'Human metabolites and endogenous compounds' 
      },
      'chebi': { 
        count: 200000, 
        description: 'Chemical entities of biological interest' 
      },
      'coconut': { 
        count: 727000, 
        description: 'Natural products and plant-derived compounds' 
      },
    };

    const statusPromises = Array.from(this.providers.entries()).map(async ([name, provider]) => {
      const start = Date.now();
      let healthy = false;
      let status: 'connected' | 'disconnected' | 'timeout' = 'disconnected';
      
      try {
        healthy = await provider.healthCheck();
        const responseTime = Date.now() - start;
        
        if (healthy) {
          status = 'connected';
        } else if (responseTime > 5000) {
          status = 'timeout';
        }
        
        return {
          name,
          healthy,
          responseTime: Date.now() - start,
          compoundCount: databaseSizes[name]?.count || 0,
          description: databaseSizes[name]?.description || '',
          status,
        };
      } catch (error) {
        return {
          name,
          healthy: false,
          responseTime: Date.now() - start,
          compoundCount: databaseSizes[name]?.count || 0,
          description: databaseSizes[name]?.description || '',
          status: 'timeout',
        };
      }
    });
    
    return Promise.all(statusPromises);
  }

  /**
   * Get cache statistics
   */
  getCacheStats() {
    return this.cache.getStats();
  }

  /**
   * Clear expired cache entries
   */
  clearExpiredCache() {
    return this.cache.clearExpired();
  }

  /**
   * Select providers based on query mode and capabilities
   */
  private selectProviders(options: ProxySearchOptions): [string, BaseProvider][] {
    const { mode, providers: requestedProviders } = options;
    
    // Known broken providers - exclude from searches to prevent timeouts
    const brokenProviders = ['hmdb', 'chebi', 'coconut'];
    
    // If specific providers requested, use those
    if (requestedProviders && requestedProviders.length > 0) {
      return requestedProviders
        .map(name => [name, this.providers.get(name)] as [string, BaseProvider])
        .filter(([name, provider]) => provider !== undefined && !brokenProviders.includes(name));
    }
    
    // Otherwise, select based on mode capabilities
    const suitable: [string, BaseProvider][] = [];
    
    for (const [name, provider] of Array.from(this.providers.entries())) {
      // Skip broken providers
      if (brokenProviders.includes(name)) {
        continue;
      }
      
      if (provider.capabilities.supportedModes.includes(mode)) {
        suitable.push([name, provider]);
      }
    }
    
    // Prioritize by reliability/completeness
    const priority = ['pubchem', 'chembl', 'coconut', 'hmdb', 'chebi'];
    suitable.sort((a, b) => priority.indexOf(a[0]) - priority.indexOf(b[0]));
    
    return suitable;
  }

  /**
   * Aggregate results and deduplicate by InChIKey
   */
  private aggregateResults(results: MoleculeDTO[]): { molecules: MoleculeDTO[]; duplicateCount: number } {
    const uniqueMap = new Map<string, MoleculeDTO>();
    let duplicateCount = 0;
    
    for (const molecule of results) {
      const key = molecule.inchiKey;
      
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, molecule);
      } else {
        duplicateCount++;
        // Merge with existing entry (prefer higher confidence)
        const existing = uniqueMap.get(key)!;
        if (molecule.confidence > existing.confidence) {
          // Keep higher confidence data but merge synonyms
          molecule.synonyms = [
            ...(molecule.synonyms || []),
            ...(existing.synonyms || []),
          ].filter((v, i, a) => a.indexOf(v) === i);
          uniqueMap.set(key, molecule);
        }
      }
    }
    
    return {
      molecules: Array.from(uniqueMap.values()).sort((a, b) => b.confidence - a.confidence),
      duplicateCount,
    };
  }

  /**
   * Generate cache key from search options
   */
  private getCacheKey(options: ProxySearchOptions): string {
    return `${options.mode}:${options.query}:${options.limit || 20}:${(options.providers || []).join(',')}`;
  }
}

// Singleton instance
export const proxyAPIService = new ProxyAPIService();
