import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Loader2, LineChart, Info, Download } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";

interface IdentifyCompoundResponse {
  success: boolean;
  compound?: {
    id: number;
    iupac_name: string;
    common_names: string[];
    molecular_formula: string;
    smiles: string;
    monoisotopic_mass: number;
  };
  error?: string;
}

interface PredictMsResponse {
  success: boolean;
  analysis_result?: {
    predicted_fragments: Array<{
      name: string;
      mz: number;
      formula: string;
      intensity: string;
    }>;
    predicted_adducts: Array<{
      name: string;
      mz: number;
      formula: string;
    }>;
    isotope_pattern: Array<{
      mz: number;
      abundance: number;
    }>;
  };
  error?: string;
}

const intensityColors: Record<string, string> = {
  high: '#22c55e',
  medium: '#eab308',
  low: '#94a3b8',
};

export default function SpectrumAnalyzer() {
  const [inputType, setInputType] = useState<'name' | 'smiles'>('name');
  const [compoundName, setCompoundName] = useState('');
  const [smiles, setSmiles] = useState('');
  const [analysisType, setAnalysisType] = useState<'esi_positive' | 'esi_negative'>('esi_positive');
  const [compoundId, setCompoundId] = useState<number | null>(null);
  const { toast } = useToast();

  // Identify compound
  const identifyMutation = useMutation({
    mutationFn: async (data: { name?: string; smiles?: string }) => {
      return apiRequest<IdentifyCompoundResponse>("POST", "/api/identify-compound", data);
    },
    onSuccess: (data) => {
      if (data.success && data.compound) {
        setCompoundId(data.compound.id);
        predictMutation.mutate({
          compound_id: data.compound.id,
          analysis_type: analysisType,
        });
      } else {
        toast({
          title: "Compound not found",
          description: data.error || "Could not identify compound",
          variant: "destructive",
        });
      }
    },
  });

  // Predict MS
  const predictMutation = useMutation({
    mutationFn: async (data: { compound_id: number; analysis_type: string }) => {
      return apiRequest<PredictMsResponse>("POST", "/api/predict-ms", data);
    },
    onError: () => {
      toast({
        title: "Prediction failed",
        description: "Could not predict mass spectrum",
        variant: "destructive",
      });
    },
  });

  const handleAnalyze = () => {
    const input = inputType === 'name' ? { name: compoundName } : { smiles };
    identifyMutation.mutate(input);
  };

  const compound = identifyMutation.data?.compound;
  const msData = predictMutation.data?.analysis_result;
  const isLoading = identifyMutation.isPending || predictMutation.isPending;

  // Prepare chart data
  const chartData = msData
    ? [
        ...msData.predicted_adducts.map((adduct) => ({
          name: adduct.name,
          mz: adduct.mz,
          intensity: 100,
          type: 'adduct' as const,
          formula: adduct.formula,
          intensityLabel: undefined as string | undefined,
        })),
        ...msData.predicted_fragments.map((fragment) => ({
          name: fragment.name,
          mz: fragment.mz,
          intensity:
            fragment.intensity === 'high' ? 80 : fragment.intensity === 'medium' ? 50 : 30,
          type: 'fragment' as const,
          formula: fragment.formula,
          intensityLabel: fragment.intensity as string | undefined,
        })),
      ].sort((a, b) => a.mz - b.mz)
    : [];

  const downloadCSV = () => {
    if (!msData || !compound) return;

    const rows = [
      ['m/z', 'Intensity', 'Type', 'Formula', 'Name'],
      ...chartData.map((peak) => [
        peak.mz.toFixed(4),
        peak.intensity,
        peak.type,
        peak.formula,
        peak.name,
      ]),
    ];

    const csv = rows.map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${compound.iupac_name.replace(/[^a-zA-Z0-9]/g, '_')}_${analysisType}_spectrum.csv`;
    a.click();
    window.URL.revokeObjectURL(url);
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
            <LineChart className="w-8 h-8 text-primary" />
            ESI Spectrum Analyzer
          </h1>
          <p className="text-muted-foreground mt-2">
            Predict and visualize ESI mass spectra with detailed peak assignments
          </p>
        </div>

        {/* Input Card */}
        <Card>
          <CardHeader>
            <CardTitle>Compound Input</CardTitle>
            <CardDescription>Enter compound identifier and select ionization mode</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Input Type */}
            <Tabs value={inputType} onValueChange={(v) => setInputType(v as 'name' | 'smiles')}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="name" data-testid="tab-input-name">
                  Compound Name
                </TabsTrigger>
                <TabsTrigger value="smiles" data-testid="tab-input-smiles">
                  SMILES
                </TabsTrigger>
              </TabsList>

              <TabsContent value="name" className="space-y-2 mt-4">
                <Label htmlFor="compound-name">Compound Name</Label>
                <Input
                  id="compound-name"
                  data-testid="input-compound-name"
                  placeholder="e.g., Caffeine, Aspirin, Ibuprofen"
                  value={compoundName}
                  onChange={(e) => setCompoundName(e.target.value)}
                  className="font-mono"
                />
              </TabsContent>

              <TabsContent value="smiles" className="space-y-2 mt-4">
                <Label htmlFor="smiles-input">SMILES Notation</Label>
                <Input
                  id="smiles-input"
                  data-testid="input-smiles"
                  placeholder="e.g., CN1C=NC2=C1C(=O)N(C(=O)N2C)C"
                  value={smiles}
                  onChange={(e) => setSmiles(e.target.value)}
                  className="font-mono"
                />
              </TabsContent>
            </Tabs>

            <Separator />

            {/* Analysis Type */}
            <div className="space-y-2">
              <Label>Ionization Mode</Label>
              <Tabs value={analysisType} onValueChange={(v) => setAnalysisType(v as any)}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="esi_positive" data-testid="tab-esi-positive">
                    ESI+ (Positive)
                  </TabsTrigger>
                  <TabsTrigger value="esi_negative" data-testid="tab-esi-negative">
                    ESI- (Negative)
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <Button
              onClick={handleAnalyze}
              disabled={isLoading || (inputType === 'name' ? !compoundName.trim() : !smiles.trim())}
              className="w-full"
              data-testid="button-analyze-spectrum"
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Analyzing...
                </>
              ) : (
                <>
                  <LineChart className="mr-2 h-4 w-4" />
                  Generate Spectrum
                </>
              )}
            </Button>
          </CardContent>
        </Card>

        {/* Results */}
        {compound && msData && (
          <div className="space-y-6">
            {/* Compound Info */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>{compound.iupac_name}</CardTitle>
                  <Badge variant="outline" data-testid="badge-analysis-type">
                    {analysisType === 'esi_positive' ? 'ESI+' : 'ESI-'}
                  </Badge>
                </div>
                <CardDescription>
                  {compound.common_names.length > 0 && (
                    <span>Also known as: {compound.common_names.join(', ')}</span>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <Label className="text-xs text-muted-foreground">Formula</Label>
                  <p className="font-mono text-foreground" data-testid="text-formula">
                    {compound.molecular_formula}
                  </p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Monoisotopic Mass</Label>
                  <p className="font-mono text-foreground" data-testid="text-mass">
                    {compound.monoisotopic_mass.toFixed(4)} Da
                  </p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">SMILES</Label>
                  <p className="font-mono text-sm text-foreground truncate" data-testid="text-smiles">
                    {compound.smiles}
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Spectrum Chart */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Predicted Spectrum</CardTitle>
                    <CardDescription>ESI mass spectrum with peak assignments</CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={downloadCSV}
                    data-testid="button-download-csv"
                  >
                    <Download className="w-4 h-4 mr-2" />
                    Export CSV
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="mz"
                      label={{ value: 'm/z', position: 'insideBottom', offset: -10 }}
                      stroke="hsl(var(--foreground))"
                      tick={{ fill: 'hsl(var(--foreground))' }}
                    />
                    <YAxis
                      label={{ value: 'Relative Intensity (%)', angle: -90, position: 'insideLeft' }}
                      stroke="hsl(var(--foreground))"
                      tick={{ fill: 'hsl(var(--foreground))' }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: '6px',
                      }}
                      formatter={(value: any, name: string, props: any) => [
                        `${value}%`,
                        props.payload.name,
                      ]}
                      labelFormatter={(label) => `m/z: ${label}`}
                    />
                    <Bar dataKey="intensity" radius={[4, 4, 0, 0]}>
                      {chartData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={
                            entry.type === 'adduct'
                              ? 'hsl(var(--primary))'
                              : intensityColors[entry.intensityLabel || 'low']
                          }
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Peak Table */}
            <Card>
              <CardHeader>
                <CardTitle>Peak Assignments</CardTitle>
                <CardDescription>Detailed peak list with formulas and intensities</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[120px]">m/z</TableHead>
                        <TableHead>Assignment</TableHead>
                        <TableHead>Formula</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead className="text-right">Intensity</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {chartData.map((peak, index) => (
                        <TableRow key={index} data-testid={`row-peak-${index}`}>
                          <TableCell className="font-mono">{peak.mz.toFixed(4)}</TableCell>
                          <TableCell className="font-medium">{peak.name}</TableCell>
                          <TableCell className="font-mono">{peak.formula}</TableCell>
                          <TableCell>
                            <Badge variant={peak.type === 'adduct' ? 'default' : 'secondary'}>
                              {peak.type}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <Badge
                              variant="outline"
                              style={{
                                borderColor:
                                  peak.type === 'adduct'
                                    ? 'hsl(var(--primary))'
                                    : intensityColors[peak.intensityLabel || 'low'],
                              }}
                            >
                              {peak.intensityLabel || 'N/A'}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>

            {/* Isotope Pattern */}
            {msData.isotope_pattern.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Isotope Pattern</CardTitle>
                  <CardDescription>Natural isotope distribution</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>m/z</TableHead>
                          <TableHead className="text-right">Relative Abundance (%)</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {msData.isotope_pattern.map((iso, index) => (
                          <TableRow key={index}>
                            <TableCell className="font-mono">{iso.mz.toFixed(4)}</TableCell>
                            <TableCell className="text-right font-mono">
                              {iso.abundance.toFixed(2)}%
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Info Alert */}
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>
                Predicted spectra are based on common ionization patterns and functional group analysis.
                Actual experimental spectra may vary depending on instrument conditions, collision energy,
                and sample preparation.
              </AlertDescription>
            </Alert>
          </div>
        )}
      </div>
    </div>
  );
}
