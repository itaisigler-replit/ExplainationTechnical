import { db } from "./db";
import { downloadJobs, masterCompounds, databaseSources } from "@shared/schema";
import { eq, desc } from "drizzle-orm";
import { DatabaseDownloader } from "./database-downloader";
import { MoleculeProcessor, type MoleculeRecord } from "./molecule-processor";

export class DownloadManager {
  private downloader: DatabaseDownloader;
  private processor: MoleculeProcessor;

  constructor() {
    this.downloader = new DatabaseDownloader();
    this.processor = new MoleculeProcessor();
  }

  /**
   * Start a download job
   */
  async startDownload(databaseName: string): Promise<number> {
    // Create download job record
    await db
      .insert(downloadJobs)
      .values({
        databaseName,
        status: "pending",
        startedAt: new Date(),
      });

    // Get the last inserted job
    const [job] = await db
      .select()
      .from(downloadJobs)
      .where(eq(downloadJobs.databaseName, databaseName))
      .orderBy(desc(downloadJobs.id))
      .limit(1);

    if (!job) {
      throw new Error("Failed to create download job");
    }

    // Start download in background (don't await)
    this.processDownload(job.id, databaseName).catch(error => {
      console.error(`Download job ${job.id} failed:`, error);
      this.updateJobStatus(job.id, 'failed', error.message);
    });

    return job.id;
  }

  /**
   * Process download job
   */
  private async processDownload(jobId: number, databaseName: string) {
    try {
      // Update status to downloading
      await this.updateJobStatus(jobId, 'downloading');

      // Download data
      let filePath: string;
      switch (databaseName.toLowerCase()) {
        case 'pubchem':
          filePath = await this.downloader.downloadPubChem(50000);
          break;
        case 'chembl':
          filePath = await this.downloader.downloadChEMBL();
          break;
        case 'hmdb':
          filePath = await this.downloader.downloadHMDB();
          break;
        case 'chebi':
          filePath = await this.downloader.downloadChEBI();
          break;
        case 'coconut':
          filePath = await this.downloader.downloadCOCONUT();
          break;
        default:
          throw new Error(`Unknown database: ${databaseName}`);
      }

      await db
        .update(downloadJobs)
        .set({ downloadedRecords: 1 })
        .where(eq(downloadJobs.id, jobId));

      // Update status to processing
      await this.updateJobStatus(jobId, 'processing');

      // Process the downloaded data
      await this.processFile(jobId, databaseName, filePath);

      // Mark as completed
      await db
        .update(downloadJobs)
        .set({
          status: 'completed',
          completedAt: new Date(),
          progressPercent: "100",
        })
        .where(eq(downloadJobs.id, jobId));

    } catch (error: any) {
      await this.updateJobStatus(jobId, 'failed', error.message);
      throw error;
    }
  }

  /**
   * Process downloaded file and import to database
   */
  private async processFile(jobId: number, databaseName: string, filePath: string) {
    // Get source ID
    const [source] = await db
      .select()
      .from(databaseSources)
      .where(eq(databaseSources.name, databaseName.toLowerCase()))
      .limit(1);

    if (!source) {
      throw new Error(`Database source not found: ${databaseName}`);
    }

    // Parse file
    let records: MoleculeRecord[] = [];
    if (filePath.endsWith('.json')) {
      records = this.processor.parsePubChemJSON(filePath);
    } else if (filePath.endsWith('.txt') || filePath.endsWith('.tsv')) {
      records = this.processor.parseTSV(filePath);
    }

    await db
      .update(downloadJobs)
      .set({ totalRecords: records.length })
      .where(eq(downloadJobs.id, jobId));

    // Process in batches
    let processedCount = 0;
    let validCount = 0;
    let invalidCount = 0;
    let duplicateCount = 0;

    const batchSize = 500;
    for (let i = 0; i < records.length; i += batchSize) {
      const batch = records.slice(i, i + batchSize);

      for (const record of batch) {
        try {
          // Generate InChIKey if missing
          if (!record.inchiKey && record.smiles) {
            record.inchiKey = await this.processor.generateInChIKey(record.smiles);
          }

          if (!record.inchiKey) {
            invalidCount++;
            continue;
          }

          // Check for duplicate
          const existing = await db
            .select({ id: masterCompounds.id })
            .from(masterCompounds)
            .where(eq(masterCompounds.inchiKey, record.inchiKey))
            .limit(1);

          if (existing.length > 0) {
            duplicateCount++;
            continue;
          }

          // Insert into database
          await db.insert(masterCompounds).values({
            smiles: record.smiles,
            inchiKey: record.inchiKey,
            iupacName: record.iupacName || null,
            casNumber: record.casNumber || null,
            molecularFormula: record.molecularFormula || null,
            inchi: record.inchi || null,
            monoisotopicMass: record.molecularWeight?.toString() || null,
            averageMolecularWeight: record.molecularWeight?.toString() || null,
            nominalMass: record.molecularWeight ? Math.round(record.molecularWeight) : null,
            sourceId: source.id,
            externalId: record.externalId || null,
          });

          validCount++;
        } catch (error) {
          invalidCount++;
          console.error('Error processing record:', error);
        }

        processedCount++;

        // Update progress every 100 records
        if (processedCount % 100 === 0) {
          const progress = (processedCount / records.length) * 100;
          await db
            .update(downloadJobs)
            .set({
              processedRecords: processedCount,
              validRecords: validCount,
              invalidRecords: invalidCount,
              duplicateRecords: duplicateCount,
              progressPercent: progress.toFixed(2),
            })
            .where(eq(downloadJobs.id, jobId));
        }
      }
    }

    // Final update
    await db
      .update(downloadJobs)
      .set({
        processedRecords: processedCount,
        validRecords: validCount,
        invalidRecords: invalidCount,
        duplicateRecords: duplicateCount,
        progressPercent: "100",
      })
      .where(eq(downloadJobs.id, jobId));
  }

  /**
   * Update job status
   */
  private async updateJobStatus(jobId: number, status: 'pending' | 'downloading' | 'processing' | 'completed' | 'failed' | 'paused', errorMessage?: string) {
    await db
      .update(downloadJobs)
      .set({
        status,
        ...(errorMessage && { errorMessage }),
      })
      .where(eq(downloadJobs.id, jobId));
  }

  /**
   * Get job status
   */
  async getJobStatus(jobId: number) {
    const [job] = await db
      .select()
      .from(downloadJobs)
      .where(eq(downloadJobs.id, jobId))
      .limit(1);

    return job;
  }

  /**
   * List all jobs
   */
  async listJobs(limit: number = 50) {
    try {
      const jobs = await db
        .select()
        .from(downloadJobs)
        .orderBy(desc(downloadJobs.createdAt))
        .limit(limit);
      
      return jobs || [];
    } catch (error) {
      console.error("Error listing jobs:", error);
      return [];
    }
  }
}
