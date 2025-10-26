import type { Express } from "express";
import { createServer, type Server } from "http";
import { z } from "zod";
import multer from "multer";
import { 
  iupacConversionRequestSchema, 
  type IupacConversionResponse,
  identifyCompoundRequestSchema,
  type IdentifyCompoundResponse,
  predictMsRequestSchema,
  type PredictMsResponse,
  type BatchProcessResponse,
  type BatchStatusResponse,
} from "@shared/schema";
import { storage } from "./storage";
import { 
  calculateMonoisotopicMass, 
  calculateAverageMolecularWeight, 
  calculateNominalMass,
  generateIsotopePattern,
} from "./mass-calculator";
import { 
  predictESIPositiveFragments, 
  predictESINegativeFragments 
} from "./fragmentation-predictor";

const upload = multer({ storage: multer.memoryStorage() });

export async function registerRoutes(app: Express): Promise<Server> {
  app.post("/api/convert-iupac", async (req, res) => {
    try {
      const { iupacName } = iupacConversionRequestSchema.parse(req.body);

      let smiles: string | null = null;
      let source: "cactus" | "pubchem" | undefined;
      let error: string | undefined;
      let molecularFormula: string | undefined;
      let molecularWeight: number | undefined;

      try {
        const cactusUrl = `https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(iupacName)}/smiles`;
        const cactusResponse = await fetch(cactusUrl, {
          headers: {
            'User-Agent': 'IUPAC-Molecule-Drawer/1.0',
          },
          signal: AbortSignal.timeout(10000),
        });

        if (cactusResponse.ok) {
          const text = await cactusResponse.text();
          const cleanSmiles = text.trim().split('\n')[0];
          if (cleanSmiles && !cleanSmiles.toLowerCase().includes('error')) {
            smiles = cleanSmiles;
            source = "cactus";
          }
        }
      } catch (cactusError) {
        console.log("Cactus API failed, trying PubChem...", cactusError);
      }

      if (!smiles) {
        try {
          const pubchemUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(iupacName)}/property/CanonicalSMILES,MolecularFormula,MolecularWeight/JSON`;
          const pubchemResponse = await fetch(pubchemUrl, {
            headers: {
              'User-Agent': 'IUPAC-Molecule-Drawer/1.0',
            },
            signal: AbortSignal.timeout(10000),
          });

          if (pubchemResponse.ok) {
            const data = await pubchemResponse.json();
            const props = data.PropertyTable?.Properties?.[0];
            if (props?.CanonicalSMILES) {
              smiles = props.CanonicalSMILES;
              molecularFormula = props.MolecularFormula;
              molecularWeight = props.MolecularWeight;
              source = "pubchem";
            }
          }
        } catch (pubchemError) {
          console.log("PubChem API failed", pubchemError);
        }
      }

      if (smiles && source === "cactus" && !molecularFormula) {
        try {
          const pubchemUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(smiles)}/property/MolecularFormula,MolecularWeight/JSON`;
          const pubchemResponse = await fetch(pubchemUrl, {
            headers: {
              'User-Agent': 'IUPAC-Molecule-Drawer/1.0',
            },
            signal: AbortSignal.timeout(10000),
          });

          if (pubchemResponse.ok) {
            const data = await pubchemResponse.json();
            const props = data.PropertyTable?.Properties?.[0];
            if (props) {
              molecularFormula = props.MolecularFormula;
              molecularWeight = props.MolecularWeight;
            }
          }
        } catch (err) {
          console.log("Could not fetch molecular properties from PubChem");
        }
      }

      if (!smiles) {
        const response: IupacConversionResponse = {
          success: false,
          smiles: "",
          iupacName,
          error: "Unable to convert IUPAC name to SMILES. Please check the name and try again.",
        };
        return res.status(200).json(response);
      }

      const response: IupacConversionResponse = {
        success: true,
        smiles,
        iupacName,
        source,
        molecularFormula,
        molecularWeight,
      };

      res.json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          smiles: "",
          iupacName: "",
          error: "Invalid request: " + err.errors.map(e => e.message).join(", "),
        });
      }

      console.error("Error converting IUPAC to SMILES:", err);
      res.status(500).json({
        success: false,
        smiles: "",
        iupacName: "",
        error: "An unexpected error occurred while converting the IUPAC name.",
      });
    }
  });

  // Helper function to enrich compound data from PubChem
  async function enrichCompoundData(smiles: string): Promise<{ 
    commonNames: string[], 
    casNumber: string | null,
    inchi: string | null 
  }> {
    try {
      const pubchemUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(smiles)}/property/IUPACName,InChI/JSON`;
      const response = await fetch(pubchemUrl, {
        headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        return { commonNames: [], casNumber: null, inchi: null };
      }

      const data = await response.json();
      const props = data.PropertyTable?.Properties?.[0];
      
      const synonymUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(smiles)}/synonyms/JSON`;
      let commonNames: string[] = [];
      let casNumber: string | null = null;

      try {
        const synResponse = await fetch(synonymUrl, {
          headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
          signal: AbortSignal.timeout(10000),
        });

        if (synResponse.ok) {
          const synData = await synResponse.json();
          const synonyms = synData.InformationList?.Information?.[0]?.Synonym || [];
          commonNames = synonyms.slice(0, 5);
          
          const casPattern = /^\d{2,7}-\d{2}-\d$/;
          casNumber = synonyms.find((s: string) => casPattern.test(s)) || null;
        }
      } catch (err) {
        console.log("Could not fetch synonyms from PubChem");
      }

      return { 
        commonNames, 
        casNumber,
        inchi: props?.InChI || null 
      };
    } catch (err) {
      console.log("Error enriching compound data:", err);
      return { commonNames: [], casNumber: null, inchi: null };
    }
  }

  // POST /api/identify-compound
  app.post("/api/identify-compound", async (req, res) => {
    try {
      const input = identifyCompoundRequestSchema.parse(req.body);
      
      let smiles: string | null = null;
      let molecularFormula: string | null = null;
      let iupacName: string | null = null;

      // If SMILES provided directly, use it
      if (input.smiles) {
        smiles = input.smiles;
      }

      // If InChI provided, convert to SMILES via PubChem
      if (!smiles && input.inchi) {
        try {
          const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/inchi/property/CanonicalSMILES,MolecularFormula,IUPACName/JSON`;
          const response = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'User-Agent': 'IUPAC-Molecule-Drawer/1.0',
            },
            body: `inchi=${encodeURIComponent(input.inchi)}`,
            signal: AbortSignal.timeout(10000),
          });

          if (response.ok) {
            const data = await response.json();
            const props = data.PropertyTable?.Properties?.[0];
            if (props?.CanonicalSMILES) {
              smiles = props.CanonicalSMILES;
              molecularFormula = props.MolecularFormula;
              iupacName = props.IUPACName;
            }
          }
        } catch (err) {
          console.log("Error converting InChI:", err);
        }
      }

      // If name or CAS provided, use existing logic from convert-iupac
      if (!smiles && (input.name || input.cas)) {
        const searchTerm = input.name || input.cas!;
        
        try {
          const cactusUrl = `https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(searchTerm)}/smiles`;
          const cactusResponse = await fetch(cactusUrl, {
            headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
            signal: AbortSignal.timeout(10000),
          });

          if (cactusResponse.ok) {
            const text = await cactusResponse.text();
            const cleanSmiles = text.trim().split('\n')[0];
            if (cleanSmiles && !cleanSmiles.toLowerCase().includes('error')) {
              smiles = cleanSmiles;
            }
          }
        } catch (err) {
          console.log("Cactus API failed, trying PubChem...");
        }

        if (!smiles) {
          try {
            const pubchemUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(searchTerm)}/property/CanonicalSMILES,MolecularFormula,IUPACName/JSON`;
            const pubchemResponse = await fetch(pubchemUrl, {
              headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
              signal: AbortSignal.timeout(10000),
            });

            if (pubchemResponse.ok) {
              const data = await pubchemResponse.json();
              const props = data.PropertyTable?.Properties?.[0];
              if (props?.CanonicalSMILES) {
                smiles = props.CanonicalSMILES;
                molecularFormula = props.MolecularFormula;
                iupacName = props.IUPACName;
              }
            }
          } catch (err) {
            console.log("PubChem API failed:", err);
          }
        }
      }

      // If formula provided, search PubChem by formula
      if (!smiles && input.formula) {
        try {
          const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/formula/${encodeURIComponent(input.formula)}/property/CanonicalSMILES,MolecularFormula,IUPACName/JSON`;
          const response = await fetch(url, {
            headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
            signal: AbortSignal.timeout(10000),
          });

          if (response.ok) {
            const data = await response.json();
            const props = data.PropertyTable?.Properties?.[0];
            if (props?.CanonicalSMILES) {
              smiles = props.CanonicalSMILES;
              molecularFormula = props.MolecularFormula;
              iupacName = props.IUPACName;
            }
          }
        } catch (err) {
          console.log("Error searching by formula:", err);
        }
      }

      if (!smiles) {
        const response: IdentifyCompoundResponse = {
          success: false,
          error: "Unable to identify compound. Please check your input and try again.",
        };
        return res.status(200).json(response);
      }

      // Get molecular formula if not already fetched
      if (!molecularFormula) {
        try {
          const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(smiles)}/property/MolecularFormula,IUPACName/JSON`;
          const response = await fetch(url, {
            headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
            signal: AbortSignal.timeout(10000),
          });

          if (response.ok) {
            const data = await response.json();
            const props = data.PropertyTable?.Properties?.[0];
            molecularFormula = props?.MolecularFormula;
            iupacName = iupacName || props?.IUPACName;
          }
        } catch (err) {
          console.log("Could not fetch molecular formula");
        }
      }

      if (!molecularFormula) {
        const response: IdentifyCompoundResponse = {
          success: false,
          error: "Could not determine molecular formula for this compound.",
        };
        return res.status(200).json(response);
      }

      // Calculate masses with error handling
      let monoisotopicMass: number;
      let averageMolecularWeight: number;
      let nominalMass: number;
      
      try {
        monoisotopicMass = calculateMonoisotopicMass(molecularFormula);
        averageMolecularWeight = calculateAverageMolecularWeight(molecularFormula);
        nominalMass = calculateNominalMass(molecularFormula);
      } catch (massError: any) {
        return res.status(400).json({
          success: false,
          error: `Mass calculation failed: ${massError.message}`,
        });
      }

      // Enrich with additional data
      const enrichedData = await enrichCompoundData(smiles);

      // Store in database
      let compound;
      try {
        console.log("About to create compound with data:", {
          iupacName: iupacName || input.name || "Unknown",
          hasCommonNames: enrichedData.commonNames.length,
          casNumber: enrichedData.casNumber || input.cas || null,
          molecularFormula,
          smiles: smiles.substring(0, 20),
          monoisotopicMass,
          averageMolecularWeight,
          nominalMass,
        });
        
        compound = await storage.createCompound({
          iupacName: iupacName || input.name || "Unknown",
          commonNames: enrichedData.commonNames,
          casNumber: enrichedData.casNumber || input.cas || null,
          molecularFormula,
          smiles,
          inchi: enrichedData.inchi || input.inchi || null,
          monoisotopicMass,
          averageMolecularWeight,
          nominalMass,
        });
        
        console.log("Compound created, result:", compound);
      } catch (dbErr) {
        console.error("Database error creating compound:", dbErr);
        throw dbErr;
      }

      const response: IdentifyCompoundResponse = {
        success: true,
        compound: {
          id: compound.id,
          iupac_name: compound.iupacName,
          common_names: compound.commonNames,
          cas_number: compound.casNumber,
          molecular_formula: compound.molecularFormula,
          smiles: compound.smiles,
          inchi: compound.inchi,
          monoisotopic_mass: parseFloat(compound.monoisotopicMass),
          average_molecular_weight: parseFloat(compound.averageMolecularWeight),
          nominal_mass: compound.nominalMass,
        },
      };

      res.json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          error: "Invalid request: " + err.errors.map(e => e.message).join(", "),
        });
      }

      console.error("Error identifying compound:", err);
      res.status(500).json({
        success: false,
        error: "An unexpected error occurred while identifying the compound.",
      });
    }
  });

  // POST /api/predict-ms
  app.post("/api/predict-ms", async (req, res) => {
    try {
      const { compound_id, analysis_type } = predictMsRequestSchema.parse(req.body);

      const compound = await storage.getCompound(compound_id);
      if (!compound) {
        return res.status(404).json({
          success: false,
          error: "Compound not found.",
        });
      }

      const molecularWeight = parseFloat(compound.monoisotopicMass);
      let predictedFragments: any[] = [];
      let predictedAdducts: any[] = [];

      if (analysis_type === 'esi_positive' || analysis_type === 'full') {
        const fragments = predictESIPositiveFragments(
          compound.smiles,
          molecularWeight,
          compound.molecularFormula
        );
        
        predictedFragments.push(...fragments.map(f => ({
          name: f.name,
          mz: f.mz,
          formula: f.formula,
          intensity: f.intensity,
        })));

        predictedAdducts.push(
          { name: '[M+H]+', mz: fragments.find(f => f.name === '[M+H]+')?.mz || 0, formula: 'M+H' },
          { name: '[M+Na]+', mz: fragments.find(f => f.name === '[M+Na]+')?.mz || 0, formula: 'M+Na' },
          { name: '[M+K]+', mz: fragments.find(f => f.name === '[M+K]+')?.mz || 0, formula: 'M+K' }
        );
      }

      if (analysis_type === 'esi_negative' || analysis_type === 'full') {
        const fragments = predictESINegativeFragments(
          compound.smiles,
          molecularWeight,
          compound.molecularFormula
        );
        
        predictedFragments.push(...fragments.map(f => ({
          name: f.name,
          mz: f.mz,
          formula: f.formula,
          intensity: f.intensity,
        })));

        predictedAdducts.push(
          { name: '[M-H]-', mz: fragments.find(f => f.name === '[M-H]-')?.mz || 0, formula: 'M-H' },
          { name: '[M+Cl]-', mz: fragments.find(f => f.name === '[M+Cl]-')?.mz || 0, formula: 'M+Cl' }
        );
      }

      const isotopePattern = generateIsotopePattern(compound.molecularFormula);

      const analysisResult = await storage.createAnalysisResult({
        compoundId: compound_id,
        analysisType: analysis_type,
        predictedFragments,
        predictedAdducts,
        isotopePattern,
      });

      for (const fragment of predictedFragments) {
        await storage.createFragment({
          analysisResultId: analysisResult.id,
          fragmentType: fragment.name.includes('loss') ? 'neutral_loss' : 'adduct',
          mzValue: fragment.mz,
          formula: fragment.formula,
          intensityPrediction: fragment.intensity as 'high' | 'medium' | 'low',
          description: fragment.name,
        });
      }

      const response: PredictMsResponse = {
        success: true,
        analysis_result: {
          id: analysisResult.id,
          predicted_fragments: predictedFragments,
          predicted_adducts: predictedAdducts,
          isotope_pattern: isotopePattern,
        },
      };

      res.json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          error: "Invalid request: " + err.errors.map(e => e.message).join(", "),
        });
      }

      console.error("Error predicting MS:", err);
      res.status(500).json({
        success: false,
        error: "An unexpected error occurred while predicting mass spectrum.",
      });
    }
  });

  // Helper function to identify a compound
  async function identifyCompoundInternal(input: any): Promise<{ 
    success: boolean; 
    compound?: any; 
    error?: string 
  }> {
    try {
      let smiles: string | null = null;
      let molecularFormula: string | null = null;
      let iupacName: string | null = null;

      if (input.smiles) {
        smiles = input.smiles;
      }

      if (!smiles && input.inchi) {
        try {
          const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/inchi/property/CanonicalSMILES,MolecularFormula,IUPACName/JSON`;
          const response = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
              'User-Agent': 'IUPAC-Molecule-Drawer/1.0',
            },
            body: `inchi=${encodeURIComponent(input.inchi)}`,
            signal: AbortSignal.timeout(10000),
          });

          if (response.ok) {
            const data = await response.json();
            const props = data.PropertyTable?.Properties?.[0];
            if (props?.CanonicalSMILES) {
              smiles = props.CanonicalSMILES;
              molecularFormula = props.MolecularFormula;
              iupacName = props.IUPACName;
            }
          }
        } catch (err) {
          console.log("Error converting InChI:", err);
        }
      }

      if (!smiles && (input.name || input.cas)) {
        const searchTerm = input.name || input.cas;
        
        try {
          const cactusUrl = `https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(searchTerm)}/smiles`;
          const cactusResponse = await fetch(cactusUrl, {
            headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
            signal: AbortSignal.timeout(10000),
          });

          if (cactusResponse.ok) {
            const text = await cactusResponse.text();
            const cleanSmiles = text.trim().split('\n')[0];
            if (cleanSmiles && !cleanSmiles.toLowerCase().includes('error')) {
              smiles = cleanSmiles;
            }
          }
        } catch (err) {
          console.log("Cactus API failed, trying PubChem...");
        }

        if (!smiles) {
          try {
            const pubchemUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(searchTerm)}/property/CanonicalSMILES,MolecularFormula,IUPACName/JSON`;
            const pubchemResponse = await fetch(pubchemUrl, {
              headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
              signal: AbortSignal.timeout(10000),
            });

            if (pubchemResponse.ok) {
              const data = await pubchemResponse.json();
              const props = data.PropertyTable?.Properties?.[0];
              if (props?.CanonicalSMILES) {
                smiles = props.CanonicalSMILES;
                molecularFormula = props.MolecularFormula;
                iupacName = props.IUPACName;
              }
            }
          } catch (err) {
            console.log("PubChem API failed:", err);
          }
        }
      }

      if (!smiles && input.formula) {
        try {
          const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/formula/${encodeURIComponent(input.formula)}/property/CanonicalSMILES,MolecularFormula,IUPACName/JSON`;
          const response = await fetch(url, {
            headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
            signal: AbortSignal.timeout(10000),
          });

          if (response.ok) {
            const data = await response.json();
            const props = data.PropertyTable?.Properties?.[0];
            if (props?.CanonicalSMILES) {
              smiles = props.CanonicalSMILES;
              molecularFormula = props.MolecularFormula;
              iupacName = props.IUPACName;
            }
          }
        } catch (err) {
          console.log("Error searching by formula:", err);
        }
      }

      if (!smiles) {
        return {
          success: false,
          error: "Unable to identify compound",
        };
      }

      if (!molecularFormula) {
        try {
          const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(smiles)}/property/MolecularFormula,IUPACName/JSON`;
          const response = await fetch(url, {
            headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
            signal: AbortSignal.timeout(10000),
          });

          if (response.ok) {
            const data = await response.json();
            const props = data.PropertyTable?.Properties?.[0];
            molecularFormula = props?.MolecularFormula;
            iupacName = iupacName || props?.IUPACName;
          }
        } catch (err) {
          console.log("Could not fetch molecular formula");
        }
      }

      if (!molecularFormula) {
        return {
          success: false,
          error: "Could not determine molecular formula",
        };
      }

      let monoisotopicMass: number;
      let averageMolecularWeight: number;
      let nominalMass: number;
      
      try {
        monoisotopicMass = calculateMonoisotopicMass(molecularFormula);
        averageMolecularWeight = calculateAverageMolecularWeight(molecularFormula);
        nominalMass = calculateNominalMass(molecularFormula);
      } catch (massError: any) {
        return {
          success: false,
          error: `Mass calculation failed: ${massError.message}`,
        };
      }

      const enrichedData = await enrichCompoundData(smiles);

      const compound = await storage.createCompound({
        iupacName: iupacName || input.name || "Unknown",
        commonNames: enrichedData.commonNames,
        casNumber: enrichedData.casNumber || input.cas || null,
        molecularFormula,
        smiles,
        inchi: enrichedData.inchi || input.inchi || null,
        monoisotopicMass,
        averageMolecularWeight,
        nominalMass,
      });

      return {
        success: true,
        compound: {
          id: compound.id,
          iupac_name: compound.iupacName,
          common_names: compound.commonNames,
          cas_number: compound.casNumber,
          molecular_formula: compound.molecularFormula,
          smiles: compound.smiles,
          inchi: compound.inchi,
          monoisotopic_mass: parseFloat(compound.monoisotopicMass),
          average_molecular_weight: parseFloat(compound.averageMolecularWeight),
          nominal_mass: compound.nominalMass,
        },
      };
    } catch (err) {
      return {
        success: false,
        error: err instanceof Error ? err.message : "Unknown error",
      };
    }
  }

  // POST /api/batch-process
  app.post("/api/batch-process", upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: "No file uploaded.",
        });
      }

      const csvContent = req.file.buffer.toString('utf-8');
      const lines = csvContent.trim().split('\n');
      
      if (lines.length < 2) {
        return res.status(400).json({
          success: false,
          error: "CSV file must contain at least one data row.",
        });
      }

      const header = lines[0].toLowerCase().trim();
      if (!header.includes('identifier') || !header.includes('type')) {
        return res.status(400).json({
          success: false,
          error: "CSV must contain 'identifier' and 'type' columns.",
        });
      }

      const dataLines = lines.slice(1).filter(line => line.trim());
      
      const batchJob = await storage.createBatchJob({
        status: "pending",
        totalCompounds: dataLines.length,
        processedCompounds: 0,
        inputFormat: "csv",
        results: [],
      });

      const response: BatchProcessResponse = {
        success: true,
        batch_job_id: batchJob.id,
        status: "pending",
        total_compounds: dataLines.length,
      };

      res.json(response);

      setImmediate(async () => {
        try {
          await storage.updateBatchJob(batchJob.id, { status: "processing" });
          
          const results: any[] = [];

          for (let i = 0; i < dataLines.length; i++) {
            const line = dataLines[i];
            const [identifier, type] = line.split(',').map(s => s.trim());
            
            try {
              const input: any = {};
              if (type === 'name') input.name = identifier;
              else if (type === 'cas') input.cas = identifier;
              else if (type === 'smiles') input.smiles = identifier;
              else if (type === 'inchi') input.inchi = identifier;
              else if (type === 'formula') input.formula = identifier;
              else {
                results.push({
                  identifier,
                  type,
                  compound_id: null,
                  success: false,
                  error: "Invalid type. Must be one of: name, cas, smiles, inchi, formula"
                });
                await storage.updateBatchJob(batchJob.id, {
                  processedCompounds: i + 1,
                });
                continue;
              }

              const result = await identifyCompoundInternal(input);

              if (result.success && result.compound) {
                results.push({
                  identifier,
                  type,
                  compound_id: result.compound.id,
                  success: true,
                  iupac_name: result.compound.iupac_name,
                  molecular_formula: result.compound.molecular_formula,
                  monoisotopic_mass: result.compound.monoisotopic_mass,
                });
              } else {
                results.push({
                  identifier,
                  type,
                  compound_id: null,
                  success: false,
                  error: result.error || "Unknown error"
                });
              }
            } catch (err) {
              results.push({
                identifier,
                type,
                compound_id: null,
                success: false,
                error: err instanceof Error ? err.message : "Unknown error"
              });
            }

            await storage.updateBatchJob(batchJob.id, {
              processedCompounds: i + 1,
            });
          }

          await storage.updateBatchJob(batchJob.id, {
            status: "completed",
            processedCompounds: dataLines.length,
            results,
            completedAt: new Date(),
          });
        } catch (err) {
          console.error("Error in batch processing:", err);
          await storage.updateBatchJob(batchJob.id, {
            status: "failed",
            errorMessage: err instanceof Error ? err.message : "Unknown error",
          });
        }
      });
    } catch (err) {
      console.error("Error processing batch:", err);
      res.status(500).json({
        success: false,
        error: "An unexpected error occurred while processing the batch.",
      });
    }
  });

  // GET /api/batch-status/:jobId
  app.get("/api/batch-status/:jobId", async (req, res) => {
    try {
      const jobId = parseInt(req.params.jobId, 10);
      
      if (isNaN(jobId)) {
        return res.status(400).json({
          success: false,
          error: "Invalid job ID.",
        });
      }

      const job = await storage.getBatchJob(jobId);
      
      if (!job) {
        return res.status(404).json({
          success: false,
          error: "Batch job not found.",
        });
      }

      const response: BatchStatusResponse = {
        success: true,
        status: job.status,
        total_compounds: job.totalCompounds,
        processed_compounds: job.processedCompounds,
        results: job.results as any,
      };

      res.json(response);
    } catch (err) {
      console.error("Error getting batch status:", err);
      res.status(500).json({
        success: false,
        error: "An unexpected error occurred while retrieving batch status.",
      });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
