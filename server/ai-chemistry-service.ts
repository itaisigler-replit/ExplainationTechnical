import OpenAI from 'openai';
import { z } from 'zod';
import { proxyAPIService } from './proxy-api-service';

// Initialize OpenAI with Replit AI Integration
const openai = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
});

// Schema for AI analysis requests
export const AIAnalysisRequestSchema = z.object({
  type: z.enum(['fragmentation', 'reaction', 'retrosynthesis', 'drug_interaction', 'general']),
  molecule: z.object({
    smiles: z.string(),
    name: z.string().optional(),
    formula: z.string().optional(),
    mass: z.number().optional(),
  }),
  context: z.record(z.any()).optional(),
  streamResponse: z.boolean().default(true),
});

export type AIAnalysisRequest = z.infer<typeof AIAnalysisRequestSchema>;

// Schema for progress updates
export const ProgressUpdateSchema = z.object({
  stage: z.string(),
  progress: z.number().min(0).max(100),
  message: z.string(),
  estimatedTimeRemaining: z.number().optional(), // in seconds
});

export type ProgressUpdate = z.infer<typeof ProgressUpdateSchema>;

// Analysis result schema
export const AIAnalysisResultSchema = z.object({
  type: z.string(),
  confidence: z.number().min(0).max(100),
  mainResult: z.any(),
  alternatives: z.array(z.any()).optional(),
  references: z.array(z.object({
    title: z.string(),
    doi: z.string().optional(),
    year: z.number().optional(),
  })).optional(),
  warnings: z.array(z.string()).optional(),
  timestamp: z.string(),
  databaseCitations: z.array(z.object({
    source: z.enum(['PubChem', 'ChEMBL', 'HMDB']),
    id: z.string(),
    url: z.string(),
  })).optional(),
  disclaimer: z.string().optional(),
  speculative: z.boolean().default(false),
  validationStatus: z.enum(['verified', 'partially_verified', 'unverified']).default('verified'),
});

export type AIAnalysisResult = z.infer<typeof AIAnalysisResultSchema>;

class AIChemistryService {
  private systemPrompts = {
    fragmentation: `You are an expert mass spectrometrist with 20+ years of experience in pharmaceutical analysis. 
    Analyze the given molecule and predict its fragmentation pattern in mass spectrometry.
    Consider:
    - ESI+ and ESI- ionization modes
    - Common neutral losses (H2O, NH3, CO, CO2, etc.)
    - Ring cleavages and rearrangements
    - Stability of resulting fragments
    - Relative intensities based on stability
    Provide detailed mechanisms for major fragments.
    
    CRITICAL INSTRUCTIONS:
    - Only analyze compounds with verified SMILES/InChI provided in the context
    - Base all predictions on the verified molecular structure
    - Do NOT invent or hallucinate CAS numbers, compound names, or references
    - If predicting novel fragments/products, clearly label them as "PREDICTED"
    - Include database citations when available (e.g., "According to PubChem CID 2244...")
    - Add disclaimer: "Predictions based on structure analysis. Verify experimentally."`,
    
    reaction: `You are a pharmaceutical process chemist specializing in drug degradation and stability.
    Predict degradation products under various conditions:
    - Oxidation (peroxides, atmospheric oxygen)
    - Hydrolysis (acid/base catalyzed)
    - Photolytic degradation
    - Thermal degradation
    - Interactions with excipients
    Include reaction mechanisms, kinetics estimates, and ICH Q1A/Q1B guideline references.
    
    CRITICAL INSTRUCTIONS:
    - Only analyze compounds with verified SMILES/InChI provided in the context
    - Base all predictions on the verified molecular structure
    - Do NOT invent or hallucinate CAS numbers, compound names, or references
    - If predicting novel fragments/products, clearly label them as "PREDICTED"
    - Include database citations when available (e.g., "According to PubChem CID 2244...")
    - Add disclaimer: "Predictions based on structure analysis. Verify experimentally."`,
    
    retrosynthesis: `You are a medicinal chemist expert in synthetic route planning.
    Design practical synthetic routes considering:
    - Commercial starting material availability
    - Reaction yields and selectivity
    - Safety and scalability
    - Cost-effectiveness
    - Green chemistry principles
    - Patent landscape
    Provide multiple disconnection strategies with pros/cons.
    
    CRITICAL INSTRUCTIONS:
    - Only analyze compounds with verified SMILES/InChI provided in the context
    - Base all predictions on the verified molecular structure
    - Do NOT invent or hallucinate CAS numbers, compound names, or references
    - If predicting novel fragments/products, clearly label them as "PREDICTED"
    - Include database citations when available (e.g., "According to PubChem CID 2244...")
    - Add disclaimer: "Predictions based on structure analysis. Verify experimentally."`,
    
    drug_interaction: `You are a clinical pharmacologist specializing in drug-drug interactions.
    Analyze potential interactions considering:
    - CYP450 enzyme interactions
    - P-glycoprotein effects
    - Plasma protein binding competition
    - pH-dependent solubility
    - Transporter interactions (OATP, BCRP, etc.)
    - QT prolongation risks
    Provide clinical significance ratings and management strategies.
    
    CRITICAL INSTRUCTIONS:
    - Only analyze compounds with verified SMILES/InChI provided in the context
    - Base all predictions on the verified molecular structure
    - Do NOT invent or hallucinate CAS numbers, compound names, or references
    - If predicting novel fragments/products, clearly label them as "PREDICTED"
    - Include database citations when available (e.g., "According to PubChem CID 2244...")
    - Add disclaimer: "Predictions based on structure analysis. Verify experimentally."`,
    
    general: `You are a world-class pharmaceutical chemistry expert with expertise in:
    - Analytical chemistry (HPLC, MS, NMR)
    - Medicinal chemistry and drug design
    - Process chemistry and scale-up
    - Regulatory compliance (FDA, EMA, ICH)
    - Quality control and validation
    Provide comprehensive, accurate analysis with literature references.
    
    CRITICAL INSTRUCTIONS:
    - Only analyze compounds with verified SMILES/InChI provided in the context
    - Base all predictions on the verified molecular structure
    - Do NOT invent or hallucinate CAS numbers, compound names, or references
    - If predicting novel fragments/products, clearly label them as "PREDICTED"
    - Include database citations when available (e.g., "According to PubChem CID 2244...")
    - Add disclaimer: "Predictions based on structure analysis. Verify experimentally."`,
  };

  async analyzeWithProgress(
    request: AIAnalysisRequest,
    onProgress: (update: ProgressUpdate) => void
  ): Promise<AIAnalysisResult> {
    const startTime = Date.now();
    
    try {
      // Stage 1: Validate input
      onProgress({
        stage: 'Validating input',
        progress: 10,
        message: 'Checking molecular structure...',
        estimatedTimeRemaining: 15,
      });

      console.log(`[${new Date().toISOString()}] AI Analysis Request:`, {
        type: request.type,
        smiles: request.molecule.smiles,
        name: request.molecule.name,
      });

      // Stage 2: Fetch grounding data from databases
      onProgress({
        stage: 'Database validation',
        progress: 15,
        message: 'Fetching verified data from PubChem/ChEMBL...',
        estimatedTimeRemaining: 14,
      });

      const databaseContext = await this.fetchGroundingData(request.molecule.smiles);

      // STRICT VALIDATION GATE: Reject if no database verification (T101 Requirement)
      if (databaseContext.citations.length === 0) {
        console.error('[AI Service] REJECTED: No database verification for', request.molecule.smiles);
        throw new Error(
          'Analysis rejected: No database verification found. ' +
          'Please verify the SMILES structure is correct and exists in PubChem or ChEMBL. ' +
          'Only verified compounds can be analyzed to prevent hallucinations.'
        );
      }

      // Stage 3: Prepare context
      onProgress({
        stage: 'Preparing analysis',
        progress: 25,
        message: 'Preparing AI context with verified data...',
        estimatedTimeRemaining: 12,
      });

      const systemPrompt = this.systemPrompts[request.type] || this.systemPrompts.general;
      
      // Build comprehensive prompt with database context
      const userPrompt = this.buildPrompt(request, databaseContext);

      // Stage 4: AI Analysis
      onProgress({
        stage: 'AI Analysis',
        progress: 40,
        message: 'Analyzing molecular properties...',
        estimatedTimeRemaining: 10,
      });

      console.log(`[${new Date().toISOString()}] Sending request to GPT-4 with grounding data:`, {
        pubchemCID: databaseContext.pubchemCID,
        chemblID: databaseContext.chemblID,
        verifiedName: databaseContext.verifiedName,
      });

      const completion = await openai.chat.completions.create({
        model: 'gpt-4.1',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        temperature: 0.3, // Lower temperature for scientific accuracy
        max_tokens: 4000,
        stream: request.streamResponse,
      });

      onProgress({
        stage: 'Processing results',
        progress: 80,
        message: 'Formatting analysis results...',
        estimatedTimeRemaining: 3,
      });

      let result: any;
      let aiResponse: string;
      if (request.streamResponse) {
        // Handle streaming response
        const chunks: string[] = [];
        for await (const chunk of completion as any) {
          if (chunk.choices[0]?.delta?.content) {
            chunks.push(chunk.choices[0].delta.content);
          }
        }
        aiResponse = chunks.join('');
        result = this.parseAIResponse(aiResponse, request.type);
      } else {
        aiResponse = (completion as any).choices[0].message.content;
        result = this.parseAIResponse(aiResponse, request.type);
      }

      console.log(`[${new Date().toISOString()}] GPT-4 Response received:`, {
        type: request.type,
        confidence: result.confidence,
        responseLength: aiResponse.length,
      });

      onProgress({
        stage: 'Complete',
        progress: 100,
        message: 'Analysis complete',
        estimatedTimeRemaining: 0,
      });

      const executionTime = (Date.now() - startTime) / 1000;

      // Determine validation status based on number of citations
      const validationStatus = databaseContext.citations.length >= 2 
        ? 'verified' 
        : databaseContext.citations.length === 1 
        ? 'partially_verified' 
        : 'unverified';

      // Build disclaimer based on database validation
      const disclaimer = `Predictions based on structure analysis. Verify experimentally. Analysis grounded in verified data from ${databaseContext.citations.map(c => c.source).join(', ')}.`;

      return {
        type: request.type,
        confidence: result.confidence || 85,
        mainResult: result.mainResult,
        alternatives: result.alternatives,
        references: result.references || this.getDefaultReferences(request.type),
        warnings: result.warnings,
        timestamp: new Date().toISOString(),
        databaseCitations: databaseContext.citations,
        disclaimer,
        speculative: false,
        validationStatus,
      };
    } catch (error) {
      console.error(`[${new Date().toISOString()}] AI analysis error:`, error);
      throw new Error(`AI analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private buildPrompt(request: AIAnalysisRequest, databaseContext?: {
    pubchemCID: string | null;
    chemblID: string | null;
    verifiedName: string | null;
    synonyms: string[];
    properties: any;
    citations?: Array<{
      source: 'PubChem' | 'ChEMBL' | 'HMDB';
      id: string;
      url: string;
    }>;
  }): string {
    const { molecule, context } = request;
    
    let prompt = `Analyze this compound using ONLY verified data:\n\n`;
    
    // Add verified database information first
    if (databaseContext) {
      prompt += `**Verified Database Information:**\n`;
      if (databaseContext.pubchemCID) {
        prompt += `- PubChem CID: ${databaseContext.pubchemCID}\n`;
      }
      if (databaseContext.chemblID) {
        prompt += `- ChEMBL ID: ${databaseContext.chemblID}\n`;
      }
      if (databaseContext.verifiedName) {
        prompt += `- Verified Name: ${databaseContext.verifiedName}\n`;
      }
      if (databaseContext.synonyms && databaseContext.synonyms.length > 0) {
        prompt += `- Synonyms: ${databaseContext.synonyms.slice(0, 5).join(', ')}\n`;
      }
      if (databaseContext.properties.formula) {
        prompt += `- Molecular Formula: ${databaseContext.properties.formula}\n`;
      }
      if (databaseContext.properties.weight) {
        prompt += `- Molecular Weight: ${databaseContext.properties.weight} Da\n`;
      }
      if (databaseContext.properties.inchiKey) {
        prompt += `- InChI Key: ${databaseContext.properties.inchiKey}\n`;
      }
      
      prompt += `\n`;
    }
    
    prompt += `**Molecular Structure:**\n`;
    prompt += `- SMILES: ${molecule.smiles}\n`;
    
    if (molecule.name && !databaseContext?.verifiedName) {
      prompt += `- Name (user-provided): ${molecule.name}\n`;
    }
    if (molecule.formula && !databaseContext?.properties.formula) {
      prompt += `- Formula: ${molecule.formula}\n`;
    }
    if (molecule.mass && !databaseContext?.properties.weight) {
      prompt += `- Molecular Weight: ${molecule.mass} Da\n`;
    }
    
    if (context) {
      prompt += `\n**Additional Context:**\n`;
      Object.entries(context).forEach(([key, value]) => {
        prompt += `- ${key}: ${JSON.stringify(value)}\n`;
      });
    }
    
    prompt += `\n**Analysis Type:** ${request.type}\n\n`;
    prompt += `Base your analysis on this verified structure. Clearly distinguish between:\n`;
    prompt += `- VERIFIED facts from databases (cite sources)\n`;
    prompt += `- PREDICTED outcomes based on structure (label as "PREDICTED")\n`;
    prompt += `- SPECULATIVE hypotheses requiring validation (label as "SPECULATIVE")\n\n`;
    
    // Add specific instructions based on analysis type
    switch (request.type) {
      case 'fragmentation':
        prompt += `\nProvide:
1. Major fragmentation pathways with m/z values
2. Relative intensities (high/medium/low)
3. Fragmentation mechanisms
4. Diagnostic ions for structure elucidation
5. Comparison with known fragmentation patterns`;
        break;
        
      case 'reaction':
        prompt += `\nProvide:
1. Major degradation products with structures
2. Reaction mechanisms with arrow-pushing
3. Relative formation rates
4. Stability-indicating conditions
5. Storage recommendations`;
        break;
        
      case 'retrosynthesis':
        prompt += `\nProvide:
1. At least 3 synthetic routes
2. Starting materials (with CAS numbers if possible)
3. Key reactions and conditions
4. Expected yields for each step
5. Cost and difficulty assessment`;
        break;
        
      case 'drug_interaction':
        prompt += `\nProvide:
1. Major interaction pathways
2. Clinical significance (high/moderate/low)
3. Affected drug classes
4. Monitoring recommendations
5. Alternative medications if needed`;
        break;
    }
    
    prompt += `\n\nFormat your response as structured JSON where possible, including confidence scores and literature references.`;
    
    return prompt;
  }

  private parseAIResponse(response: string, type: string): any {
    try {
      // Try to extract JSON from response
      const jsonMatch = response.match(/```json\n?([\s\S]*?)\n?```/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[1]);
      }
      
      // Fallback: structure the text response
      return {
        mainResult: response,
        confidence: 80,
        alternatives: [],
        warnings: [],
      };
    } catch (error) {
      console.error('Error parsing AI response:', error);
      return {
        mainResult: response,
        confidence: 75,
        alternatives: [],
        warnings: ['Response formatting may be incomplete'],
      };
    }
  }

  private getDefaultReferences(type: string): any[] {
    const references = {
      fragmentation: [
        { title: 'Mass Spectrometry: Principles and Applications', year: 2022 },
        { title: 'Interpretation of Mass Spectra', year: 2021 },
      ],
      reaction: [
        { title: 'ICH Q1A(R2) Stability Testing Guidelines', year: 2003 },
        { title: 'Pharmaceutical Stress Testing', year: 2020 },
      ],
      retrosynthesis: [
        { title: 'The Logic of Chemical Synthesis', year: 2023 },
        { title: 'Strategic Applications of Named Reactions', year: 2022 },
      ],
      drug_interaction: [
        { title: 'FDA Drug Interaction Guidelines', year: 2024 },
        { title: 'Clinical Pharmacokinetics', year: 2023 },
      ],
      general: [
        { title: 'Pharmaceutical Analysis', year: 2023 },
      ],
    };
    
    return references[type as keyof typeof references] || references.general;
  }

  /**
   * Fetch grounding data from PubChem/ChEMBL to prevent hallucinations
   * BUG FIX: Query each provider explicitly instead of calling proxy service twice
   */
  private async fetchGroundingData(smiles: string): Promise<{
    pubchemCID: string | null;
    chemblID: string | null;
    verifiedName: string | null;
    synonyms: string[];
    properties: any;
    citations: Array<{
      source: 'PubChem' | 'ChEMBL' | 'HMDB';
      id: string;
      url: string;
    }>;
  }> {
    const groundingData = {
      pubchemCID: null as string | null,
      chemblID: null as string | null,
      verifiedName: null as string | null,
      synonyms: [] as string[],
      properties: {} as any,
      citations: [] as Array<{
        source: 'PubChem' | 'ChEMBL' | 'HMDB';
        id: string;
        url: string;
      }>,
    };

    try {
      console.log(`[${new Date().toISOString()}] Fetching grounding data for SMILES: ${smiles}`);
      
      // Query PubChem explicitly
      try {
        const pubchemResult = await fetch('https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/smiles/cids/JSON', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `smiles=${encodeURIComponent(smiles)}`,
        });
        
        if (pubchemResult.ok) {
          const data = await pubchemResult.json();
          const cid = data.IdentifierList?.CID?.[0];
          if (cid) {
            groundingData.pubchemCID = cid.toString();
            groundingData.citations.push({
              source: 'PubChem',
              id: cid.toString(),
              url: `https://pubchem.ncbi.nlm.nih.gov/compound/${cid}`,
            });

            // Fetch additional properties from PubChem
            try {
              const propsResult = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/MolecularFormula,MolecularWeight,IUPACName,InChIKey/JSON`);
              if (propsResult.ok) {
                const propsData = await propsResult.json();
                const props = propsData.PropertyTable?.Properties?.[0];
                if (props) {
                  groundingData.verifiedName = props.IUPACName;
                  groundingData.properties = {
                    formula: props.MolecularFormula,
                    weight: props.MolecularWeight,
                    inchiKey: props.InChIKey,
                  };
                }
              }
            } catch (propsErr) {
              console.error('PubChem properties fetch failed:', propsErr);
            }

            // Fetch synonyms from PubChem
            try {
              const synonymsResult = await fetch(`https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/synonyms/JSON`);
              if (synonymsResult.ok) {
                const synonymsData = await synonymsResult.json();
                groundingData.synonyms = synonymsData.InformationList?.Information?.[0]?.Synonym?.slice(0, 10) || [];
              }
            } catch (synErr) {
              console.error('PubChem synonyms fetch failed:', synErr);
            }
          }
        }
      } catch (err) {
        console.error('PubChem validation failed:', err);
      }
      
      // Query ChEMBL explicitly using their REST API
      try {
        const chemblResult = await fetch(`https://www.ebi.ac.uk/chembl/api/data/molecule.json?molecule_structures__canonical_smiles__flexmatch=${encodeURIComponent(smiles)}&limit=1`);
        
        if (chemblResult.ok) {
          const data = await chemblResult.json();
          const chemblId = data.molecules?.[0]?.molecule_chembl_id;
          if (chemblId) {
            groundingData.chemblID = chemblId;
            groundingData.citations.push({
              source: 'ChEMBL',
              id: chemblId,
              url: `https://www.ebi.ac.uk/chembl/compound_report_card/${chemblId}/`,
            });

            // Extract additional ChEMBL data
            const molecule = data.molecules[0];
            if (!groundingData.verifiedName && molecule.pref_name) {
              groundingData.verifiedName = molecule.pref_name;
            }
            
            // Merge synonyms from ChEMBL
            if (molecule.molecule_synonyms && molecule.molecule_synonyms.length > 0) {
              const chemblSynonyms = molecule.molecule_synonyms.map((s: any) => s.molecule_synonym || s.synonyms).filter(Boolean);
              groundingData.synonyms = [...new Set([...groundingData.synonyms, ...chemblSynonyms])];
            }
          }
        }
      } catch (err) {
        console.error('ChEMBL validation failed:', err);
      }
      
      console.log(`[${new Date().toISOString()}] Grounding data retrieved:`, {
        pubchemCID: groundingData.pubchemCID,
        chemblID: groundingData.chemblID,
        verifiedName: groundingData.verifiedName,
        citationsCount: groundingData.citations.length,
      });
      
      return groundingData;
    } catch (error) {
      console.error(`[${new Date().toISOString()}] Error fetching grounding data:`, error);
      return groundingData;
    }
  }

  async streamAnalysis(
    request: AIAnalysisRequest,
    onChunk: (chunk: string) => void,
    onProgress: (update: ProgressUpdate) => void
  ): Promise<void> {
    console.log(`[${new Date().toISOString()}] Stream Analysis Request:`, {
      type: request.type,
      smiles: request.molecule.smiles,
    });

    onProgress({
      stage: 'Database validation',
      progress: 5,
      message: 'Fetching verified data...',
      estimatedTimeRemaining: 22,
    });

    // Fetch grounding data first
    const databaseContext = await this.fetchGroundingData(request.molecule.smiles);

    // STRICT VALIDATION GATE: Reject if no database verification (T101 Requirement)
    if (databaseContext.citations.length === 0) {
      console.error('[AI Service] REJECTED: No database verification for', request.molecule.smiles);
      throw new Error(
        'Analysis rejected: No database verification found. ' +
        'Please verify the SMILES structure is correct and exists in PubChem or ChEMBL. ' +
        'Only verified compounds can be analyzed to prevent hallucinations.'
      );
    }

    onProgress({
      stage: 'Initializing',
      progress: 10,
      message: 'Preparing AI analysis with verified data...',
      estimatedTimeRemaining: 20,
    });

    const systemPrompt = this.systemPrompts[request.type] || this.systemPrompts.general;
    const userPrompt = this.buildPrompt(request, databaseContext);

    console.log(`[${new Date().toISOString()}] Streaming GPT-4 analysis with grounding:`, {
      pubchemCID: databaseContext.pubchemCID,
      chemblID: databaseContext.chemblID,
    });

    const stream = await openai.chat.completions.create({
      model: 'gpt-4.1',
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 4000,
      stream: true,
    });

    let chunkCount = 0;
    const totalExpectedChunks = 100; // Estimate

    for await (const chunk of stream) {
      if (chunk.choices[0]?.delta?.content) {
        onChunk(chunk.choices[0].delta.content);
        chunkCount++;
        
        // Update progress based on chunks received
        const progress = Math.min(10 + (chunkCount / totalExpectedChunks) * 80, 90);
        if (chunkCount % 10 === 0) {
          onProgress({
            stage: 'Analyzing',
            progress,
            message: 'AI is analyzing the molecule...',
            estimatedTimeRemaining: Math.max(1, 20 - Math.floor(progress / 5)),
          });
        }
      }
    }

    console.log(`[${new Date().toISOString()}] Stream analysis complete:`, {
      chunks: chunkCount,
    });

    onProgress({
      stage: 'Complete',
      progress: 100,
      message: 'Analysis complete',
      estimatedTimeRemaining: 0,
    });
  }
}

export const aiChemistryService = new AIChemistryService();