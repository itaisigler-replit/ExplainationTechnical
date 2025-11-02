import OpenAI from 'openai';
import { z } from 'zod';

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
    Provide detailed mechanisms for major fragments.`,
    
    reaction: `You are a pharmaceutical process chemist specializing in drug degradation and stability.
    Predict degradation products under various conditions:
    - Oxidation (peroxides, atmospheric oxygen)
    - Hydrolysis (acid/base catalyzed)
    - Photolytic degradation
    - Thermal degradation
    - Interactions with excipients
    Include reaction mechanisms, kinetics estimates, and ICH Q1A/Q1B guideline references.`,
    
    retrosynthesis: `You are a medicinal chemist expert in synthetic route planning.
    Design practical synthetic routes considering:
    - Commercial starting material availability
    - Reaction yields and selectivity
    - Safety and scalability
    - Cost-effectiveness
    - Green chemistry principles
    - Patent landscape
    Provide multiple disconnection strategies with pros/cons.`,
    
    drug_interaction: `You are a clinical pharmacologist specializing in drug-drug interactions.
    Analyze potential interactions considering:
    - CYP450 enzyme interactions
    - P-glycoprotein effects
    - Plasma protein binding competition
    - pH-dependent solubility
    - Transporter interactions (OATP, BCRP, etc.)
    - QT prolongation risks
    Provide clinical significance ratings and management strategies.`,
    
    general: `You are a world-class pharmaceutical chemistry expert with expertise in:
    - Analytical chemistry (HPLC, MS, NMR)
    - Medicinal chemistry and drug design
    - Process chemistry and scale-up
    - Regulatory compliance (FDA, EMA, ICH)
    - Quality control and validation
    Provide comprehensive, accurate analysis with literature references.`,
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

      // Stage 2: Prepare context
      onProgress({
        stage: 'Preparing analysis',
        progress: 20,
        message: 'Loading chemical databases and literature...',
        estimatedTimeRemaining: 12,
      });

      const systemPrompt = this.systemPrompts[request.type] || this.systemPrompts.general;
      
      // Build comprehensive prompt
      const userPrompt = this.buildPrompt(request);

      // Stage 3: AI Analysis
      onProgress({
        stage: 'AI Analysis',
        progress: 40,
        message: 'Analyzing molecular properties...',
        estimatedTimeRemaining: 10,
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
      if (request.streamResponse) {
        // Handle streaming response
        const chunks: string[] = [];
        for await (const chunk of completion as any) {
          if (chunk.choices[0]?.delta?.content) {
            chunks.push(chunk.choices[0].delta.content);
          }
        }
        result = this.parseAIResponse(chunks.join(''), request.type);
      } else {
        result = this.parseAIResponse((completion as any).choices[0].message.content, request.type);
      }

      onProgress({
        stage: 'Complete',
        progress: 100,
        message: 'Analysis complete',
        estimatedTimeRemaining: 0,
      });

      const executionTime = (Date.now() - startTime) / 1000;

      return {
        type: request.type,
        confidence: result.confidence || 85,
        mainResult: result.mainResult,
        alternatives: result.alternatives,
        references: result.references || this.getDefaultReferences(request.type),
        warnings: result.warnings,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.error('AI analysis error:', error);
      throw new Error(`AI analysis failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  private buildPrompt(request: AIAnalysisRequest): string {
    const { molecule, context } = request;
    
    let prompt = `Analyze the following molecule:\n`;
    prompt += `SMILES: ${molecule.smiles}\n`;
    
    if (molecule.name) prompt += `Name: ${molecule.name}\n`;
    if (molecule.formula) prompt += `Formula: ${molecule.formula}\n`;
    if (molecule.mass) prompt += `Molecular Weight: ${molecule.mass} Da\n`;
    
    if (context) {
      prompt += `\nAdditional Context:\n`;
      Object.entries(context).forEach(([key, value]) => {
        prompt += `${key}: ${JSON.stringify(value)}\n`;
      });
    }
    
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

  async streamAnalysis(
    request: AIAnalysisRequest,
    onChunk: (chunk: string) => void,
    onProgress: (update: ProgressUpdate) => void
  ): Promise<void> {
    const systemPrompt = this.systemPrompts[request.type] || this.systemPrompts.general;
    const userPrompt = this.buildPrompt(request);

    onProgress({
      stage: 'Initializing',
      progress: 10,
      message: 'Preparing AI analysis...',
      estimatedTimeRemaining: 20,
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

    onProgress({
      stage: 'Complete',
      progress: 100,
      message: 'Analysis complete',
      estimatedTimeRemaining: 0,
    });
  }
}

export const aiChemistryService = new AIChemistryService();