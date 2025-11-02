import { DownloadManager } from "./download-manager";

/**
 * Start downloading PubChem data
 */
async function startPubChemDownload() {
  console.log("Starting PubChem download...");

  const manager = new DownloadManager();
  const jobId = await manager.startDownload('pubchem');

  console.log(`PubChem download job started with ID: ${jobId}`);
  console.log("The download will run in the background.");
  console.log("Check status at: GET /api/download/status/" + jobId);

  // Monitor progress for a bit
  for (let i = 0; i < 20; i++) {
    await new Promise(resolve => setTimeout(resolve, 5000)); // Wait 5 seconds
    
    const status = await manager.getJobStatus(jobId);
    if (!status) {
      console.log("Job not found");
      break;
    }

    console.log(`Status: ${status.status}, Progress: ${status.progressPercent}%, ` +
      `Valid: ${status.validRecords}, Invalid: ${status.invalidRecords}, ` +
      `Duplicates: ${status.duplicateRecords}`);

    if (status.status === 'completed' || status.status === 'failed') {
      console.log(`Download ${status.status}!`);
      if (status.errorMessage) {
        console.log(`Error: ${status.errorMessage}`);
      }
      break;
    }
  }
}

// Run
startPubChemDownload()
  .then(() => {
    console.log("Download monitoring complete");
  })
  .catch((error) => {
    console.error("Download failed:", error);
  });
