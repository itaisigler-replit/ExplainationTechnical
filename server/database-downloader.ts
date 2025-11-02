import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { pipeline } from 'stream/promises';
import { createWriteStream } from 'fs';

// Database download configurations
export interface DatabaseConfig {
  name: string;
  fullName: string;
  website: string;
  downloadUrl: string;
  format: 'sdf' | 'csv' | 'tsv' | 'smiles' | 'json' | 'xml' | 'zip';
  priority: number;
  estimatedRecords: number;
}

export const DATABASE_CONFIGS: Record<string, DatabaseConfig> = {
  pubchem: {
    name: 'pubchem',
    fullName: 'PubChem',
    website: 'https://pubchem.ncbi.nlm.nih.gov/',
    downloadUrl: 'https://ftp.ncbi.nlm.nih.gov/pubchem/Compound/CURRENT-Full/SDF/',
    format: 'sdf',
    priority: 1,
    estimatedRecords: 119000000,
  },
  chembl: {
    name: 'chembl',
    fullName: 'ChEMBL',
    website: 'https://www.ebi.ac.uk/chembl/',
    downloadUrl: 'https://ftp.ebi.ac.uk/pub/databases/chembl/ChEMBLdb/latest/chembl_33_chemreps.txt.gz',
    format: 'tsv',
    priority: 2,
    estimatedRecords: 2500000,
  },
  drugbank: {
    name: 'drugbank',
    fullName: 'DrugBank',
    website: 'https://go.drugbank.com/',
    downloadUrl: 'https://go.drugbank.com/releases/latest/downloads/all-full-database',
    format: 'xml',
    priority: 1,
    estimatedRecords: 20000,
  },
  hmdb: {
    name: 'hmdb',
    fullName: 'Human Metabolome Database',
    website: 'https://hmdb.ca/',
    downloadUrl: 'https://hmdb.ca/system/downloads/current/structures.zip',
    format: 'zip',
    priority: 2,
    estimatedRecords: 220000,
  },
  chebi: {
    name: 'chebi',
    fullName: 'ChEBI',
    website: 'https://www.ebi.ac.uk/chebi/',
    downloadUrl: 'https://ftp.ebi.ac.uk/pub/databases/chebi/SDF/ChEBI_complete.sdf.gz',
    format: 'sdf',
    priority: 2,
    estimatedRecords: 200000,
  },
  coconut: {
    name: 'coconut',
    fullName: 'COCONUT (Natural Products)',
    website: 'https://coconut.naturalproducts.net/',
    downloadUrl: 'https://coconut.naturalproducts.net/download/coconut_full.sdf.gz',
    format: 'sdf',
    priority: 3,
    estimatedRecords: 727000,
  },
  bindingdb: {
    name: 'bindingdb',
    fullName: 'BindingDB',
    website: 'https://www.bindingdb.org/',
    downloadUrl: 'https://www.bindingdb.org/bind/downloads/BindingDB_All.tsv.zip',
    format: 'tsv',
    priority: 3,
    estimatedRecords: 1300000,
  },
  nci: {
    name: 'nci',
    fullName: 'NCI Open Database',
    website: 'https://cactus.nci.nih.gov/download/nci/',
    downloadUrl: 'https://cactus.nci.nih.gov/download/nci/NCI-Open_2012-05-01.sdf.gz',
    format: 'sdf',
    priority: 3,
    estimatedRecords: 280000,
  },
};

export class DatabaseDownloader {
  private downloadDir: string;

  constructor(downloadDir: string = './data/downloads') {
    this.downloadDir = downloadDir;
    this.ensureDownloadDir();
  }

  private ensureDownloadDir() {
    if (!fs.existsSync(this.downloadDir)) {
      fs.mkdirSync(this.downloadDir, { recursive: true });
    }
  }

  /**
   * Download a file from URL with progress tracking
   */
  async downloadFile(
    url: string,
    filename: string,
    onProgress?: (downloaded: number, total: number) => void
  ): Promise<string> {
    const filePath = path.join(this.downloadDir, filename);

    // Skip if already downloaded
    if (fs.existsSync(filePath)) {
      console.log(`File already exists: ${filename}`);
      return filePath;
    }

    console.log(`Downloading ${filename} from ${url}...`);

    const response = await axios({
      method: 'GET',
      url: url,
      responseType: 'stream',
      timeout: 300000, // 5 minutes timeout
      maxContentLength: Infinity,
      maxBodyLength: Infinity,
    });

    const totalLength = parseInt(response.headers['content-length'] || '0', 10);
    let downloadedLength = 0;

    response.data.on('data', (chunk: Buffer) => {
      downloadedLength += chunk.length;
      if (onProgress && totalLength > 0) {
        onProgress(downloadedLength, totalLength);
      }
    });

    const writer = createWriteStream(filePath);
    await pipeline(response.data, writer);

    console.log(`Download complete: ${filename}`);
    return filePath;
  }

  /**
   * Download from PubChem - sample first 50K compounds
   */
  async downloadPubChem(limit: number = 50000): Promise<string> {
    // PubChem API for downloading compounds
    const apiUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/1-${limit}/property/IUPACName,MolecularFormula,MolecularWeight,CanonicalSMILES,InChI,InChIKey/JSON`;
    
    console.log(`Downloading top ${limit} PubChem compounds via API...`);
    
    const response = await axios.get(apiUrl, {
      timeout: 60000,
      maxContentLength: Infinity,
    });

    const outputPath = path.join(this.downloadDir, `pubchem_${limit}.json`);
    fs.writeFileSync(outputPath, JSON.stringify(response.data, null, 2));
    
    console.log(`PubChem data saved to ${outputPath}`);
    return outputPath;
  }

  /**
   * Download from ChEMBL
   */
  async downloadChEMBL(): Promise<string> {
    const config = DATABASE_CONFIGS.chembl;
    return this.downloadFile(config.downloadUrl, 'chembl_compounds.txt.gz');
  }

  /**
   * Download from DrugBank (requires authentication - placeholder)
   */
  async downloadDrugBank(): Promise<string> {
    console.log('DrugBank requires authentication. Please download manually from:');
    console.log(DATABASE_CONFIGS.drugbank.downloadUrl);
    throw new Error('DrugBank download requires manual authentication');
  }

  /**
   * Download from HMDB
   */
  async downloadHMDB(): Promise<string> {
    const config = DATABASE_CONFIGS.hmdb;
    return this.downloadFile(config.downloadUrl, 'hmdb_structures.zip');
  }

  /**
   * Download from ChEBI
   */
  async downloadChEBI(): Promise<string> {
    const config = DATABASE_CONFIGS.chebi;
    return this.downloadFile(config.downloadUrl, 'chebi_complete.sdf.gz');
  }

  /**
   * Download from COCONUT
   */
  async downloadCOCONUT(): Promise<string> {
    const config = DATABASE_CONFIGS.coconut;
    return this.downloadFile(config.downloadUrl, 'coconut_full.sdf.gz');
  }

  /**
   * Download all databases in parallel (limited concurrency)
   */
  async downloadAll(databases: string[] = ['pubchem'], onProgress?: (db: string, percent: number) => void): Promise<Map<string, string>> {
    const results = new Map<string, string>();
    
    for (const db of databases) {
      try {
        let filePath: string;
        
        switch (db.toLowerCase()) {
          case 'pubchem':
            filePath = await this.downloadPubChem(50000);
            break;
          case 'chembl':
            filePath = await this.downloadChEMBL();
            break;
          case 'hmdb':
            filePath = await this.downloadHMDB();
            break;
          case 'chebi':
            filePath = await this.downloadChEBI();
            break;
          case 'coconut':
            filePath = await this.downloadCOCONUT();
            break;
          default:
            console.log(`Unknown database: ${db}`);
            continue;
        }
        
        results.set(db, filePath);
        if (onProgress) {
          onProgress(db, 100);
        }
      } catch (error) {
        console.error(`Failed to download ${db}:`, error);
      }
    }
    
    return results;
  }
}
