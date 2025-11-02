import { db } from "./db";
import { databaseSources } from "@shared/schema";
import { DATABASE_CONFIGS } from "./database-downloader";

/**
 * Seed the database_sources table with initial data
 */
export async function seedDatabaseSources() {
  console.log("Seeding database_sources table...");

  const sources = [
    {
      name: "pubchem",
      fullName: "PubChem",
      website: "https://pubchem.ncbi.nlm.nih.gov/",
      description: "NIH's comprehensive chemical database with 100M+ compounds",
      priority: 1,
    },
    {
      name: "chembl",
      fullName: "ChEMBL",
      website: "https://www.ebi.ac.uk/chembl/",
      description: "Bioactive molecules with drug-like properties (2.5M compounds)",
      priority: 2,
    },
    {
      name: "drugbank",
      fullName: "DrugBank",
      website: "https://go.drugbank.com/",
      description: "Comprehensive drug database with 20K+ approved and experimental drugs",
      priority: 1,
    },
    {
      name: "hmdb",
      fullName: "Human Metabolome Database",
      website: "https://hmdb.ca/",
      description: "220K+ human metabolites and endogenous compounds",
      priority: 2,
    },
    {
      name: "chebi",
      fullName: "ChEBI",
      website: "https://www.ebi.ac.uk/chebi/",
      description: "Chemical Entities of Biological Interest (200K+ compounds)",
      priority: 2,
    },
    {
      name: "coconut",
      fullName: "COCONUT",
      website: "https://coconut.naturalproducts.net/",
      description: "Natural products database (727K compounds)",
      priority: 3,
    },
    {
      name: "bindingdb",
      fullName: "BindingDB",
      website: "https://www.bindingdb.org/",
      description: "Protein-ligand binding affinity database (1.3M compounds)",
      priority: 3,
    },
    {
      name: "nci",
      fullName: "NCI Open Database",
      website: "https://cactus.nci.nih.gov/",
      description: "NCI's collection of chemical structures (280K compounds)",
      priority: 3,
    },
  ];

  for (const source of sources) {
    try {
      await db.insert(databaseSources).values(source).onConflictDoNothing();
      console.log(`Inserted source: ${source.fullName}`);
    } catch (error) {
      console.error(`Error inserting ${source.name}:`, error);
    }
  }

  console.log("Database sources seeded successfully!");
}

// Auto-run on import
seedDatabaseSources()
  .then(() => {
    console.log("Seeding completed!");
  })
  .catch((error) => {
    console.error("Seeding failed:", error);
  });
