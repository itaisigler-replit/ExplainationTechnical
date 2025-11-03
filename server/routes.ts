import type { Express } from "express";
import { createServer, type Server } from "http";
import { z } from "zod";
import multer from "multer";
import { XMLBuilder } from "fast-xml-parser";
import { 
  iupacConversionRequestSchema, 
  type IupacConversionResponse,
  identifyCompoundRequestSchema,
  type IdentifyCompoundResponse,
  predictMsRequestSchema,
  type PredictMsResponse,
  type BatchProcessResponse,
  type BatchStatusResponse,
  analyzeCompoundQuerySchema,
  type AnalyzeCompoundResponse,
  batchAnalysisRequestSchema,
  type BatchAnalysisResponse,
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
import { 
  predictReactionProducts,
  type ReactionType,
  type ReactionPrediction
} from "./reaction-predictor";

const upload = multer({ storage: multer.memoryStorage() });

// Helper function to convert JSON to XML
function toXML(data: any): string {
  const builder = new XMLBuilder({
    ignoreAttributes: false,
    format: true,
    indentBy: '  ',
    suppressEmptyNode: true,
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n${builder.build({ response: data })}`;
}

// Helper function to check if client accepts XML
function acceptsXML(req: any): boolean {
  const acceptHeader = (req.headers.accept || '').toLowerCase();
  return acceptHeader.includes('application/xml') || acceptHeader.includes('text/xml');
}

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
          signal: AbortSignal.timeout(90000),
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
            signal: AbortSignal.timeout(90000),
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
            signal: AbortSignal.timeout(90000),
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
        signal: AbortSignal.timeout(90000),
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
          signal: AbortSignal.timeout(90000),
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
      
      // Wrap entire lookup in 3-second timeout
      const lookupPromise = (async () => {
        let smiles: string | null = null;
        let molecularFormula: string | null = null;
        let iupacName: string | null = null;

        // If SMILES provided directly, use it
        if (input.smiles) {
          smiles = input.smiles;
        }

        // If InChI, name, or CAS provided, run parallel lookups
        if (!smiles && (input.inchi || input.name || input.cas)) {
          const searchTerm = input.inchi || input.name || input.cas!;
          
          // Create parallel API call promises
          const cactusPromise = (async () => {
            try {
              const cactusUrl = `https://cactus.nci.nih.gov/chemical/structure/${encodeURIComponent(searchTerm)}/smiles`;
              const response = await fetch(cactusUrl, {
                headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
                signal: AbortSignal.timeout(90000),
              });

              if (response.ok) {
                const text = await response.text();
                const cleanSmiles = text.trim().split('\n')[0];
                if (cleanSmiles && !cleanSmiles.toLowerCase().includes('error')) {
                  return { source: 'cactus', smiles: cleanSmiles, molecularFormula: null, iupacName: null };
                }
              }
              return null;
            } catch (err) {
              console.log("Cactus API failed:", err);
              return null;
            }
          })();

          const pubchemPromise = (async () => {
            try {
              let url: string;
              let fetchOptions: RequestInit;

              if (input.inchi) {
                url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/inchi/property/CanonicalSMILES,MolecularFormula,IUPACName/JSON`;
                fetchOptions = {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/x-www-form-urlencoded',
                    'User-Agent': 'IUPAC-Molecule-Drawer/1.0',
                  },
                  body: `inchi=${encodeURIComponent(input.inchi)}`,
                  signal: AbortSignal.timeout(90000),
                };
              } else {
                url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(searchTerm)}/property/CanonicalSMILES,MolecularFormula,IUPACName/JSON`;
                fetchOptions = {
                  headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
                  signal: AbortSignal.timeout(90000),
                };
              }

              const response = await fetch(url, fetchOptions);

              if (response.ok) {
                const data = await response.json();
                const props = data.PropertyTable?.Properties?.[0];
                if (props?.CanonicalSMILES) {
                  return { 
                    source: 'pubchem', 
                    smiles: props.CanonicalSMILES, 
                    molecularFormula: props.MolecularFormula,
                    iupacName: props.IUPACName 
                  };
                }
              }
              return null;
            } catch (err) {
              console.log("PubChem API failed:", err);
              return null;
            }
          })();

          // Run both APIs in parallel and get first successful result
          const results = await Promise.allSettled([cactusPromise, pubchemPromise]);
          
          // Find first successful result
          for (const result of results) {
            if (result.status === 'fulfilled' && result.value) {
              smiles = result.value.smiles;
              molecularFormula = result.value.molecularFormula;
              iupacName = result.value.iupacName;
              break;
            }
          }
        }

        // If formula provided, try quick PubChem lookup (but skip if it takes too long)
        // Formula-only mode doesn't strictly need compound identification
        if (!smiles && input.formula) {
          try {
            const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/formula/${encodeURIComponent(input.formula)}/property/CanonicalSMILES,MolecularFormula,IUPACName/JSON?MaxRecords=1`;
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 90000); // 90s for formula lookup
            
            const response = await fetch(url, {
              headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
              signal: controller.signal,
            });
            clearTimeout(timeoutId);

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
            console.log("Formula lookup timed out or failed (continuing with formula-only mode):", err);
            // Continue - we'll use formula-only mode
          }
        }

        // If we have a formula but no SMILES, allow "formula-only" mode
        if (!smiles && !input.formula) {
          throw new Error("Unable to identify compound. Please check your input and try again.");
        }

        // Get molecular formula if not already fetched
        if (!molecularFormula && smiles) {
          try {
            const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/${encodeURIComponent(smiles)}/property/MolecularFormula,IUPACName/JSON`;
            const response = await fetch(url, {
              headers: { 'User-Agent': 'IUPAC-Molecule-Drawer/1.0' },
              signal: AbortSignal.timeout(90000),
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

        // Use input formula if we couldn't fetch it
        if (!molecularFormula && input.formula) {
          molecularFormula = input.formula;
        }

        if (!molecularFormula) {
          throw new Error("Could not determine molecular formula for this compound.");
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
          throw new Error(`Mass calculation failed: ${massError.message}`);
        }

        // Enrich with additional data (only if we have SMILES)
        const enrichedData = smiles 
          ? await enrichCompoundData(smiles)
          : { commonNames: [], casNumber: null, inchi: null };

        // Store in database
        let compound;
        try {
          console.log("About to create compound with data:", {
            iupacName: iupacName || input.name || "Unknown",
            hasCommonNames: enrichedData.commonNames.length,
            casNumber: enrichedData.casNumber || input.cas || null,
            molecularFormula,
            smiles: smiles ? smiles.substring(0, 20) : "N/A",
            monoisotopicMass,
            averageMolecularWeight,
            nominalMass,
          });
          
          compound = await storage.createCompound({
            iupacName: iupacName || input.name || `Formula: ${molecularFormula}`,
            commonNames: enrichedData.commonNames,
            casNumber: enrichedData.casNumber || input.cas || null,
            molecularFormula,
            smiles: smiles || "N/A",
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
      })();

      // Create timeout promise (3 seconds)
      const timeoutPromise = new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error("Request timeout: Operation took longer than 3 seconds")), 3000);
      });

      // Race between lookup and timeout
      const result = await Promise.race([lookupPromise, timeoutPromise]) as IdentifyCompoundResponse;
      
      res.json(result);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          error: "Invalid request: " + err.errors.map(e => e.message).join(", "),
        });
      }

      console.error("Error identifying compound:", err);
      
      // Handle timeout errors
      if (err instanceof Error && err.message.includes("timeout")) {
        return res.status(408).json({
          success: false,
          error: err.message,
        });
      }

      // Handle other errors with appropriate messages
      if (err instanceof Error) {
        return res.status(200).json({
          success: false,
          error: err.message,
        });
      }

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

  // ============================================================================
  // REST API ENDPOINTS FOR AUTOMATION (per URS Section 3.6)
  // Note: Using /api/automation/* instead of /api/v1/* due to Vite middleware conflicts
  // ============================================================================

  /**
   * GET /api/automation/analyze/:identifier (alias: /api/v1/analyze/:identifier)
   * Single compound analysis endpoint that returns full compound data and MS predictions.
   * 
   * Path Parameters:
   *   - identifier: compound identifier (name, SMILES, InChI, CAS, or formula)
   * 
   * Query Parameters:
   *   - type: optional type hint (name|smiles|inchi|cas|formula)
   * 
   * Returns:
   *   - JSON with compound information and complete MS analysis (ESI+, ESI-, isotope pattern)
   * 
   * Example: GET /api/v1/analyze/aspirin?type=name
   */
  app.get("/api/automation/analyze/:identifier", async (req, res) => {
    try {
      const { identifier } = req.params;
      const queryParams = analyzeCompoundQuerySchema.parse(req.query);
      
      if (!identifier) {
        return res.status(400).json({
          success: false,
          error: "Identifier parameter is required.",
        } as AnalyzeCompoundResponse);
      }

      // Build input object based on type parameter
      const input: any = {};
      const type = queryParams.type;
      
      if (type === 'name') {
        input.name = identifier;
      } else if (type === 'smiles') {
        input.smiles = identifier;
      } else if (type === 'inchi') {
        input.inchi = identifier;
      } else if (type === 'cas') {
        input.cas = identifier;
      } else if (type === 'formula') {
        input.formula = identifier;
      } else {
        // Auto-detect type based on identifier format
        if (identifier.startsWith('InChI=')) {
          input.inchi = identifier;
        } else if (/^\d{2,7}-\d{2}-\d$/.test(identifier)) {
          input.cas = identifier;
        } else if (/^[A-Z][a-z0-9]*(\d+[A-Z][a-z0-9]*)*$/.test(identifier)) {
          input.formula = identifier;
        } else if (/^[A-Z@\[\]\(\)=#\-\+\\\/0-9]+$/.test(identifier) && identifier.length > 3) {
          input.smiles = identifier;
        } else {
          input.name = identifier;
        }
      }

      // Identify compound using existing logic
      const identifyResult = await identifyCompoundInternal(input);
      
      if (!identifyResult.success || !identifyResult.compound) {
        return res.status(200).json({
          success: false,
          error: identifyResult.error || "Unable to identify compound.",
        } as AnalyzeCompoundResponse);
      }

      const compound = identifyResult.compound;
      const molecularWeight = compound.monoisotopic_mass;
      
      // Predict MS fragments for ESI positive
      let esiPositiveFragments: any[] = [];
      try {
        const fragments = predictESIPositiveFragments(
          compound.smiles,
          molecularWeight,
          compound.molecular_formula
        );
        esiPositiveFragments = fragments.map(f => ({
          name: f.name,
          mz: f.mz,
          formula: f.formula,
          intensity: f.intensity,
        }));
      } catch (err) {
        console.error("Error predicting ESI positive fragments:", err);
      }

      // Predict MS fragments for ESI negative
      let esiNegativeFragments: any[] = [];
      try {
        const fragments = predictESINegativeFragments(
          compound.smiles,
          molecularWeight,
          compound.molecular_formula
        );
        esiNegativeFragments = fragments.map(f => ({
          name: f.name,
          mz: f.mz,
          formula: f.formula,
          intensity: f.intensity,
        }));
      } catch (err) {
        console.error("Error predicting ESI negative fragments:", err);
      }

      // Generate isotope pattern
      let isotopePattern: any[] = [];
      try {
        isotopePattern = generateIsotopePattern(compound.molecular_formula);
      } catch (err) {
        console.error("Error generating isotope pattern:", err);
      }

      const response: AnalyzeCompoundResponse = {
        success: true,
        compound: {
          iupac_name: compound.iupac_name,
          common_names: compound.common_names,
          cas_number: compound.cas_number,
          molecular_formula: compound.molecular_formula,
          smiles: compound.smiles,
          inchi: compound.inchi,
          monoisotopic_mass: compound.monoisotopic_mass,
          average_molecular_weight: compound.average_molecular_weight,
          nominal_mass: compound.nominal_mass,
        },
        analysis: {
          esi_positive: esiPositiveFragments,
          esi_negative: esiNegativeFragments,
          isotope_pattern: isotopePattern,
        },
      };

      // Check if client accepts XML
      if (acceptsXML(req)) {
        res.set('Content-Type', 'application/xml');
        return res.send(toXML(response));
      }

      res.json(response);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          error: "Invalid request: " + err.errors.map(e => e.message).join(", "),
        } as AnalyzeCompoundResponse);
      }

      console.error("Error analyzing compound:", err);
      res.status(500).json({
        success: false,
        error: "An unexpected error occurred while analyzing the compound.",
      } as AnalyzeCompoundResponse);
    }
  });

  /**
   * POST /api/automation/batch (alias: /api/v1/batch)
   * Batch compound analysis endpoint with JSON input.
   * Processes up to 10,000 compounds asynchronously.
   * 
   * Request Body:
   *   - compounds: array of { identifier: string, type: string }
   *   - type must be one of: name, smiles, inchi, cas, formula
   * 
   * Returns:
   *   - job_id: number for polling status via GET /api/batch-status/:jobId
   * 
   * Example: POST /api/automation/batch
   *   { "compounds": [{"identifier": "aspirin", "type": "name"}, ...] }
   */
  app.post("/api/automation/batch", async (req, res) => {
    try {
      const { compounds } = batchAnalysisRequestSchema.parse(req.body);

      // Create batch job
      const batchJob = await storage.createBatchJob({
        status: "pending",
        totalCompounds: compounds.length,
        processedCompounds: 0,
        inputFormat: "json",
        results: [],
      });

      const response: BatchAnalysisResponse = {
        success: true,
        job_id: batchJob.id,
      };

      // Check if client accepts XML
      if (acceptsXML(req)) {
        res.set('Content-Type', 'application/xml');
        return res.send(toXML(response));
      }

      res.json(response);

      // Process batch asynchronously
      setImmediate(async () => {
        try {
          await storage.updateBatchJob(batchJob.id, { status: "processing" });
          
          const results: any[] = [];

          for (let i = 0; i < compounds.length; i++) {
            // CHECK FOR CANCELLATION - Add this at start of loop
            const currentJob = await storage.getBatchJob(batchJob.id);
            if (currentJob?.status === "cancelled") {
              console.log(`Batch job ${batchJob.id} was cancelled by user`);
              break; // Stop processing
            }

            const { identifier, type } = compounds[i];
            
            try {
              // Build input object based on type
              const input: any = {};
              if (type === 'name') input.name = identifier;
              else if (type === 'cas') input.cas = identifier;
              else if (type === 'smiles') input.smiles = identifier;
              else if (type === 'inchi') input.inchi = identifier;
              else if (type === 'formula') input.formula = identifier;

              // Identify compound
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

            // Update progress
            await storage.updateBatchJob(batchJob.id, {
              processedCompounds: i + 1,
              results,
            });
          }

          // After loop, check final status
          const finalJob = await storage.getBatchJob(batchJob.id);
          if (finalJob?.status === "cancelled") {
            // Job was cancelled, don't mark as completed
            console.log(`Batch job ${batchJob.id} finished as cancelled`);
          } else {
            // Normal completion
            await storage.updateBatchJob(batchJob.id, {
              status: "completed",
              processedCompounds: compounds.length,
              results,
              completedAt: new Date(),
            });
          }
        } catch (err) {
          console.error("Error in batch processing:", err);
          await storage.updateBatchJob(batchJob.id, {
            status: "failed",
            errorMessage: err instanceof Error ? err.message : "Unknown error",
          });
        }
      });
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          error: "Invalid request: " + err.errors.map(e => e.message).join(", "),
        } as BatchAnalysisResponse);
      }

      console.error("Error processing batch:", err);
      res.status(500).json({
        success: false,
        error: "An unexpected error occurred while processing the batch.",
      } as BatchAnalysisResponse);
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
            signal: AbortSignal.timeout(90000),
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
            signal: AbortSignal.timeout(90000),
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
              signal: AbortSignal.timeout(90000),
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
            signal: AbortSignal.timeout(90000),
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
            signal: AbortSignal.timeout(90000),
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

  // Helper function to convert MOL block to SMILES using Cactus API
  async function molToSmiles(molBlock: string): Promise<string | null> {
    try {
      const response = await fetch('https://cactus.nci.nih.gov/chemical/structure', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'IUPAC-Molecule-Drawer/1.0',
        },
        body: `format=smiles&structure=${encodeURIComponent(molBlock)}`,
        signal: AbortSignal.timeout(90000),
      });

      if (response.ok) {
        const smiles = await response.text();
        const cleanSmiles = smiles.trim().split('\n')[0];
        if (cleanSmiles && !cleanSmiles.toLowerCase().includes('error')) {
          return cleanSmiles;
        }
      }
      return null;
    } catch (err) {
      console.log("MOL to SMILES conversion failed:", err);
      return null;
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

      const fileExtension = req.file.originalname.toLowerCase();
      const fileContent = req.file.buffer.toString('utf-8');
      
      let dataItems: Array<{ identifier: string; type: string }> = [];
      let inputFormat: "csv" | "sdf" | "json" = "csv";

      // Check file type and parse accordingly
      if (fileExtension.endsWith('.csv')) {
        // Existing CSV parsing logic
        const lines = fileContent.trim().split('\n');
        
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
        dataItems = dataLines.map(line => {
          const [identifier, type] = line.split(',').map(s => s.trim());
          return { identifier, type };
        });
        inputFormat = "csv";

      } else if (fileExtension.endsWith('.sdf') || fileExtension.endsWith('.mol')) {
        // New SDF parsing logic
        inputFormat = "sdf";
        
        // Split SDF file by $$$$ delimiter
        const molecules = fileContent.split('$$$$').filter(block => block.trim());
        
        if (molecules.length === 0) {
          return res.status(400).json({
            success: false,
            error: "SDF file contains no valid molecules.",
          });
        }

        // For SDF files, we'll convert each MOL block to SMILES later in processing
        // Store the MOL blocks as identifiers with type 'sdf_mol'
        dataItems = molecules.map((molBlock, index) => ({
          identifier: molBlock.trim(),
          type: 'sdf_mol'
        }));

      } else {
        return res.status(400).json({
          success: false,
          error: "Invalid file type. Please upload a CSV or SDF file.",
        });
      }

      if (dataItems.length === 0) {
        return res.status(400).json({
          success: false,
          error: "File contains no valid data.",
        });
      }
      
      const batchJob = await storage.createBatchJob({
        status: "pending",
        totalCompounds: dataItems.length,
        processedCompounds: 0,
        inputFormat,
        results: [],
      });

      const response: BatchProcessResponse = {
        success: true,
        batch_job_id: batchJob.id,
        status: "pending",
        total_compounds: dataItems.length,
      };

      res.json(response);

      setImmediate(async () => {
        try {
          await storage.updateBatchJob(batchJob.id, { status: "processing" });
          
          const results: any[] = [];

          for (let i = 0; i < dataItems.length; i++) {
            // CHECK FOR CANCELLATION - Add this at start of loop
            const currentJob = await storage.getBatchJob(batchJob.id);
            if (currentJob?.status === "cancelled") {
              console.log(`Batch job ${batchJob.id} was cancelled by user`);
              break; // Stop processing
            }

            const { identifier, type } = dataItems[i];
            
            try {
              let input: any = {};
              let displayIdentifier = identifier;

              // Handle SDF MOL blocks specially
              if (type === 'sdf_mol') {
                // Convert MOL block to SMILES using Cactus API
                const smiles = await molToSmiles(identifier);
                
                if (!smiles) {
                  results.push({
                    identifier: `Molecule ${i + 1}`,
                    type: 'sdf',
                    compound_id: null,
                    success: false,
                    error: "Failed to convert MOL block to SMILES"
                  });
                  await storage.updateBatchJob(batchJob.id, {
                    processedCompounds: i + 1,
                    results,
                  });
                  continue;
                }

                input.smiles = smiles;
                displayIdentifier = `Molecule ${i + 1}`;
              } else {
                // Regular CSV input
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
                    results,
                  });
                  continue;
                }
              }

              const result = await identifyCompoundInternal(input);

              if (result.success && result.compound) {
                results.push({
                  identifier: displayIdentifier,
                  type: type === 'sdf_mol' ? 'sdf' : type,
                  compound_id: result.compound.id,
                  success: true,
                  iupac_name: result.compound.iupac_name,
                  molecular_formula: result.compound.molecular_formula,
                  monoisotopic_mass: result.compound.monoisotopic_mass,
                });
              } else {
                results.push({
                  identifier: displayIdentifier,
                  type: type === 'sdf_mol' ? 'sdf' : type,
                  compound_id: null,
                  success: false,
                  error: result.error || "Unknown error"
                });
              }
            } catch (err) {
              results.push({
                identifier: type === 'sdf_mol' ? `Molecule ${i + 1}` : identifier,
                type: type === 'sdf_mol' ? 'sdf' : type,
                compound_id: null,
                success: false,
                error: err instanceof Error ? err.message : "Unknown error"
              });
            }

            await storage.updateBatchJob(batchJob.id, {
              processedCompounds: i + 1,
              results,
            });
          }

          // After loop, check final status
          const finalJob = await storage.getBatchJob(batchJob.id);
          if (finalJob?.status === "cancelled") {
            // Job was cancelled, don't mark as completed
            console.log(`Batch job ${batchJob.id} finished as cancelled`);
          } else {
            // Normal completion
            await storage.updateBatchJob(batchJob.id, {
              status: "completed",
              processedCompounds: dataItems.length,
              results,
              completedAt: new Date(),
            });
          }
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

  // POST /api/cancel-batch/:jobId - Cancel a running batch job
  app.post("/api/cancel-batch/:jobId", async (req, res) => {
    try {
      const jobId = parseInt(req.params.jobId);
      
      if (isNaN(jobId)) {
        return res.status(400).json({ success: false, error: "Invalid job ID" });
      }

      // Get current job status
      const job = await storage.getBatchJob(jobId);
      
      if (!job) {
        return res.status(404).json({ success: false, error: "Batch job not found" });
      }

      // Only allow cancelling jobs that are pending or processing
      if (job.status !== "pending" && job.status !== "processing") {
        return res.status(400).json({ 
          success: false, 
          error: `Cannot cancel job with status: ${job.status}` 
        });
      }

      // Update status to cancelled
      await storage.updateBatchJob(jobId, { 
        status: "cancelled",
        completedAt: new Date(),
      });

      res.json({ 
        success: true, 
        message: "Batch job cancelled successfully",
        job_id: jobId,
      });
    } catch (error) {
      console.error("Error cancelling batch job:", error);
      res.status(500).json({ 
        success: false, 
        error: "Failed to cancel batch job" 
      });
    }
  });

  // POST /api/predict-reaction
  // Predict degradation products for a given compound and reaction type
  app.post("/api/predict-reaction", async (req, res) => {
    try {
      const requestSchema = z.object({
        compound_name: z.string().min(1, "Compound name is required"),
        smiles: z.string().min(1, "SMILES is required"),
        molecular_formula: z.string().min(1, "Molecular formula is required"),
        reaction_type: z.enum(['oxidation', 'heat', 'base_hydrolysis', 'acid_hydrolysis', 'photolytic']),
      });

      const { compound_name, smiles, molecular_formula, reaction_type } = requestSchema.parse(req.body);

      // Predict reaction products
      const prediction: ReactionPrediction = predictReactionProducts(
        compound_name,
        smiles,
        molecular_formula,
        reaction_type as ReactionType
      );

      // Calculate masses for products using mass calculator
      for (const product of prediction.products) {
        if (product.smiles && product.smiles !== smiles) {
          try {
            const mass = calculateMonoisotopicMass(product.smiles);
            if (mass) {
              product.monoisotopicMass = mass;
            }
          } catch (err) {
            console.warn(`Could not calculate mass for product: ${product.name}`, err);
          }
        }
      }

      res.json({
        success: true,
        prediction,
      });
    } catch (err) {
      console.error("Error predicting reaction products:", err);
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          success: false,
          error: err.errors[0]?.message || "Invalid request data",
        });
      }
      res.status(500).json({
        success: false,
        error: "An unexpected error occurred while predicting reaction products.",
      });
    }
  });

  // ============================================================================
  // PHASE 2: MOLECULE DATABASE SEARCH ENDPOINTS
  // ============================================================================

  app.get("/api/database/search", async (req, res) => {
    try {
      const { MoleculeSearchEngine } = await import("./molecule-search");
      const searchEngine = new MoleculeSearchEngine();

      const mode = (req.query.mode as string) || 'name';
      const query = (req.query.query as string) || '';
      const limit = parseInt(req.query.limit as string) || 100;

      const results = await searchEngine.search({
        mode: mode as any,
        query,
        limit,
      });

      res.json({
        success: true,
        results,
        count: results.length,
      });
    } catch (err) {
      console.error("Error searching database:", err);
      res.status(500).json({
        success: false,
        error: "Failed to search molecule database",
      });
    }
  });

  app.get("/api/database/stats", async (req, res) => {
    try {
      const { MoleculeSearchEngine } = await import("./molecule-search");
      const searchEngine = new MoleculeSearchEngine();
      const stats = await searchEngine.getStatistics();

      res.json({
        success: true,
        stats,
      });
    } catch (err) {
      console.error("Error getting database stats:", err);
      res.status(500).json({
        success: false,
        error: "Failed to get database statistics",
      });
    }
  });

  app.post("/api/download/start", async (req, res) => {
    try {
      const { DownloadManager } = await import("./download-manager");
      const downloadManager = new DownloadManager();

      const { databaseName } = z.object({
        databaseName: z.string().min(1),
      }).parse(req.body);

      const jobId = await downloadManager.startDownload(databaseName);

      res.json({
        success: true,
        jobId,
        message: `Download started for ${databaseName}`,
      });
    } catch (err) {
      console.error("Error starting download:", err);
      res.status(500).json({
        success: false,
        error: err instanceof Error ? err.message : "Failed to start download",
      });
    }
  });

  app.get("/api/download/status/:jobId", async (req, res) => {
    try {
      const { DownloadManager } = await import("./download-manager");
      const downloadManager = new DownloadManager();

      const jobId = parseInt(req.params.jobId);
      const job = await downloadManager.getJobStatus(jobId);

      if (!job) {
        return res.status(404).json({
          success: false,
          error: "Download job not found",
        });
      }

      res.json({
        success: true,
        job,
      });
    } catch (err) {
      console.error("Error getting download status:", err);
      res.status(500).json({
        success: false,
        error: "Failed to get download status",
      });
    }
  });

  app.get("/api/download/jobs", async (req, res) => {
    try {
      const { DownloadManager } = await import("./download-manager");
      const downloadManager = new DownloadManager();

      const limit = parseInt(req.query.limit as string) || 50;
      const jobs = await downloadManager.listJobs(limit);

      res.json({
        success: true,
        jobs,
      });
    } catch (err) {
      console.error("Error listing download jobs:", err);
      res.status(500).json({
        success: false,
        error: "Failed to list download jobs",
      });
    }
  });

  // ============================================================================
  // SPECTRUM IMAGE UPLOAD & OCR
  // ============================================================================

  app.post("/api/spectrum/upload-image", upload.single('spectrum'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          error: "No image file provided",
        });
      }

      const { SpectrumOCR } = await import("./spectrum-ocr");
      const ocrEngine = new SpectrumOCR();

      const spectrumData = await ocrEngine.extractSpectrumData(req.file.buffer);

      res.json({
        success: true,
        spectrum: spectrumData,
      });
    } catch (err) {
      console.error("Error processing spectrum image:", err);
      res.status(500).json({
        success: false,
        error: err instanceof Error ? err.message : "Failed to process spectrum image",
      });
    }
  });

  app.post("/api/spectrum/match", async (req, res) => {
    try {
      const { extracted, predicted, tolerance } = z.object({
        extracted: z.object({
          peaks: z.array(z.object({
            mz: z.number(),
            intensity: z.number(),
          })),
        }),
        predicted: z.array(z.object({
          mz: z.number(),
          intensity: z.number().optional(),
        })),
        tolerance: z.number().optional(),
      }).parse(req.body);

      const { SpectrumOCR } = await import("./spectrum-ocr");
      const ocrEngine = new SpectrumOCR();

      const matchResult = ocrEngine.matchSpectrum(
        extracted as any,
        predicted,
        tolerance
      );

      res.json({
        success: true,
        ...matchResult,
      });
    } catch (err) {
      console.error("Error matching spectrum:", err);
      res.status(500).json({
        success: false,
        error: "Failed to match spectrum",
      });
    }
  });

  // ============================================================================
  // VENDOR COMPARISON ENDPOINTS
  // ============================================================================

  app.get("/api/vendor/search", async (req, res) => {
    try {
      const { VendorMatcher } = await import("./vendor-matcher");
      const matcher = new VendorMatcher();

      const params = {
        cas: req.query.cas as string,
        smiles: req.query.smiles as string,
        name: req.query.name as string,
        minPurity: req.query.minPurity ? parseFloat(req.query.minPurity as string) : undefined,
        maxPrice: req.query.maxPrice ? parseFloat(req.query.maxPrice as string) : undefined,
      };

      const matches = await matcher.search(params);

      res.json({
        success: true,
        matches,
        count: matches.length,
      });
    } catch (err) {
      console.error("Error searching vendors:", err);
      res.status(500).json({
        success: false,
        error: "Failed to search vendor products",
      });
    }
  });

  // ========================================
  // AI Chemistry Analysis Routes
  // ========================================
  
  const { aiChemistryService } = await import("./ai-chemistry-service");
  
  /**
   * AI-powered chemical analysis endpoint
   */
  app.post("/api/ai/analyze", async (req, res) => {
    try {
      const { AIAnalysisRequestSchema } = await import("./ai-chemistry-service");
      const request = AIAnalysisRequestSchema.parse(req.body);
      
      // Track progress updates
      const progressUpdates: any[] = [];
      
      const result = await aiChemistryService.analyzeWithProgress(
        request,
        (update) => {
          progressUpdates.push(update);
          // Could use SSE or WebSocket to stream progress to client
        }
      );
      
      res.json({
        success: true,
        ...result,
        progressHistory: progressUpdates,
      });
    } catch (err) {
      console.error("AI analysis error:", err);
      res.status(500).json({
        success: false,
        error: err instanceof Error ? err.message : "AI analysis failed",
      });
    }
  });

  // ========================================
  // Proxy API Routes - Retrieve molecules from external databases without storing
  // ========================================
  
  const { proxyAPIService } = await import("./proxy-api-service");
  
  /**
   * Autocomplete endpoint for fast molecule suggestions
   */
  app.post("/api/proxy/autocomplete", async (req, res) => {
    try {
      const schema = z.object({
        query: z.string().min(2),
        mode: z.string(),
        limit: z.number().optional().default(10),
      });
      
      const { query, mode, limit } = schema.parse(req.body);
      const result = await proxyAPIService.autocomplete(query, mode, limit);
      
      res.json(result);
    } catch (err) {
      console.error("Autocomplete error:", err);
      res.status(500).json({
        success: false,
        error: "Autocomplete failed",
        suggestions: [],
      });
    }
  });

  /**
   * Search across multiple external databases (PubChem, ChEMBL, HMDB, ChEBI, COCONUT)
   * Returns aggregated results without storing them locally
   */
  app.post("/api/proxy/search", async (req, res) => {
    try {
      const schema = z.object({
        mode: z.enum(['name', 'cas', 'smiles', 'inchi', 'formula', 'mass']),
        query: z.string().min(1),
        limit: z.number().optional().default(20),
        providers: z.array(z.string()).optional(),
        timeout: z.number().optional().default(10000),
      });
      
      const options = schema.parse(req.body);
      const result = await proxyAPIService.search(options);
      
      // Transform molecules to match frontend interface
      const transformedMolecules = result.molecules.map(mol => ({
        id: `${mol.source}:${mol.inchiKey || mol.smiles}`,
        name: mol.commonName || mol.iupacName || 'Unknown',
        cas: mol.casNumber || '',
        smiles: mol.smiles || '',
        inchi: mol.inchi || '',
        inchiKey: mol.inchiKey || '',
        formula: mol.molecularFormula || '',
        mass: mol.molecularWeight || mol.monoisotopicMass || 0,
        sourceDatabase: mol.source || 'Unknown',
      }));
      
      res.json({
        success: true,
        molecules: transformedMolecules,
        metadata: result.metadata,
      });
    } catch (error) {
      console.error("Proxy search error:", error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : "Search failed",
      });
    }
  });
  
  /**
   * Fetch a single compound from the best available provider
   */
  app.get("/api/proxy/compound/:identifier", async (req, res) => {
    try {
      const { identifier } = req.params;
      const type = (req.query.type as 'cas' | 'smiles' | 'inchi' | 'inchikey') || 'smiles';
      
      const molecule = await proxyAPIService.fetchCompound(identifier, type);
      
      if (!molecule) {
        return res.status(404).json({
          success: false,
          error: "Molecule not found in any database",
        });
      }
      
      res.json({
        success: true,
        molecule,
      });
    } catch (error) {
      console.error("Proxy fetch error:", error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : "Fetch failed",
      });
    }
  });
  
  /**
   * Get status of all external providers
   */
  app.get("/api/proxy/providers", async (req, res) => {
    try {
      const status = await proxyAPIService.getProviderStatus();
      
      res.json({
        success: true,
        providers: status,
      });
    } catch (error) {
      console.error("Provider status error:", error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : "Status check failed",
      });
    }
  });
  
  /**
   * Get cache statistics
   */
  app.get("/api/proxy/cache/stats", async (req, res) => {
    try {
      const stats = proxyAPIService.getCacheStats();
      
      res.json({
        success: true,
        cache: stats,
      });
    } catch (error) {
      console.error("Cache stats error:", error);
      res.status(500).json({
        success: false,
        error: error instanceof Error ? error.message : "Stats retrieval failed",
      });
    }
  });
  
  // Clear expired cache entries every 5 minutes
  setInterval(() => {
    proxyAPIService.clearExpiredCache();
  }, 5 * 60 * 1000);

  const httpServer = createServer(app);
  return httpServer;
}
