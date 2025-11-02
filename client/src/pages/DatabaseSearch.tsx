import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Search, Database, Download, Play } from "lucide-react";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export default function DatabaseSearch() {
  const [searchMode, setSearchMode] = useState<'name' | 'cas' | 'smiles' | 'formula' | 'fuzzy'>('name');
  const [query, setQuery] = useState('');
  const { toast } = useToast();

  // Database statistics query
  const statsQuery = useQuery({
    queryKey: ['/api/database/stats'],
  });

  // Search query
  const searchQuery = useQuery({
    queryKey: ['/api/database/search', searchMode, query],
    enabled: query.length > 0,
  });

  // Download job mutation
  const downloadMutation = useMutation({
    mutationFn: async (databaseName: string) => {
      return apiRequest('/api/download/start', {
        method: 'POST',
        body: JSON.stringify({ databaseName }),
      });
    },
    onSuccess: (data: any) => {
      toast({
        title: "Download Started",
        description: `Job ID: ${data.jobId}. The download is running in the background.`,
      });
      queryClient.invalidateQueries({ queryKey: ['/api/database/stats'] });
    },
    onError: (error: Error) => {
      toast({
        title: "Download Failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleSearch = () => {
    if (query.trim()) {
      searchQuery.refetch();
    }
  };

  const stats = statsQuery.data as any;
  const results = searchQuery.data as any;

  return (
    <div className="container mx-auto p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Database className="h-8 w-8" />
            Molecule Database Search
          </h1>
          <p className="text-muted-foreground mt-1">
            Search across {stats?.stats?.totalCompounds.toLocaleString() || '0'} compounds from multiple databases
          </p>
        </div>
      </div>

      {/* Database Statistics */}
      <Card data-testid="card-database-stats">
        <CardHeader>
          <CardTitle>Database Statistics</CardTitle>
          <CardDescription>Overview of available molecular data</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <div className="text-2xl font-bold" data-testid="text-total-compounds">
                {stats?.stats?.totalCompounds.toLocaleString() || '0'}
              </div>
              <div className="text-sm text-muted-foreground">Total Compounds</div>
            </div>
            {stats?.stats?.bySource?.map((source: any, idx: number) => (
              <div key={idx}>
                <div className="text-2xl font-bold">{source.count.toLocaleString()}</div>
                <div className="text-sm text-muted-foreground">{source.source || 'Unknown'}</div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Download Manager */}
      <Card data-testid="card-download-manager">
        <CardHeader>
          <CardTitle>Download Molecular Databases</CardTitle>
          <CardDescription>Start downloading compounds from external databases</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            {['pubchem', 'chembl', 'hmdb', 'chebi', 'coconut'].map((db) => (
              <Button
                key={db}
                onClick={() => downloadMutation.mutate(db)}
                disabled={downloadMutation.isPending}
                variant="outline"
                data-testid={`button-download-${db}`}
              >
                <Download className="h-4 w-4 mr-2" />
                Download {db.toUpperCase()}
              </Button>
            ))}
          </div>
          {downloadMutation.isPending && (
            <div className="mt-4 p-4 bg-muted rounded-md">
              <div className="flex items-center gap-2">
                <Play className="h-4 w-4 animate-pulse" />
                <span>Starting download...</span>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Search Interface */}
      <Card data-testid="card-search">
        <CardHeader>
          <CardTitle>Search Compounds</CardTitle>
          <CardDescription>Find molecules using various search modes</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={searchMode} onValueChange={(v) => setSearchMode(v as any)}>
            <TabsList className="grid grid-cols-5">
              <TabsTrigger value="name" data-testid="tab-search-name">Name</TabsTrigger>
              <TabsTrigger value="cas" data-testid="tab-search-cas">CAS</TabsTrigger>
              <TabsTrigger value="smiles" data-testid="tab-search-smiles">SMILES</TabsTrigger>
              <TabsTrigger value="formula" data-testid="tab-search-formula">Formula</TabsTrigger>
              <TabsTrigger value="fuzzy" data-testid="tab-search-fuzzy">Fuzzy</TabsTrigger>
            </TabsList>
          </Tabs>

          <div className="flex gap-2">
            <div className="flex-1">
              <Input
                placeholder={`Search by ${searchMode}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && handleSearch()}
                data-testid="input-search-query"
              />
            </div>
            <Button onClick={handleSearch} data-testid="button-search">
              <Search className="h-4 w-4 mr-2" />
              Search
            </Button>
          </div>

          {/* Search Results */}
          {searchQuery.isLoading && (
            <div className="p-8 text-center text-muted-foreground">
              Searching...
            </div>
          )}

          {results?.success && results?.results?.length === 0 && (
            <div className="p-8 text-center text-muted-foreground">
              No results found
            </div>
          )}

          {results?.results && results.results.length > 0 && (
            <div>
              <div className="mb-4">
                <Badge data-testid="badge-result-count">{results.count} results</Badge>
              </div>
              <div className="border rounded-md">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>IUPAC Name</TableHead>
                      <TableHead>CAS</TableHead>
                      <TableHead>Formula</TableHead>
                      <TableHead>SMILES</TableHead>
                      <TableHead>Mass (Da)</TableHead>
                      <TableHead>Source</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {results.results.slice(0, 100).map((compound: any, idx: number) => (
                      <TableRow key={idx} data-testid={`row-compound-${idx}`}>
                        <TableCell className="font-medium">{compound.iupacName || 'N/A'}</TableCell>
                        <TableCell className="font-mono text-sm">{compound.casNumber || 'N/A'}</TableCell>
                        <TableCell className="font-mono text-sm">{compound.molecularFormula || 'N/A'}</TableCell>
                        <TableCell className="font-mono text-xs truncate max-w-xs">
                          {compound.smiles}
                        </TableCell>
                        <TableCell>
                          {compound.monoisotopicMass ? parseFloat(compound.monoisotopicMass).toFixed(4) : 'N/A'}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">{compound.sourceName || 'Unknown'}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
