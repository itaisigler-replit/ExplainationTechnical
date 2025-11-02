import * as fs from 'fs';
import * as crypto from 'crypto';
import axios from 'axios';

export interface MoleculeRecord {
  smiles: string;
  inchi?: string;
  inchiKey?: string;
  iupacName?: string;
  casNumber?: string;
  molecularFormula?: string;
  molecularWeight?: number;
  externalId?: string;
}

export interface ProcessingStats {
  total: number;
  valid: number;
  invalid: number;
  duplicates: number;
  errors: string[];
}

export class MoleculeProcessor {
  private seenInChIKeys: Set<string> = new Set();
  
  /**
   * Generate InChIKey from SMILES using NIH Cactus service
   */
  async generateInChIKey(smiles: string): Promise<string | null> {
    try {
      // Use Cactus to convert SMILES to InChIKey
      const url = `https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(smiles)}/stdinchikey`;
      const response = await axios.get(url, { timeout: 5000 });
      const inchiKey = response.data.trim();
      
      // Validate InChIKey format (27 characters)
      if (inchiKey.length === 27 && inchiKey.includes('-')) {
        return inchiKey;
      }
      return null;
    } catch (error) {
      // Fallback: generate a hash-based pseudo-InChIKey
      return this.generatePseudoInChIKey(smiles);
    }
  }

  /**
   * Generate a pseudo-InChIKey from SMILES for deduplication
   * Format: XXXXXXXXXXXXXX-YYYYYYYYYY-Z (27 chars like real InChIKey)
   */
  private generatePseudoInChIKey(smiles: string): string {
    const normalized = smiles.replace(/\s+/g, '').toUpperCase();
    const hash = crypto.createHash('sha256').update(normalized).digest('hex');
    
    // Format like real InChIKey: 14 chars - 10 chars - 1 char
    const part1 = hash.substring(0, 14).toUpperCase();
    const part2 = hash.substring(14, 24).toUpperCase();
    const part3 = hash.substring(24, 25).toUpperCase();
    
    return `${part1}-${part2}-${part3}`;
  }

  /**
   * Validate CAS number checksum
   */
  validateCAS(cas: string): boolean {
    // Remove hyphens
    const digits = cas.replace(/-/g, '');
    
    if (!/^\d+$/.test(digits) || digits.length < 5) {
      return false;
    }

    // Last digit is check digit
    const checkDigit = parseInt(digits[digits.length - 1]);
    const mainDigits = digits.substring(0, digits.length - 1);

    // Calculate checksum
    let sum = 0;
    for (let i = 0; i < mainDigits.length; i++) {
      sum += parseInt(mainDigits[mainDigits.length - 1 - i]) * (i + 1);
    }

    return (sum % 10) === checkDigit;
  }

  /**
   * Extract CAS number from text using regex
   */
  extractCAS(text: string): string | null {
    const casPattern = /\b\d{2,7}-\d{2}-\d\b/g;
    const matches = text.match(casPattern);
    
    if (matches) {
      // Find first valid CAS
      for (const match of matches) {
        if (this.validateCAS(match)) {
          return match;
        }
      }
    }
    return null;
  }

  /**
   * Validate molecular weight range
   */
  validateMolecularWeight(mw: number): boolean {
    return mw > 10 && mw < 2000;
  }

  /**
   * Validate SMILES format (basic check)
   */
  validateSMILES(smiles: string): boolean {
    if (!smiles || smiles.length === 0) return false;
    
    // Basic checks
    if (smiles.length > 1000) return false; // Too long
    if (!/^[A-Za-z0-9\[\]()=#@+\-\\\/\.:]+$/.test(smiles)) return false; // Invalid characters
    
    // Check for balanced brackets
    let bracketCount = 0;
    let parenCount = 0;
    
    for (const char of smiles) {
      if (char === '[') bracketCount++;
      if (char === ']') bracketCount--;
      if (char === '(') parenCount++;
      if (char === ')') parenCount--;
      
      if (bracketCount < 0 || parenCount < 0) return false;
    }
    
    return bracketCount === 0 && parenCount === 0;
  }

  /**
   * Parse PubChem JSON format
   */
  parsePubChemJSON(filePath: string): MoleculeRecord[] {
    const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    const records: MoleculeRecord[] = [];

    if (data.PropertyTable && data.PropertyTable.Properties) {
      for (const prop of data.PropertyTable.Properties) {
        const record: MoleculeRecord = {
          smiles: prop.CanonicalSMILES || '',
          inchi: prop.InChI || undefined,
          inchiKey: prop.InChIKey || undefined,
          iupacName: prop.IUPACName || undefined,
          molecularFormula: prop.MolecularFormula || undefined,
          molecularWeight: prop.MolecularWeight || undefined,
          externalId: prop.CID?.toString() || undefined,
        };

        if (this.validateSMILES(record.smiles)) {
          records.push(record);
        }
      }
    }

    return records;
  }

  /**
   * Parse TSV format (ChEMBL)
   */
  parseTSV(filePath: string): MoleculeRecord[] {
    const content = fs.readFileSync(filePath, 'utf-8');
    const lines = content.split('\n');
    const records: MoleculeRecord[] = [];

    if (lines.length < 2) return records;

    // Parse header
    const headers = lines[0].split('\t').map(h => h.trim());
    const smilesIdx = headers.findIndex(h => h.toLowerCase().includes('smiles'));
    const inchiIdx = headers.findIndex(h => h.toLowerCase().includes('inchi'));
    const nameIdx = headers.findIndex(h => h.toLowerCase().includes('name'));

    // Parse data rows
    for (let i = 1; i < lines.length; i++) {
      const cells = lines[i].split('\t');
      
      if (smilesIdx >= 0 && cells[smilesIdx]) {
        const record: MoleculeRecord = {
          smiles: cells[smilesIdx].trim(),
          inchi: inchiIdx >= 0 ? cells[inchiIdx]?.trim() : undefined,
          iupacName: nameIdx >= 0 ? cells[nameIdx]?.trim() : undefined,
        };

        if (this.validateSMILES(record.smiles)) {
          records.push(record);
        }
      }
    }

    return records;
  }

  /**
   * Process molecules in batches to avoid memory issues
   */
  async processBatch(
    records: MoleculeRecord[],
    batchSize: number = 1000,
    onProgress?: (stats: ProcessingStats) => void
  ): Promise<MoleculeRecord[]> {
    const processedRecords: MoleculeRecord[] = [];
    const stats: ProcessingStats = {
      total: records.length,
      valid: 0,
      invalid: 0,
      duplicates: 0,
      errors: [],
    };

    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);

      for (const record of batch) {
        try {
          // Generate InChIKey if not present
          if (!record.inchiKey && record.smiles) {
            record.inchiKey = await this.generateInChIKey(record.smiles);
          }

          // Check for duplicates
          if (record.inchiKey && this.seenInChIKeys.has(record.inchiKey)) {
            stats.duplicates++;
            continue;
          }

          // Validate
          if (!record.inchiKey || record.inchiKey.length !== 27) {
            stats.invalid++;
            stats.errors.push(`Invalid InChIKey for SMILES: ${record.smiles.substring(0, 50)}`);
            continue;
          }

          // Add to processed
          this.seenInChIKeys.add(record.inchiKey);
          processedRecords.push(record);
          stats.valid++;
        } catch (error) {
          stats.invalid++;
          stats.errors.push(`Processing error: ${error}`);
        }
      }

      // Report progress
      if (onProgress) {
        onProgress({ ...stats });
      }
    }

    return processedRecords;
  }

  /**
   * Clear deduplication cache
   */
  clearCache() {
    this.seenInChIKeys.clear();
  }
}
