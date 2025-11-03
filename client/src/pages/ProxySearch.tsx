import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Search,
  Database,
  AlertCircle,
  CheckCircle,
  Clock,
  Loader2,
  Download,
  Beaker,
  Brain,
  FlaskConical,
  Activity,
  X,
  Info,
  AlertTriangle,
  TrendingUp,
} from 'lucide-react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { AutocompleteSearch } from '@/components/AutocompleteSearch';
import { useToast } from '@/hooks/use-toast';

interface ProxyProvider {
  name: string;
  healthy: boolean;
  compoundCount: number;
  responseTime: number;
  description: string;
  status: 'connected' | 'disconnected' | 'timeout';
}

interface ProxySearchResult {
  id: string;
  name?: string;
  cas?: string;
  smiles?: string;
  inchi?: string;
  inchiKey?: string;
  formula?: string;
  mass?: number;
  sourceDatabase: string;
}

interface AIProgressUpdate {
  stage: string;
  progress: number;
  message: string;
  estimatedTimeRemaining?: number;
}

interface Fragment {
  mz: number;
  formula: string;
  mechanism: string;
  intensity: string;
}

interface Product {
  smiles?: string;
  name: string;
  mechanism: string;
  rate?: string;
  yield?: string;
}

interface Route {
  steps: any[];
  startingMaterials: string[];
  yields?: string;
  difficulty?: string;
}

interface Interaction {
  pathway: string;
  severity: 'high' | 'moderate' | 'low';
  management: string;
  description?: string;
}

interface CacheStats {
  entries: number;
  hitRate: number;
  memoryUsage: string;
}

interface DiagnosticIon {
  mz: number;
  description?: string;
}

interface FragmentationResult {
  fragments: Array<{
    mz: number;
    formula: string;
    mechanism: string;
    intensity: string;
  }>;
  diagnosticIons?: DiagnosticIon[];
}

interface ReactionResult {
  products: Array<{
    smiles?: string;
    name: string;
    mechanism: string;
    rate?: string;
    yield?: string;
  }>;
  recommendations?: string[];
}

interface RetrosynthesisResult {
  routes: Array<{
    steps: any[];
    startingMaterials: string[];
    yields?: string;
    difficulty?: string;
  }>;
}

interface DrugInteractionResult {
  interactions: Interaction[];
  monitoring?: string;
}

type AIMainResult = FragmentationResult | ReactionResult | RetrosynthesisResult | DrugInteractionResult | string;

interface AIAnalysisResult {
  mainResult: AIMainResult;
  confidence: number;
  references?: any[];
  warnings?: string[];
}

function AIResultDisplay({ result, type }: { result: AIAnalysisResult; type: string }) {
  if (!result || !result.mainResult) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>
          Unable to parse AI response. Please try again.
        </AlertDescription>
      </Alert>
    );
  }

  const mainResult = result.mainResult;

  const getConfidenceColor = (confidence: number) => {
    if (confidence >= 85) return 'bg-green-500';
    if (confidence >= 70) return 'bg-yellow-500';
    return 'bg-orange-500';
  };

  const getSeverityVariant = (severity: string): 'default' | 'destructive' | 'secondary' => {
    switch (severity) {
      case 'high': return 'destructive';
      case 'moderate': return 'secondary';
      case 'low': return 'default';
      default: return 'default';
    }
  };

  if (type === 'fragmentation') {
    if (typeof mainResult === 'string') {
      return (
        <div className="space-y-4">
          <div className="flex items-center gap-3 mb-4">
            <Badge className={getConfidenceColor(result.confidence)}>
              {result.confidence}% Confidence
            </Badge>
            <span className="text-sm text-muted-foreground">Fragmentation Analysis</span>
          </div>
          <div className="prose prose-sm max-w-none dark:prose-invert">
            {mainResult.split('\n\n').map((paragraph: string, idx: number) => (
              <p key={idx} className="text-sm leading-relaxed mb-3">
                {paragraph}
              </p>
            ))}
          </div>
          {result.references && result.references.length > 0 && (
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-1">
                  <div className="font-semibold text-sm">References:</div>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    {result.references.map((ref: any, idx: number) => (
                      <li key={idx}>{typeof ref === 'string' ? ref : ref.title || ref.name}</li>
                    ))}
                  </ul>
                </div>
              </AlertDescription>
            </Alert>
          )}
          {result.warnings && result.warnings.length > 0 && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-1">
                  <div className="font-semibold text-sm">Warnings:</div>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    {result.warnings.map((warning: string, idx: number) => (
                      <li key={idx}>{warning}</li>
                    ))}
                  </ul>
                </div>
              </AlertDescription>
            </Alert>
          )}
        </div>
      );
    }

    try {
      const fragmentationData = mainResult as FragmentationResult;
      
      if (!fragmentationData.fragments || !Array.isArray(fragmentationData.fragments)) {
        return (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Unable to parse fragmentation data. Please try again.
            </AlertDescription>
          </Alert>
        );
      }

      return (
        <div className="space-y-4">
          <div className="flex items-center gap-3 mb-4">
            <Badge className={getConfidenceColor(result.confidence)}>
              {result.confidence}% Confidence
            </Badge>
            <span className="text-sm text-muted-foreground">MS Fragmentation Pattern</span>
          </div>

          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>m/z</TableHead>
                  <TableHead>Formula</TableHead>
                  <TableHead>Mechanism</TableHead>
                  <TableHead>Intensity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {fragmentationData.fragments.map((frag: Fragment, idx: number) => (
                  <TableRow key={idx}>
                    <TableCell className="font-mono font-semibold">
                      {frag.mz}
                    </TableCell>
                    <TableCell className="font-mono text-sm">
                      {frag.formula}
                    </TableCell>
                    <TableCell className="text-sm max-w-md">
                      {frag.mechanism}
                    </TableCell>
                    <TableCell>
                      <Badge variant={
                        frag.intensity === 'high' ? 'default' : 
                        frag.intensity === 'medium' ? 'secondary' : 
                        'outline'
                      }>
                        {frag.intensity}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {fragmentationData.diagnosticIons && Array.isArray(fragmentationData.diagnosticIons) && fragmentationData.diagnosticIons.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-sm flex items-center gap-2">
                  <FlaskConical className="h-4 w-4" />
                  Diagnostic Ions
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {fragmentationData.diagnosticIons.map((ion: DiagnosticIon, idx: number) => (
                    <div key={idx} className="flex items-center gap-2 text-sm">
                      <Badge variant="outline" className="font-mono">
                        m/z {ion.mz}
                      </Badge>
                      {ion.description && (
                        <span className="text-muted-foreground">{ion.description}</span>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      );
    } catch (error) {
      console.error('Error rendering fragmentation results:', error);
      return (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Unable to parse fragmentation data. Please try again.
          </AlertDescription>
        </Alert>
      );
    }
  }

  if (type === 'reaction') {
    if (typeof mainResult === 'string') {
      return (
        <div className="space-y-4">
          <div className="flex items-center gap-3 mb-4">
            <Badge className={getConfidenceColor(result.confidence)}>
              {result.confidence}% Confidence
            </Badge>
            <span className="text-sm text-muted-foreground">Reaction Analysis</span>
          </div>
          <div className="prose prose-sm max-w-none dark:prose-invert">
            {mainResult.split('\n\n').map((paragraph: string, idx: number) => (
              <p key={idx} className="text-sm leading-relaxed mb-3">
                {paragraph}
              </p>
            ))}
          </div>
          {result.references && result.references.length > 0 && (
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-1">
                  <div className="font-semibold text-sm">References:</div>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    {result.references.map((ref: any, idx: number) => (
                      <li key={idx}>{typeof ref === 'string' ? ref : ref.title || ref.name}</li>
                    ))}
                  </ul>
                </div>
              </AlertDescription>
            </Alert>
          )}
          {result.warnings && result.warnings.length > 0 && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-1">
                  <div className="font-semibold text-sm">Warnings:</div>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    {result.warnings.map((warning: string, idx: number) => (
                      <li key={idx}>{warning}</li>
                    ))}
                  </ul>
                </div>
              </AlertDescription>
            </Alert>
          )}
        </div>
      );
    }

    try {
      const reactionData = mainResult as ReactionResult;
      
      if (!reactionData.products || !Array.isArray(reactionData.products)) {
        return (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Unable to parse reaction data. Please try again.
            </AlertDescription>
          </Alert>
        );
      }

      return (
        <div className="space-y-4">
          <div className="flex items-center gap-3 mb-4">
            <Badge className={getConfidenceColor(result.confidence)}>
              {result.confidence}% Confidence
            </Badge>
            <span className="text-sm text-muted-foreground">Degradation Products</span>
          </div>

          <div className="grid gap-4">
            {reactionData.products.map((product: Product, idx: number) => (
              <Card key={idx}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">{product.name}</CardTitle>
                    {product.rate && (
                      <Badge variant="outline">
                        <TrendingUp className="mr-1 h-3 w-3" />
                        {product.rate}
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {product.smiles && (
                    <div>
                      <span className="text-xs font-medium text-muted-foreground">SMILES:</span>
                      <div className="font-mono text-sm bg-muted p-2 rounded mt-1">
                        {product.smiles}
                      </div>
                    </div>
                  )}
                  <div>
                    <span className="text-xs font-medium text-muted-foreground">Mechanism:</span>
                    <p className="text-sm mt-1 leading-relaxed">{product.mechanism}</p>
                  </div>
                  {product.yield && (
                    <div className="flex items-center gap-2 text-sm">
                      <span className="text-muted-foreground">Expected Yield:</span>
                      <Badge variant="secondary">{product.yield}</Badge>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>

          {reactionData.recommendations && Array.isArray(reactionData.recommendations) && reactionData.recommendations.length > 0 && (
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-1">
                  <div className="font-semibold text-sm">Recommendations:</div>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    {reactionData.recommendations.map((rec: string, idx: number) => (
                      <li key={idx}>{rec}</li>
                    ))}
                  </ul>
                </div>
              </AlertDescription>
            </Alert>
          )}
        </div>
      );
    } catch (error) {
      console.error('Error rendering reaction results:', error);
      return (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Unable to parse reaction data. Please try again.
          </AlertDescription>
        </Alert>
      );
    }
  }

  if (type === 'retrosynthesis') {
    if (typeof mainResult === 'string') {
      return (
        <div className="space-y-4">
          <div className="flex items-center gap-3 mb-4">
            <Badge className={getConfidenceColor(result.confidence)}>
              {result.confidence}% Confidence
            </Badge>
            <span className="text-sm text-muted-foreground">Retrosynthesis Analysis</span>
          </div>
          <div className="prose prose-sm max-w-none dark:prose-invert">
            {mainResult.split('\n\n').map((paragraph: string, idx: number) => (
              <p key={idx} className="text-sm leading-relaxed mb-3">
                {paragraph}
              </p>
            ))}
          </div>
          {result.references && result.references.length > 0 && (
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-1">
                  <div className="font-semibold text-sm">References:</div>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    {result.references.map((ref: any, idx: number) => (
                      <li key={idx}>{typeof ref === 'string' ? ref : ref.title || ref.name}</li>
                    ))}
                  </ul>
                </div>
              </AlertDescription>
            </Alert>
          )}
          {result.warnings && result.warnings.length > 0 && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-1">
                  <div className="font-semibold text-sm">Warnings:</div>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    {result.warnings.map((warning: string, idx: number) => (
                      <li key={idx}>{warning}</li>
                    ))}
                  </ul>
                </div>
              </AlertDescription>
            </Alert>
          )}
        </div>
      );
    }

    try {
      const retrosynthesisData = mainResult as RetrosynthesisResult;
      
      if (!retrosynthesisData.routes || !Array.isArray(retrosynthesisData.routes)) {
        return (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Unable to parse retrosynthesis data. Please try again.
            </AlertDescription>
          </Alert>
        );
      }

      return (
        <div className="space-y-4">
          <div className="flex items-center gap-3 mb-4">
            <Badge className={getConfidenceColor(result.confidence)}>
              {result.confidence}% Confidence
            </Badge>
            <span className="text-sm text-muted-foreground">Synthetic Routes</span>
          </div>

          <div className="space-y-4">
            {retrosynthesisData.routes.map((route: Route, idx: number) => (
              <Card key={idx}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base">Route {idx + 1}</CardTitle>
                    <div className="flex gap-2">
                      {route.difficulty && (
                        <Badge variant={
                          route.difficulty === 'easy' ? 'default' :
                          route.difficulty === 'moderate' ? 'secondary' :
                          'outline'
                        }>
                          {route.difficulty}
                        </Badge>
                      )}
                      {route.yields && (
                        <Badge variant="outline">{route.yields} overall yield</Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {route.startingMaterials && Array.isArray(route.startingMaterials) && (
                    <div>
                      <div className="text-xs font-medium text-muted-foreground mb-2">
                        Starting Materials:
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {route.startingMaterials.map((material: string, i: number) => (
                          <Badge key={i} variant="secondary" className="font-mono text-xs">
                            {material}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  
                  {route.steps && Array.isArray(route.steps) && route.steps.length > 0 && (
                    <div>
                      <div className="text-xs font-medium text-muted-foreground mb-2">
                        Steps:
                      </div>
                      <div className="space-y-2">
                        {route.steps.map((step: any, stepIdx: number) => (
                          <div key={stepIdx} className="pl-4 border-l-2 border-primary/30">
                            <div className="flex items-start gap-2">
                              <Badge variant="outline" className="mt-0.5">{stepIdx + 1}</Badge>
                              <div className="text-sm flex-1">
                                {typeof step === 'string' ? step : step.description || step.reaction || 'Unknown step'}
                                {typeof step === 'object' && step.conditions && (
                                  <div className="text-xs text-muted-foreground mt-1">
                                    Conditions: {step.conditions}
                                  </div>
                                )}
                                {typeof step === 'object' && step.yield && (
                                  <Badge variant="outline" className="mt-1 text-xs">
                                    {step.yield} yield
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      );
    } catch (error) {
      console.error('Error rendering retrosynthesis results:', error);
      return (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Unable to parse retrosynthesis data. Please try again.
          </AlertDescription>
        </Alert>
      );
    }
  }

  if (type === 'drug_interaction') {
    if (typeof mainResult === 'string') {
      return (
        <div className="space-y-4">
          <div className="flex items-center gap-3 mb-4">
            <Badge className={getConfidenceColor(result.confidence)}>
              {result.confidence}% Confidence
            </Badge>
            <span className="text-sm text-muted-foreground">Drug Interaction Analysis</span>
          </div>
          <div className="prose prose-sm max-w-none dark:prose-invert">
            {mainResult.split('\n\n').map((paragraph: string, idx: number) => (
              <p key={idx} className="text-sm leading-relaxed mb-3">
                {paragraph}
              </p>
            ))}
          </div>
          {result.references && result.references.length > 0 && (
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-1">
                  <div className="font-semibold text-sm">References:</div>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    {result.references.map((ref: any, idx: number) => (
                      <li key={idx}>{typeof ref === 'string' ? ref : ref.title || ref.name}</li>
                    ))}
                  </ul>
                </div>
              </AlertDescription>
            </Alert>
          )}
          {result.warnings && result.warnings.length > 0 && (
            <Alert variant="destructive">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-1">
                  <div className="font-semibold text-sm">Warnings:</div>
                  <ul className="list-disc list-inside text-sm space-y-1">
                    {result.warnings.map((warning: string, idx: number) => (
                      <li key={idx}>{warning}</li>
                    ))}
                  </ul>
                </div>
              </AlertDescription>
            </Alert>
          )}
        </div>
      );
    }

    try {
      const drugInteractionData = mainResult as DrugInteractionResult;
      
      if (!drugInteractionData.interactions || !Array.isArray(drugInteractionData.interactions)) {
        return (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              Unable to parse drug interaction data. Please try again.
            </AlertDescription>
          </Alert>
        );
      }

      return (
        <div className="space-y-4">
          <div className="flex items-center gap-3 mb-4">
            <Badge className={getConfidenceColor(result.confidence)}>
              {result.confidence}% Confidence
            </Badge>
            <span className="text-sm text-muted-foreground">Drug Interactions</span>
          </div>

          <div className="space-y-3">
            {drugInteractionData.interactions.map((interaction: Interaction, idx: number) => (
              <Card key={idx} className={
                interaction.severity === 'high' ? 'border-red-500 dark:border-red-400' :
                interaction.severity === 'moderate' ? 'border-yellow-500 dark:border-yellow-400' :
                'border-green-500 dark:border-green-400'
              }>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle className="text-base flex items-center gap-2">
                      {interaction.severity === 'high' && <AlertTriangle className="h-4 w-4 text-red-500" />}
                      {interaction.pathway}
                    </CardTitle>
                    <Badge variant={getSeverityVariant(interaction.severity)}>
                      {interaction.severity.toUpperCase()}
                    </Badge>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {interaction.description && (
                    <p className="text-sm leading-relaxed">{interaction.description}</p>
                  )}
                  <div>
                    <div className="text-xs font-medium text-muted-foreground mb-1">
                      Management:
                    </div>
                    <p className="text-sm">{interaction.management}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          {drugInteractionData.monitoring && (
            <Alert>
              <Activity className="h-4 w-4" />
              <AlertDescription>
                <div className="space-y-1">
                  <div className="font-semibold text-sm">Monitoring Recommendations:</div>
                  <p className="text-sm">{drugInteractionData.monitoring}</p>
                </div>
              </AlertDescription>
            </Alert>
          )}
        </div>
      );
    } catch (error) {
      console.error('Error rendering drug interaction results:', error);
      return (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Unable to parse drug interaction data. Please try again.
          </AlertDescription>
        </Alert>
      );
    }
  }

  if (typeof mainResult === 'string') {
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3 mb-4">
          <Badge className={getConfidenceColor(result.confidence)}>
            {result.confidence}% Confidence
          </Badge>
          <span className="text-sm text-muted-foreground">Analysis Results</span>
        </div>
        <div className="prose prose-sm max-w-none dark:prose-invert">
          {mainResult.split('\n\n').map((paragraph: string, idx: number) => (
            <p key={idx} className="text-sm leading-relaxed mb-3">
              {paragraph}
            </p>
          ))}
        </div>
        {result.references && result.references.length > 0 && (
          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription>
              <div className="space-y-1">
                <div className="font-semibold text-sm">References:</div>
                <ul className="list-disc list-inside text-sm space-y-1">
                  {result.references.map((ref: any, idx: number) => (
                    <li key={idx}>{typeof ref === 'string' ? ref : ref.title || ref.name}</li>
                  ))}
                </ul>
              </div>
            </AlertDescription>
          </Alert>
        )}
        {result.warnings && result.warnings.length > 0 && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              <div className="space-y-1">
                <div className="font-semibold text-sm">Warnings:</div>
                <ul className="list-disc list-inside text-sm space-y-1">
                  {result.warnings.map((warning: string, idx: number) => (
                    <li key={idx}>{warning}</li>
                  ))}
                </ul>
              </div>
            </AlertDescription>
          </Alert>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 mb-4">
        <Badge className={getConfidenceColor(result.confidence)}>
          {result.confidence}% Confidence
        </Badge>
      </div>
      <div className="prose prose-sm max-w-none dark:prose-invert">
        <pre className="whitespace-pre-wrap text-sm bg-muted p-4 rounded-lg overflow-x-auto">
          {JSON.stringify(mainResult, null, 2)}
        </pre>
      </div>
    </div>
  );
}

export default function ProxySearch() {
  const [searchMode, setSearchMode] = useState('name');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ProxySearchResult[]>([]);
  const [providerMetrics, setProviderMetrics] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedMolecule, setSelectedMolecule] = useState<ProxySearchResult | null>(null);
  const [aiAnalysisType, setAiAnalysisType] = useState<string>('general');
  const [aiProgress, setAiProgress] = useState<AIProgressUpdate | null>(null);
  const [aiResult, setAiResult] = useState<any>(null);
  const { toast } = useToast();

  const { data: providers, isLoading: providersLoading } = useQuery({
    queryKey: ['/api/proxy/providers'],
    refetchInterval: 60000,
  });

  const { data: cacheStats } = useQuery<CacheStats>({
    queryKey: ['/api/proxy/cache/stats'],
    refetchInterval: 30000,
  });

  const searchMutation = useMutation({
    mutationFn: async ({ query, mode }: { query: string; mode: string }) => {
      setIsSearching(true);
      const response = await apiRequest('POST', '/api/proxy/search', {
        query,
        mode,
        limit: 50,
        timeout: 10000,
      });
      return response;
    },
    onSuccess: (data) => {
      setSearchResults(data.molecules || []);
      setProviderMetrics(data.metadata?.providers || []);
      setIsSearching(false);
      
      toast({
        title: 'Search Complete',
        description: `Found ${data.molecules?.length || 0} molecules from ${data.metadata?.providers?.length || 0} databases`,
      });
    },
    onError: (error) => {
      setIsSearching(false);
      toast({
        title: 'Search Failed',
        description: 'Unable to search external databases. Please try again.',
        variant: 'destructive',
      });
      console.error('Search error:', error);
    },
  });

  const aiAnalysisMutation = useMutation({
    mutationFn: async (molecule: ProxySearchResult) => {
      setAiProgress({ stage: 'Starting', progress: 0, message: 'Initializing AI analysis...' });
      setAiResult(null);
      
      const response = await apiRequest('POST', '/api/ai/analyze', {
        type: aiAnalysisType,
        molecule: {
          smiles: molecule.smiles,
          name: molecule.name,
          formula: molecule.formula,
          mass: molecule.mass ? Number(molecule.mass) : undefined,
        },
        streamResponse: false,
      });
      
      return response;
    },
    onSuccess: (data) => {
      
      // Extract only the AI result fields, removing success wrapper and progressHistory
      const aiResultData = {
        mainResult: data.mainResult,
        confidence: data.confidence,
        references: data.references,
        warnings: data.warnings,
      };
      
      setAiResult(aiResultData);
      setAiProgress({ stage: 'Complete', progress: 100, message: 'Analysis complete!' });
      
      toast({
        title: 'AI Analysis Complete',
        description: `${aiAnalysisType} analysis completed with ${data.confidence}% confidence`,
      });
    },
    onError: (error) => {
      setAiProgress(null);
      toast({
        title: 'AI Analysis Failed',
        description: 'Unable to complete AI analysis. Please try again.',
        variant: 'destructive',
      });
      console.error('AI analysis error:', error);
    },
  });

  const handleSearch = (query: string, mode: string) => {
    setSearchQuery(query);
    setSearchMode(mode);
    searchMutation.mutate({ query, mode });
  };

  const handleAIAnalysis = (molecule: ProxySearchResult) => {
    setSelectedMolecule(molecule);
    aiAnalysisMutation.mutate(molecule);
  };

  const clearAll = () => {
    setSearchQuery('');
    setSearchResults([]);
    setProviderMetrics([]);
    setSelectedMolecule(null);
    setAiResult(null);
    setAiProgress(null);
    queryClient.invalidateQueries({ queryKey: ['/api/proxy/cache/stats'] });
  };

  const exportResults = () => {
    if (searchResults.length === 0) return;
    
    const csv = [
      ['Name', 'CAS', 'SMILES', 'Formula', 'Mass', 'Source'],
      ...searchResults.map(r => [
        r.name || '',
        r.cas || '',
        r.smiles || '',
        r.formula || '',
        r.mass?.toString() || '',
        r.sourceDatabase,
      ])
    ].map(row => row.join(',')).join('\n');
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `molecular_search_${Date.now()}.csv`;
    a.click();
  };

  return (
    <div className="container mx-auto space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Molecular Search Engine</h1>
          <p className="mt-2 text-muted-foreground">
            Search across 200+ million molecules from global chemical databases
          </p>
        </div>
        <Button 
          onClick={clearAll} 
          variant="outline"
          data-testid="button-clear-all"
        >
          <X className="mr-2 h-4 w-4" />
          Clear All
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Search Molecules</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <AutocompleteSearch
            onSearch={handleSearch}
            placeholder="Enter molecule name, CAS, SMILES, formula..."
          />
          
          {isSearching && (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <span className="ml-3">Searching external databases...</span>
            </div>
          )}

          {providerMetrics.length > 0 && !isSearching && (
            <Alert>
              <Activity className="h-4 w-4" />
              <AlertDescription>
                Query completed in {providerMetrics[0]?.queryTime || 0}ms. 
                {providerMetrics.map(p => 
                  ` ${p.name}: ${p.count} results (${p.responseTime}ms)`
                ).join(',')}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {searchResults.length > 0 && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Search Results ({searchResults.length})</CardTitle>
              <div className="flex gap-2">
                <Button 
                  onClick={exportResults} 
                  variant="outline" 
                  size="sm"
                  data-testid="button-export"
                >
                  <Download className="mr-2 h-4 w-4" />
                  Export CSV
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="table" className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="table">Table View</TabsTrigger>
                <TabsTrigger value="ai">AI Analysis</TabsTrigger>
              </TabsList>
              
              <TabsContent value="table">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>CAS</TableHead>
                        <TableHead>Formula</TableHead>
                        <TableHead>Mass</TableHead>
                        <TableHead>Source</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {searchResults.map((result) => (
                        <TableRow key={result.id} data-testid={`result-${result.id}`}>
                          <TableCell className="font-medium">
                            {result.name || '-'}
                          </TableCell>
                          <TableCell>{result.cas || '-'}</TableCell>
                          <TableCell className="font-mono text-sm">
                            {result.formula || '-'}
                          </TableCell>
                          <TableCell>
                            {result.mass && typeof result.mass === 'number' ? `${result.mass.toFixed(2)} Da` : '-'}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">
                              {result.sourceDatabase}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setSelectedMolecule(result)}
                              data-testid={`button-analyze-${result.id}`}
                            >
                              <Brain className="mr-2 h-4 w-4" />
                              AI Analyze
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>
              
              <TabsContent value="ai" className="space-y-4">
                {selectedMolecule ? (
                  <>
                    <div className="rounded-lg border p-4">
                      <h3 className="mb-2 font-semibold">Selected Molecule</h3>
                      <div className="grid gap-2 text-sm">
                        <div>Name: {selectedMolecule.name || 'Unknown'}</div>
                        <div className="font-mono">Formula: {selectedMolecule.formula || 'Unknown'}</div>
                        <div className="font-mono">SMILES: {selectedMolecule.smiles || 'Unknown'}</div>
                      </div>
                    </div>
                    
                    <div className="space-y-2">
                      <label className="text-sm font-medium">Analysis Type</label>
                      <div className="grid grid-cols-2 gap-2 lg:grid-cols-3">
                        <Button
                          variant={aiAnalysisType === 'fragmentation' ? 'default' : 'outline'}
                          onClick={() => setAiAnalysisType('fragmentation')}
                          size="sm"
                          data-testid="button-analysis-fragmentation"
                        >
                          <FlaskConical className="mr-2 h-4 w-4" />
                          MS Fragmentation
                        </Button>
                        <Button
                          variant={aiAnalysisType === 'reaction' ? 'default' : 'outline'}
                          onClick={() => setAiAnalysisType('reaction')}
                          size="sm"
                          data-testid="button-analysis-reaction"
                        >
                          <Beaker className="mr-2 h-4 w-4" />
                          Degradation
                        </Button>
                        <Button
                          variant={aiAnalysisType === 'retrosynthesis' ? 'default' : 'outline'}
                          onClick={() => setAiAnalysisType('retrosynthesis')}
                          size="sm"
                          data-testid="button-analysis-retrosynthesis"
                        >
                          Retrosynthesis
                        </Button>
                        <Button
                          variant={aiAnalysisType === 'drug_interaction' ? 'default' : 'outline'}
                          onClick={() => setAiAnalysisType('drug_interaction')}
                          size="sm"
                          data-testid="button-analysis-drug-interaction"
                        >
                          Drug Interactions
                        </Button>
                        <Button
                          variant={aiAnalysisType === 'general' ? 'default' : 'outline'}
                          onClick={() => setAiAnalysisType('general')}
                          size="sm"
                          data-testid="button-analysis-general"
                        >
                          <Brain className="mr-2 h-4 w-4" />
                          General Analysis
                        </Button>
                      </div>
                    </div>
                    
                    <Button
                      onClick={() => handleAIAnalysis(selectedMolecule)}
                      disabled={aiAnalysisMutation.isPending}
                      className="w-full"
                      data-testid="button-start-ai-analysis"
                    >
                      {aiAnalysisMutation.isPending ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Analyzing...
                        </>
                      ) : (
                        <>
                          <Brain className="mr-2 h-4 w-4" />
                          Start AI Analysis
                        </>
                      )}
                    </Button>
                    
                    {aiProgress && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-sm">
                          <span>{aiProgress.message}</span>
                          <span>{aiProgress.progress}%</span>
                        </div>
                        <Progress value={aiProgress.progress} className="h-2" />
                        {aiProgress.estimatedTimeRemaining !== undefined && (
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Clock className="h-3 w-3" />
                            Estimated time: {aiProgress.estimatedTimeRemaining}s
                          </div>
                        )}
                      </div>
                    )}
                    
                    {aiResult && (
                      <Card>
                        <CardHeader>
                          <CardTitle className="text-lg">AI Analysis Result</CardTitle>
                          <CardDescription>
                            {aiAnalysisType.charAt(0).toUpperCase() + aiAnalysisType.slice(1).replace('_', ' ')} Analysis
                          </CardDescription>
                        </CardHeader>
                        <CardContent className="space-y-6">
                          <AIResultDisplay result={aiResult} type={aiAnalysisType} />
                          
                          {aiResult.references && aiResult.references.length > 0 && (
                            <div className="border-t pt-4">
                              <h4 className="mb-3 text-sm font-semibold flex items-center gap-2">
                                <Database className="h-4 w-4" />
                                References
                              </h4>
                              <ul className="space-y-2">
                                {aiResult.references.map((ref: any, idx: number) => (
                                  <li key={idx} className="text-sm pl-4 border-l-2 border-muted">
                                    <div className="font-medium">{ref.title}</div>
                                    <div className="text-xs text-muted-foreground mt-1">
                                      {ref.year && `${ref.year}`}
                                      {ref.doi && ` • DOI: ${ref.doi}`}
                                    </div>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          
                          {aiResult.warnings && aiResult.warnings.length > 0 && (
                            <Alert variant="destructive">
                              <AlertCircle className="h-4 w-4" />
                              <AlertDescription>
                                <div className="font-semibold text-sm mb-1">Warnings:</div>
                                <ul className="list-disc list-inside text-sm space-y-1">
                                  {aiResult.warnings.map((warning: string, idx: number) => (
                                    <li key={idx}>{warning}</li>
                                  ))}
                                </ul>
                              </AlertDescription>
                            </Alert>
                          )}
                        </CardContent>
                      </Card>
                    )}
                  </>
                ) : (
                  <div className="flex flex-col items-center justify-center py-12 text-center">
                    <Brain className="mb-4 h-12 w-12 text-muted-foreground" />
                    <p className="text-muted-foreground">
                      Select a molecule from the search results to begin AI analysis
                    </p>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      )}

      {!isSearching && searchResults.length === 0 && searchQuery && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Search className="mb-4 h-12 w-12 text-muted-foreground" />
            <p className="text-lg font-medium">No results found</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Try adjusting your search terms or using a different search mode
            </p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            Database Providers
          </CardTitle>
          <CardDescription>
            Real-time status of external chemical databases
          </CardDescription>
        </CardHeader>
        <CardContent>
          {providersLoading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {(providers as any)?.providers?.map((provider: ProxyProvider) => (
                <Card key={provider.name} className="p-4" data-testid={`provider-card-${provider.name.toLowerCase()}`}>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {provider.status === 'connected' ? (
                          <CheckCircle className="h-4 w-4 text-green-500" data-testid={`status-icon-${provider.name.toLowerCase()}`} />
                        ) : provider.status === 'timeout' ? (
                          <Clock className="h-4 w-4 text-yellow-500" data-testid={`status-icon-${provider.name.toLowerCase()}`} />
                        ) : (
                          <AlertCircle className="h-4 w-4 text-red-500" data-testid={`status-icon-${provider.name.toLowerCase()}`} />
                        )}
                        <div className="font-semibold text-sm">{provider.name.toUpperCase()}</div>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {provider.responseTime}ms
                      </div>
                    </div>
                    <div className="text-xl font-bold text-primary">
                      {provider.compoundCount >= 1000000 
                        ? `${(provider.compoundCount / 1000000).toFixed(1)}M` 
                        : `${(provider.compoundCount / 1000).toFixed(0)}K`}
                    </div>
                    <div className="text-xs text-muted-foreground leading-tight">
                      {provider.description}
                    </div>
                    <div className="flex items-center gap-1 text-xs">
                      {provider.status === 'connected' && (
                        <span className="text-green-600 dark:text-green-400">● Connected</span>
                      )}
                      {provider.status === 'timeout' && (
                        <span className="text-yellow-600 dark:text-yellow-400">● Slow Response</span>
                      )}
                      {provider.status === 'disconnected' && (
                        <span className="text-red-600 dark:text-red-400">● Disconnected</span>
                      )}
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
          
          {cacheStats && (
            <div className="mt-4 rounded-lg bg-muted p-3">
              <div className="flex items-center justify-between text-sm">
                <span>Cache Performance</span>
                <div className="flex gap-4">
                  <span>Entries: {cacheStats.entries || 0}</span>
                  <span>Hit Rate: {cacheStats.hitRate || 0}%</span>
                  <span>Memory: {cacheStats.memoryUsage || 'N/A'}</span>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
