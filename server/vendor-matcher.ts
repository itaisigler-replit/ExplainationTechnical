import { db } from "./db";
import { vendorProducts, masterCompounds } from "@shared/schema";
import { eq, like, and, or, sql } from "drizzle-orm";

export interface VendorMatch {
  vendorName: string;
  catalogNumber: string;
  productName: string;
  casNumber: string | null;
  purity: string | null;
  price: string | null;
  currency: string | null;
  availability: string | null;
  productUrl: string | null;
  matchType: 'exact_cas' | 'exact_smiles' | 'exact_name' | 'fuzzy_name';
  confidence: number;
}

export class VendorMatcher {
  /**
   * Search vendor products by CAS number (highest confidence)
   */
  async searchByCAS(cas: string): Promise<VendorMatch[]> {
    const products = await db
      .select()
      .from(vendorProducts)
      .where(eq(vendorProducts.casNumber, cas))
      .limit(50);

    return products.map(p => ({
      vendorName: p.vendorName,
      catalogNumber: p.catalogNumber,
      productName: p.productName,
      casNumber: p.casNumber,
      purity: p.purity,
      price: p.price?.toString() || null,
      currency: p.currency,
      availability: p.availability,
      productUrl: p.productUrl,
      matchType: 'exact_cas' as const,
      confidence: 100,
    }));
  }

  /**
   * Search vendor products by SMILES (high confidence)
   */
  async searchBySMILES(smiles: string): Promise<VendorMatch[]> {
    const products = await db
      .select()
      .from(vendorProducts)
      .where(eq(vendorProducts.smiles, smiles))
      .limit(50);

    return products.map(p => ({
      vendorName: p.vendorName,
      catalogNumber: p.catalogNumber,
      productName: p.productName,
      casNumber: p.casNumber,
      purity: p.purity,
      price: p.price?.toString() || null,
      currency: p.currency,
      availability: p.availability,
      productUrl: p.productUrl,
      matchType: 'exact_smiles' as const,
      confidence: 95,
    }));
  }

  /**
   * Search vendor products by name (fuzzy matching)
   */
  async searchByName(name: string): Promise<VendorMatch[]> {
    // Try exact match first
    const exactProducts = await db
      .select()
      .from(vendorProducts)
      .where(eq(vendorProducts.productName, name))
      .limit(20);

    if (exactProducts.length > 0) {
      return exactProducts.map(p => ({
        vendorName: p.vendorName,
        catalogNumber: p.catalogNumber,
        productName: p.productName,
        casNumber: p.casNumber,
        purity: p.purity,
        price: p.price?.toString() || null,
        currency: p.currency,
        availability: p.availability,
        productUrl: p.productUrl,
        matchType: 'exact_name' as const,
        confidence: 90,
      }));
    }

    // Fall back to fuzzy matching
    const fuzzyProducts = await db
      .select()
      .from(vendorProducts)
      .where(sql`${vendorProducts.productName} ILIKE ${'%' + name + '%'}`)
      .limit(50);

    return fuzzyProducts.map(p => ({
      vendorName: p.vendorName,
      catalogNumber: p.catalogNumber,
      productName: p.productName,
      casNumber: p.casNumber,
      purity: p.purity,
      price: p.price?.toString() || null,
      currency: p.currency,
      availability: p.availability,
      productUrl: p.productUrl,
      matchType: 'fuzzy_name' as const,
      confidence: 70,
    }));
  }

  /**
   * Universal search across all match types
   */
  async search(params: {
    cas?: string;
    smiles?: string;
    name?: string;
    minPurity?: number;
    maxPrice?: number;
  }): Promise<VendorMatch[]> {
    const results: VendorMatch[] = [];

    // Search by CAS (highest priority)
    if (params.cas) {
      const casMatches = await this.searchByCAS(params.cas);
      results.push(...casMatches);
    }

    // Search by SMILES if no CAS matches
    if (results.length === 0 && params.smiles) {
      const smilesMatches = await this.searchBySMILES(params.smiles);
      results.push(...smilesMatches);
    }

    // Search by name if no exact matches
    if (results.length === 0 && params.name) {
      const nameMatches = await this.searchByName(params.name);
      results.push(...nameMatches);
    }

    // Apply filters
    let filtered = results;

    if (params.minPurity) {
      filtered = filtered.filter(p => {
        if (!p.purity) return false;
        const purity = parseFloat(p.purity.replace(/[^\d.]/g, ''));
        return !isNaN(purity) && purity >= params.minPurity!;
      });
    }

    if (params.maxPrice) {
      filtered = filtered.filter(p => {
        if (!p.price) return true; // Include products without price
        const price = parseFloat(p.price);
        return !isNaN(price) && price <= params.maxPrice!;
      });
    }

    // Sort by confidence
    filtered.sort((a, b) => b.confidence - a.confidence);

    return filtered;
  }

  /**
   * Add sample vendor data for testing
   */
  async seedSampleVendorData() {
    const sampleVendors = [
      {
        vendorName: 'SynZeal',
        catalogNumber: 'SZ-PARA-001',
        productName: 'Paracetamol Impurity A',
        casNumber: '103-90-2',
        smiles: 'CC(=O)Nc1ccc(O)cc1',
        purity: '>99%',
        price: '125.00',
        currency: 'USD',
        availability: 'In Stock',
        productUrl: 'https://synzeal.com/products/paracetamol-impurity-a',
      },
      {
        vendorName: 'Pharmaffiliates',
        catalogNumber: 'PA-14536',
        productName: '4-Aminophenol',
        casNumber: '123-30-8',
        smiles: 'Nc1ccc(O)cc1',
        purity: '>98%',
        price: '89.00',
        currency: 'USD',
        availability: 'In Stock',
        productUrl: 'https://pharmaffiliates.com/products/4-aminophenol',
      },
      {
        vendorName: 'TLC PharmaChem',
        catalogNumber: 'TLC-ACE-002',
        productName: 'Acetic Acid',
        casNumber: '64-19-7',
        smiles: 'CC(=O)O',
        purity: '>99.5%',
        price: '45.00',
        currency: 'USD',
        availability: 'In Stock',
        productUrl: 'https://tlcpharmachem.com/products/acetic-acid',
      },
      {
        vendorName: 'SynZeal',
        catalogNumber: 'SZ-CAFF-001',
        productName: 'Caffeine Standard',
        casNumber: '58-08-2',
        smiles: 'CN1C=NC2=C1C(=O)N(C(=O)N2C)C',
        purity: '>99.9%',
        price: '150.00',
        currency: 'USD',
        availability: 'In Stock',
        productUrl: 'https://synzeal.com/products/caffeine-standard',
      },
      {
        vendorName: 'Pharmaffiliates',
        catalogNumber: 'PA-18923',
        productName: 'Theophylline',
        casNumber: '58-55-9',
        smiles: 'CN1C2=C(C(=O)N(C1=O)C)NC=N2',
        purity: '>98.5%',
        price: '120.00',
        currency: 'USD',
        availability: 'Limited Stock',
        productUrl: 'https://pharmaffiliates.com/products/theophylline',
      },
    ];

    for (const vendor of sampleVendors) {
      try {
        await db.insert(vendorProducts).values(vendor).onConflictDoNothing();
        console.log(`Inserted vendor product: ${vendor.catalogNumber}`);
      } catch (error) {
        console.error(`Error inserting ${vendor.catalogNumber}:`, error);
      }
    }

    console.log('Vendor data seeded successfully!');
  }
}
