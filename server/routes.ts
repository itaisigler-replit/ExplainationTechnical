import type { Express } from "express";
import { createServer, type Server } from "http";
import { z } from "zod";
import { iupacConversionRequestSchema, type IupacConversionResponse } from "@shared/schema";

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

  const httpServer = createServer(app);
  return httpServer;
}
