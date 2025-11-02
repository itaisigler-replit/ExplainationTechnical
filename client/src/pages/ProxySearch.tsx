import { useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Globe, Search, Loader2, CheckCircle2, XCircle } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function ProxySearch() {
  const [searchMode, setSearchMode] = useState<'name' | 'cas' | 'smiles' | 'formula'>('name');
  const [query, setQuery] = useState('');
  const [lastQuery, setLastQuery] = useState('');
  const { toast } = useToast();

  // Provider status query
  const providerStatus = useQuery({
    queryKey: ['/api/proxy/providers'],
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  // Search mutation
  const searchMutation = useMutation({
    mutationFn: async (searchParams: { mode: string; query: string }) => {
      const response = await fetch('/api/proxy/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...searchParams,
          limit: 20,
        }),
      });
      if (!response.ok) {
        throw new Error(`Search failed: ${response.statusText}`);
      }
      return response.json();
    },
    onError: (error: Error) => {
      toast({
        title: "Search Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSearch = () => {
    if (query.trim()) {
      setLastQuery(query);
      searchMutation.mutate({ mode: searchMode, query });
    }
  };

  const providers = providerStatus.data as any;
  const searchResults = searchMutation.data as any;

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Globe className="h-8 w-8" />
            External Database Search
          </h1>
          <p className="text-muted-foreground mt-1">
            Search 200+ million molecules across PubChem, ChEMBL, HMDB, ChEBI, and COCONUT
          </p>
        </div>
      </div>

      {/* Provider Status */}
      <Card data-testid="card-provider-status">
        <CardHeader>
          <CardTitle>Provider Status</CardTitle>
          <CardDescription>Real-time status of external databases</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-3">
            {providers?.providers?.map((provider: any) => (
              <Badge
                key={provider.name}
                variant={provider.healthy ? "default" : "secondary"}
                className="flex items-center gap-2 px-3 py-1"
                data-testid={`badge-provider-${provider.name}`}
              >
                {provider.healthy ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                {provider.name.toUpperCase()}
                <span className="text-xs opacity-70">({provider.responseTime}ms)</span>
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Search Interface */}
      <Card data-testid="card-search">
        <CardHeader>
          <CardTitle>Search Molecules</CardTitle>
          <CardDescription>Query external databases on-demand without local storage</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={searchMode} onValueChange={(v) => setSearchMode(v as any)}>
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="name" data-testid="tab-name">Name</TabsTrigger>
              <TabsTrigger value="cas" data-testid="tab-cas">CAS Number</TabsTrigger>
              <TabsTrigger value="smiles" data-testid="tab-smiles">SMILES</TabsTrigger>
              <TabsTrigger value="formula" data-testid="tab-formula">Formula</TabsTrigger>
            </TabsList>

            {['name', 'cas', 'smiles', 'formula'].map((mode) => (
              <TabsContent key={mode} value={mode} className="space-y-3">
                <div className="space-y-2">
                  <Label htmlFor={`input-${mode}`}>
                    {mode === 'name' && 'Enter compound name (e.g., aspirin)'}
                    {mode === 'cas' && 'Enter CAS number (e.g., 50-78-2)'}
                    {mode === 'smiles' && 'Enter SMILES string'}
                    {mode === 'formula' && 'Enter molecular formula (e.g., C9H8O4)'}
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id={`input-${mode}`}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder={
                        mode === 'name' ? 'e.g., aspirin, caffeine, paracetamol' :
                        mode === 'cas' ? 'e.g., 50-78-2' :
                        mode === 'smiles' ? 'e.g., CC(=O)OC1=CC=CC=C1C(=O)O' :
                        'e.g., C9H8O4'
                      }
                      onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                      data-testid={`input-search-${mode}`}
                    />
                    <Button
                      onClick={handleSearch}
                      disabled={searchMutation.isPending || !query.trim()}
                      data-testid="button-search"
                    >
                      {searchMutation.isPending ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Searching...
                        </>
                      ) : (
                        <>
                          <Search className="h-4 w-4 mr-2" />
                          Search
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </TabsContent>
            ))}
          </Tabs>
        </CardContent>
      </Card>

      {/* Search Results */}
      {searchResults && (
        <Card data-testid="card-results">
          <CardHeader>
            <CardTitle>Search Results for "{lastQuery}"</CardTitle>
            <CardDescription>
              Found {searchResults.molecules?.length || 0} unique molecules in {searchResults.metadata?.queryTime}ms
            </CardDescription>
          </CardHeader>
          <CardContent>
            {searchResults.molecules && searchResults.molecules.length > 0 ? (
              <div className="space-y-4">
                {/* Provider Statistics */}
                <div className="flex flex-wrap gap-2 p-3 bg-muted rounded-md">
                  <span className="text-sm font-medium">Sources:</span>
                  {searchResults.metadata?.providers?.map((provider: any) => (
                    <Badge key={provider.name} variant="outline" className="text-xs">
                      {provider.name}: {provider.count} results ({provider.responseTime}ms)
                    </Badge>
                  ))}
                </div>

                {/* Results Table */}
                <div className="border rounded-md">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Name</TableHead>
                        <TableHead>Formula</TableHead>
                        <TableHead>SMILES</TableHead>
                        <TableHead>Source</TableHead>
                        <TableHead>Confidence</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {searchResults.molecules.map((mol: any, idx: number) => (
                        <TableRow key={idx} data-testid={`row-molecule-${idx}`}>
                          <TableCell className="font-mono text-sm">
                            {mol.iupacName || mol.commonName || 'N/A'}
                          </TableCell>
                          <TableCell className="font-mono text-sm">
                            {mol.molecularFormula || 'N/A'}
                          </TableCell>
                          <TableCell className="font-mono text-xs max-w-xs truncate" title={mol.smiles}>
                            {mol.smiles}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary">{mol.source}</Badge>
                          </TableCell>
                          <TableCell>
                            <Badge variant={mol.confidence >= 90 ? "default" : "outline"}>
                              {mol.confidence}%
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No molecules found. Try a different search term.
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
