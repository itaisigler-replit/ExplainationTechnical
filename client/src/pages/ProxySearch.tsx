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

  // Fetch provider status
  const { data: providers, isLoading: providersLoading } = useQuery({
    queryKey: ['/api/proxy/providers'],
    refetchInterval: 60000, // Refresh every minute
  });

  // Fetch cache statistics
  const { data: cacheStats } = useQuery({
    queryKey: ['/api/proxy/cache/stats'],
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Search mutation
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

  // AI analysis mutation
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
          mass: molecule.mass,
        },
        streamResponse: false,
      });
      
      return response;
    },
    onSuccess: (data) => {
      setAiResult(data);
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
      {/* Header */}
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

      {/* Provider Status */}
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
          
          {/* Cache Statistics */}
          {cacheStats && (
            <div className="mt-4 rounded-lg bg-muted p-3">
              <div className="flex items-center justify-between text-sm">
                <span>Cache Performance</span>
                <div className="flex gap-4">
                  <span>Entries: {(cacheStats as any).entries}</span>
                  <span>Hit Rate: {(cacheStats as any).hitRate}%</span>
                  <span>Memory: {(cacheStats as any).memoryUsage}</span>
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Search Interface */}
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

      {/* Results with AI Analysis */}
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
                        <div>Formula: {selectedMolecule.formula || 'Unknown'}</div>
                        <div>SMILES: {selectedMolecule.smiles || 'Unknown'}</div>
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
                          <CardTitle className="flex items-center justify-between">
                            AI Analysis Result
                            <Badge>{aiResult.confidence}% confidence</Badge>
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          <div className="whitespace-pre-wrap rounded-lg bg-muted p-4 text-sm">
                            {typeof aiResult.mainResult === 'string' 
                              ? aiResult.mainResult 
                              : JSON.stringify(aiResult.mainResult, null, 2)}
                          </div>
                          
                          {aiResult.references && aiResult.references.length > 0 && (
                            <div>
                              <h4 className="mb-2 text-sm font-semibold">References</h4>
                              <ul className="space-y-1 text-sm">
                                {aiResult.references.map((ref: any, idx: number) => (
                                  <li key={idx}>
                                    • {ref.title} {ref.year && `(${ref.year})`}
                                    {ref.doi && ` DOI: ${ref.doi}`}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )}
                          
                          {aiResult.warnings && aiResult.warnings.length > 0 && (
                            <Alert>
                              <AlertCircle className="h-4 w-4" />
                              <AlertDescription>
                                {aiResult.warnings.join(', ')}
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

      {/* Empty State */}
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
    </div>
  );
}