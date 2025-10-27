import { useState, useRef, useEffect } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { MoleculeCanvas, MoleculeCanvasRef } from "@/components/MoleculeCanvas";
import KetcherEditor, { KetcherEditorRef } from "@/components/KetcherEditor";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Download, FileJson, FileText, Loader2, ZoomIn, ZoomOut, Pencil, Upload, Network } from "lucide-react";
import html2canvas from "html2canvas";
import { generateCompoundPDF } from "@/lib/pdf-generator";
import type { IdentifyCompoundResponse, PredictMsResponse } from "@shared/types";

type InputType = "name" | "cas" | "smiles" | "inchi" | "formula" | "draw" | "upload";

interface CompoundData {
  id: number;
  iupac_name: string;
  common_names: string[];
  cas_number: string | null;
  molecular_formula: string;
  smiles: string;
  inchi: string | null;
  monoisotopic_mass: number;
  average_molecular_weight: number;
  nominal_mass: number;
}

interface AnalysisData {
  id: number;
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
}

export default function AdvancedAnalysis() {
  const { toast } = useToast();
  const canvasRef = useRef<MoleculeCanvasRef>(null);
  const ketcherRef = useRef<KetcherEditorRef>(null);

  const [inputType, setInputType] = useState<InputType>("name");
  const [inputValue, setInputValue] = useState("");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [compoundData, setCompoundData] = useState<CompoundData | null>(null);
  const [analysisData, setAnalysisData] = useState<AnalysisData | null>(null);
  const [rdkitReady, setRdkitReady] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [exportingPDF, setExportingPDF] = useState(false);
  const [pngExportDialogOpen, setPngExportDialogOpen] = useState(false);
  const [pngExportOptions, setPngExportOptions] = useState({
    dpi: "300",
    transparentBackground: false,
    includeTitleBlock: true,
    annotateFragments: false,
    includeSummaryTable: false,
  });
  const [fragmentMapMode, setFragmentMapMode] = useState<"esi-positive" | "esi-negative">("esi-positive");
  const fragmentMapRef = useRef<HTMLDivElement>(null);

  const identifyMutation = useMutation<IdentifyCompoundResponse, Error, { inputType: InputType; inputValue: string }>({
    mutationFn: async ({ inputType, inputValue }) => {
      const payload = { [inputType]: inputValue };
      return apiRequest<IdentifyCompoundResponse>("POST", "/api/identify-compound", payload);
    },
    onSuccess: (data) => {
      if (data.success && data.compound && data.compound.id) {
        setCompoundData(data.compound as CompoundData);
        predictMsMutation.mutate({
          compound_id: data.compound.id,
          analysis_type: "full",
        });
      } else {
        toast({
          title: "Compound Not Found",
          description: data.error || "Unable to identify compound. Please check your input and try again.",
          variant: "destructive",
        });
      }
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to identify compound",
        variant: "destructive",
      });
    },
  });

  const predictMsMutation = useMutation<PredictMsResponse, Error, { compound_id: number; analysis_type: string }>({
    mutationFn: async (data) => {
      return apiRequest<PredictMsResponse>("POST", "/api/predict-ms", data);
    },
    onSuccess: (data) => {
      if (data.success && data.analysis_result) {
        setAnalysisData(data.analysis_result);
      } else {
        toast({
          title: "MS Prediction Failed",
          description: data.error || "Unable to predict mass spectrum",
          variant: "destructive",
        });
      }
    },
    onError: (error) => {
      toast({
        title: "Error",
        description: error.message || "Failed to predict mass spectrum",
        variant: "destructive",
      });
    },
  });

  const handleAnalyze = () => {
    if (!inputValue.trim()) {
      toast({
        title: "Input Required",
        description: "Please enter a compound identifier",
        variant: "destructive",
      });
      return;
    }

    setCompoundData(null);
    setAnalysisData(null);
    identifyMutation.mutate({ inputType, inputValue: inputValue.trim() });
  };

  const handleAnalyzeDrawnStructure = async () => {
    if (!ketcherRef.current) {
      toast({
        title: "Editor Not Ready",
        description: "Ketcher editor is not initialized",
        variant: "destructive",
      });
      return;
    }

    try {
      const smiles = await ketcherRef.current.getSmiles();
      
      if (!smiles || smiles.trim() === "") {
        toast({
          title: "No Structure Drawn",
          description: "Please draw a molecular structure before analyzing",
          variant: "destructive",
        });
        return;
      }

      setCompoundData(null);
      setAnalysisData(null);
      identifyMutation.mutate({ inputType: "smiles", inputValue: smiles });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: error instanceof Error ? error.message : "Failed to export SMILES from editor",
        variant: "destructive",
      });
    }
  };

  const handleAnalyzeUploadedFile = async () => {
    if (!uploadedFile) {
      toast({
        title: "No File Selected",
        description: "Please select a MOL or SDF file to upload",
        variant: "destructive",
      });
      return;
    }

    try {
      // Read file content
      const fileContent = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          const content = e.target?.result as string;
          if (!content || content.trim() === "") {
            reject(new Error("File is empty"));
          } else {
            resolve(content);
          }
        };
        reader.onerror = () => reject(new Error("Failed to read file"));
        reader.readAsText(uploadedFile);
      });

      // Initialize RDKit if not already done
      if (!window.initRDKitModule) {
        throw new Error("RDKit not loaded. Please refresh the page.");
      }

      const RDKit = await window.initRDKitModule();
      
      // Parse MOL/SDF file and extract SMILES
      // For SDF files with multiple molecules, we'll process the first one
      let molBlock = fileContent;
      
      // If it's an SDF file, extract the first molecule block
      if (uploadedFile.name.toLowerCase().endsWith('.sdf')) {
        const molecules = fileContent.split('$$$$');
        if (molecules.length > 0 && molecules[0].trim()) {
          molBlock = molecules[0].trim();
          if (molecules.length > 1) {
            toast({
              title: "Multi-molecule SDF Detected",
              description: "Analyzing the first molecule in the file",
            });
          }
        } else {
          throw new Error("Invalid SDF file format");
        }
      }

      // Parse MOL block with RDKit
      const mol = RDKit.get_mol(molBlock);
      
      if (!mol || !mol.is_valid()) {
        mol?.delete();
        throw new Error("Invalid MOL/SDF file format");
      }

      // Extract SMILES
      const smiles = mol.get_smiles();
      mol.delete();

      if (!smiles || smiles.trim() === "") {
        throw new Error("Failed to extract SMILES from structure file");
      }

      // Clear previous results and analyze
      setCompoundData(null);
      setAnalysisData(null);
      identifyMutation.mutate({ inputType: "smiles", inputValue: smiles });
    } catch (error) {
      toast({
        title: "File Parsing Failed",
        description: error instanceof Error ? error.message : "Failed to parse structure file",
        variant: "destructive",
      });
    }
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const extension = file.name.toLowerCase();
      if (!extension.endsWith('.mol') && !extension.endsWith('.sdf')) {
        toast({
          title: "Invalid File Type",
          description: "Please select a .mol or .sdf file",
          variant: "destructive",
        });
        event.target.value = '';
        return;
      }
      setUploadedFile(file);
    }
  };

  const handleExportJSON = () => {
    if (!compoundData || !analysisData) return;

    const data = {
      compound: compoundData,
      analysis: analysisData,
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${compoundData.iupac_name.replace(/[^a-zA-Z0-9]/g, "-")}-analysis.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportPNG = () => {
    if (canvasRef.current && compoundData) {
      // Combine ESI+ and ESI- fragments for annotation
      const allFragments = pngExportOptions.annotateFragments && analysisData 
        ? [...esiPositiveFragments, ...esiNegativeFragments]
        : [];

      // Prepare summary data if summary table is requested
      const summaryData = pngExportOptions.includeSummaryTable && analysisData ? {
        molecularFormula: compoundData.molecular_formula,
        monoisotopicMass: compoundData.monoisotopic_mass,
        averageMolecularWeight: compoundData.average_molecular_weight,
        esiPositiveFragments: esiPositiveFragments.slice(0, 4),
        esiNegativeFragments: esiNegativeFragments.slice(0, 4),
        adducts: analysisData.predicted_adducts.slice(0, 4),
      } : undefined;

      canvasRef.current.exportToPNG({
        dpi: parseInt(pngExportOptions.dpi),
        transparentBackground: pngExportOptions.transparentBackground,
        includeTitleBlock: pngExportOptions.includeTitleBlock,
        compoundName: compoundData.iupac_name,
        molecularFormula: compoundData.molecular_formula,
        annotateFragments: pngExportOptions.annotateFragments,
        fragments: allFragments,
        includeSummaryTable: pngExportOptions.includeSummaryTable,
        summaryData: summaryData,
      });
      setPngExportDialogOpen(false);
      toast({
        title: "PNG Exported",
        description: `Molecule structure exported at ${pngExportOptions.dpi} DPI${
          pngExportOptions.annotateFragments ? " with fragment annotations" : ""
        }${pngExportOptions.includeSummaryTable ? " with summary table" : ""}`,
      });
    }
  };

  const handleExportPDF = async () => {
    if (!compoundData || !analysisData) return;

    try {
      setExportingPDF(true);

      const svgElement = canvasRef.current?.getSVGElement();

      await generateCompoundPDF(compoundData, analysisData, svgElement);

      toast({
        title: "PDF Exported",
        description: "Analysis report downloaded successfully",
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: error instanceof Error ? error.message : "Failed to generate PDF",
        variant: "destructive",
      });
    } finally {
      setExportingPDF(false);
    }
  };

  const handleExportFragmentMap = async () => {
    if (!fragmentMapRef.current || !compoundData) return;

    try {
      const canvas = await html2canvas(fragmentMapRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
      });

      canvas.toBlob((blob) => {
        if (blob) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${compoundData.iupac_name.replace(/[^a-zA-Z0-9]/g, '-')}-fragment-map-${fragmentMapMode}.png`;
          a.click();
          URL.revokeObjectURL(url);

          toast({
            title: "Fragment Map Exported",
            description: `Fragmentation map exported as PNG`,
          });
        }
      });
    } catch (error) {
      toast({
        title: "Export Failed",
        description: error instanceof Error ? error.message : "Failed to export fragment map",
        variant: "destructive",
      });
    }
  };

  const getInputPlaceholder = (type: InputType): string => {
    switch (type) {
      case "name":
        return "e.g., aspirin, ethanol, or 2-methylpropane";
      case "cas":
        return "e.g., 50-78-2";
      case "smiles":
        return "e.g., CC(=O)Oc1ccccc1C(=O)O";
      case "inchi":
        return "e.g., InChI=1S/C9H8O4/c1-6(10)13-8-5-3-2-4-7(8)9(11)12/h2-5H,1H3,(H,11,12)";
      case "formula":
        return "e.g., C9H8O4";
      default:
        return "";
    }
  };

  const getInputLabel = (type: InputType): string => {
    switch (type) {
      case "name":
        return "Chemical Name";
      case "cas":
        return "CAS Number";
      case "smiles":
        return "SMILES String";
      case "inchi":
        return "InChI String";
      case "formula":
        return "Molecular Formula";
      default:
        return "";
    }
  };

  const getInputHelpText = (type: InputType): string => {
    switch (type) {
      case "name":
        return "Enter common name or IUPAC name";
      case "cas":
        return "Format: 00000-00-0";
      case "smiles":
        return "Simplified Molecular Input Line Entry System notation";
      case "inchi":
        return "International Chemical Identifier";
      case "formula":
        return "Standard molecular formula (e.g., C6H12O6)";
      default:
        return "";
    }
  };

  const esiPositiveFragments = analysisData?.predicted_fragments.filter(
    (f) => f.name.includes("+") || f.name === "[M+H]+" || f.name === "[M+Na]+" || f.name === "[M+K]+" || f.name === "[M+NH4]+"
  ) || [];

  const esiNegativeFragments = analysisData?.predicted_fragments.filter(
    (f) => f.name.includes("-") || f.name === "[M-H]-" || f.name === "[M+Cl]-" || f.name === "[M+FA-H]-" || f.name === "[M+Ac-H]-"
  ) || [];

  const isLoading = identifyMutation.isPending || predictMsMutation.isPending;

  // Preload RDKit WASM when page mounts for faster first analysis
  useEffect(() => {
    // Small delay to let the component mount and ref become available
    const timer = setTimeout(() => {
      if (canvasRef.current) {
        canvasRef.current.initializeRDKit()
          .then(() => setRdkitReady(true))
          .catch(() => setRdkitReady(false));
      }
    }, 100);
    
    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="min-h-screen bg-background" data-testid="page-advanced-analysis">
      <div className="container mx-auto px-4 py-12">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="text-center">
            <h1 className="text-4xl font-bold text-foreground mb-4">Advanced Chemical Analysis</h1>
            <p className="text-lg text-muted-foreground">
              Comprehensive MS analysis with fragment prediction and isotope pattern visualization
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Input Compound Identifier</CardTitle>
              <CardDescription>Select an input method and enter your compound identifier</CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs value={inputType} onValueChange={(value) => setInputType(value as InputType)}>
                <TabsList className="grid w-full grid-cols-7" data-testid="tabs-input-type">
                  <TabsTrigger value="name" data-testid="tab-name">Name</TabsTrigger>
                  <TabsTrigger value="cas" data-testid="tab-cas">CAS</TabsTrigger>
                  <TabsTrigger value="smiles" data-testid="tab-smiles">SMILES</TabsTrigger>
                  <TabsTrigger value="inchi" data-testid="tab-inchi">InChI</TabsTrigger>
                  <TabsTrigger value="formula" data-testid="tab-formula">Formula</TabsTrigger>
                  <TabsTrigger value="draw" data-testid="tab-draw">
                    <Pencil className="h-4 w-4 mr-2" />
                    Draw
                  </TabsTrigger>
                  <TabsTrigger value="upload" data-testid="tab-upload">
                    <Upload className="h-4 w-4 mr-2" />
                    Upload
                  </TabsTrigger>
                </TabsList>
                {inputType !== "draw" && inputType !== "upload" && (
                  <TabsContent value={inputType} className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label htmlFor="compound-input">{getInputLabel(inputType)}</Label>
                      <Input
                        id="compound-input"
                        data-testid={`input-${inputType}`}
                        placeholder={getInputPlaceholder(inputType)}
                        value={inputValue}
                        onChange={(e) => setInputValue(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && handleAnalyze()}
                        className="font-mono"
                      />
                      <p className="text-sm text-muted-foreground">{getInputHelpText(inputType)}</p>
                    </div>
                    <Button
                      onClick={handleAnalyze}
                      disabled={!rdkitReady || isLoading || !inputValue.trim()}
                      className="w-full"
                      data-testid="button-analyze-compound"
                    >
                      {!rdkitReady ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Initializing renderer...
                        </>
                      ) : isLoading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Analyzing...
                        </>
                      ) : (
                        "Analyze Compound"
                      )}
                    </Button>

                    {isLoading && (
                      <div className="mt-4 p-4 bg-accent/50 border border-border rounded-md flex items-center gap-3" data-testid="loading-indicator">
                        <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                        <div>
                          <p className="text-sm font-medium text-foreground">
                            Analyzing complex molecule...
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            This may take up to 90 seconds for complex compounds
                          </p>
                        </div>
                      </div>
                    )}
                  </TabsContent>
                )}

                <TabsContent value="draw" className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Label>Draw Molecular Structure</Label>
                    <p className="text-sm text-muted-foreground">
                      Use the drawing tools to create your molecular structure. Click atoms, bonds, and functional groups from the toolbar.
                    </p>
                  </div>
                  <div className="border rounded-lg overflow-hidden" data-testid="ketcher-editor-container">
                    <KetcherEditor 
                      ref={ketcherRef}
                      onError={(error) => {
                        toast({
                          title: "Ketcher Error",
                          description: error,
                          variant: "destructive",
                        });
                      }}
                    />
                  </div>
                  <Button
                    onClick={handleAnalyzeDrawnStructure}
                    disabled={isLoading}
                    className="w-full"
                    data-testid="button-analyze-drawn-structure"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Pencil className="mr-2 h-4 w-4" />
                        Analyze Drawn Structure
                      </>
                    )}
                  </Button>

                  {isLoading && (
                    <div className="mt-4 p-4 bg-accent/50 border border-border rounded-md flex items-center gap-3" data-testid="loading-indicator-draw">
                      <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                      <div>
                        <p className="text-sm font-medium text-foreground">
                          Analyzing complex molecule...
                        </p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          This may take up to 90 seconds for complex compounds
                        </p>
                      </div>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="upload" className="space-y-4 pt-4">
                  <div className="space-y-2">
                    <Label htmlFor="file-upload">Upload Structure File</Label>
                    <p className="text-sm text-muted-foreground">
                      Upload a MOL or SDF file containing molecular structure data. For SDF files with multiple molecules, the first molecule will be analyzed.
                    </p>
                  </div>
                  <div className="space-y-4">
                    <div className="flex items-center gap-4">
                      <Input
                        id="file-upload"
                        type="file"
                        accept=".mol,.sdf"
                        onChange={handleFileChange}
                        className="cursor-pointer"
                        data-testid="input-file-upload"
                      />
                    </div>
                    {uploadedFile && (
                      <div className="flex items-center gap-2 p-3 bg-muted rounded-md" data-testid="uploaded-file-info">
                        <FileText className="h-5 w-5 text-muted-foreground" />
                        <div className="flex-1">
                          <p className="text-sm font-medium">{uploadedFile.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {(uploadedFile.size / 1024).toFixed(2)} KB
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                  <Button
                    onClick={handleAnalyzeUploadedFile}
                    disabled={!uploadedFile || isLoading}
                    className="w-full"
                    data-testid="button-analyze-uploaded-file"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Upload className="mr-2 h-4 w-4" />
                        Analyze Uploaded Structure
                      </>
                    )}
                  </Button>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {!compoundData && !isLoading && (
            <Card>
              <CardContent className="py-16 text-center">
                <div className="max-w-md mx-auto">
                  <h3 className="text-lg font-semibold text-foreground mb-2">Ready to Analyze</h3>
                  <p className="text-sm text-muted-foreground">
                    Enter a compound name, CAS number, or chemical identifier above to begin comprehensive analysis
                  </p>
                </div>
              </CardContent>
            </Card>
          )}

          {isLoading && (
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <Skeleton className="h-6 w-48" />
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-3/4" />
                  </div>
                </CardContent>
              </Card>
              <Skeleton className="h-96 w-full" />
            </div>
          )}

          {/* Hidden MoleculeCanvas for RDKit preloading - always rendered for initialization */}
          <div className="hidden">
            <MoleculeCanvas
              ref={canvasRef}
              smiles={null}
              isLoading={false}
              error={null}
              transparentBackground={false}
              zoomLevel={1}
            />
          </div>

          {compoundData && !isLoading && (
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle>Compound Information</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableBody>
                      <TableRow>
                        <TableCell className="font-medium w-1/3">IUPAC Name</TableCell>
                        <TableCell data-testid="text-iupac-name">{compoundData.iupac_name}</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">Common Names</TableCell>
                        <TableCell data-testid="text-common-names">
                          {compoundData.common_names.length > 0
                            ? compoundData.common_names.join(", ")
                            : "Not available"}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">CAS Number</TableCell>
                        <TableCell data-testid="text-cas-number">
                          {compoundData.cas_number || "Not available"}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">Molecular Formula</TableCell>
                        <TableCell className="font-mono" data-testid="text-molecular-formula">
                          {compoundData.molecular_formula}
                        </TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">SMILES</TableCell>
                        <TableCell className="font-mono break-all" data-testid="text-smiles">
                          {compoundData.smiles}
                        </TableCell>
                      </TableRow>
                      {compoundData.inchi && (
                        <TableRow>
                          <TableCell className="font-medium">InChI</TableCell>
                          <TableCell className="font-mono text-xs break-all" data-testid="text-inchi">
                            {compoundData.inchi}
                          </TableCell>
                        </TableRow>
                      )}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Mass Data</CardTitle>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Property</TableHead>
                        <TableHead>Value</TableHead>
                        <TableHead>Unit</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      <TableRow>
                        <TableCell className="font-medium">Monoisotopic Mass</TableCell>
                        <TableCell className="font-mono" data-testid="text-monoisotopic-mass">
                          {compoundData.monoisotopic_mass.toFixed(6)}
                        </TableCell>
                        <TableCell>Da</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">Average Molecular Weight</TableCell>
                        <TableCell className="font-mono" data-testid="text-average-weight">
                          {compoundData.average_molecular_weight.toFixed(6)}
                        </TableCell>
                        <TableCell>Da</TableCell>
                      </TableRow>
                      <TableRow>
                        <TableCell className="font-medium">Nominal Mass</TableCell>
                        <TableCell className="font-mono" data-testid="text-nominal-mass">
                          {compoundData.nominal_mass}
                        </TableCell>
                        <TableCell>Da</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>

              {analysisData && (
                <>
                  <Card>
                    <CardHeader>
                      <CardTitle>ESI+ Fragments</CardTitle>
                      <CardDescription>Predicted positive mode electrospray ionization fragments</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Fragment Type</TableHead>
                            <TableHead>m/z Value</TableHead>
                            <TableHead>Formula</TableHead>
                            <TableHead>Predicted Intensity</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody data-testid="table-esi-positive">
                          {esiPositiveFragments.length > 0 ? (
                            esiPositiveFragments.map((fragment, idx) => (
                              <TableRow key={idx} data-testid={`row-esi-pos-${idx}`}>
                                <TableCell className="font-medium">{fragment.name}</TableCell>
                                <TableCell className="font-mono">{fragment.mz.toFixed(4)}</TableCell>
                                <TableCell className="font-mono">{fragment.formula}</TableCell>
                                <TableCell>
                                  <span
                                    className={`inline-block px-2 py-1 rounded text-xs font-medium ${
                                      fragment.intensity === "high"
                                        ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
                                        : fragment.intensity === "medium"
                                        ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200"
                                        : "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200"
                                    }`}
                                  >
                                    {fragment.intensity}
                                  </span>
                                </TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={4} className="text-center text-muted-foreground">
                                No ESI+ fragments available
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>ESI- Fragments</CardTitle>
                      <CardDescription>Predicted negative mode electrospray ionization fragments</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Fragment Type</TableHead>
                            <TableHead>m/z Value</TableHead>
                            <TableHead>Formula</TableHead>
                            <TableHead>Predicted Intensity</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody data-testid="table-esi-negative">
                          {esiNegativeFragments.length > 0 ? (
                            esiNegativeFragments.map((fragment, idx) => (
                              <TableRow key={idx} data-testid={`row-esi-neg-${idx}`}>
                                <TableCell className="font-medium">{fragment.name}</TableCell>
                                <TableCell className="font-mono">{fragment.mz.toFixed(4)}</TableCell>
                                <TableCell className="font-mono">{fragment.formula}</TableCell>
                                <TableCell>
                                  <span
                                    className={`inline-block px-2 py-1 rounded text-xs font-medium ${
                                      fragment.intensity === "high"
                                        ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200"
                                        : fragment.intensity === "medium"
                                        ? "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200"
                                        : "bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-200"
                                    }`}
                                  >
                                    {fragment.intensity}
                                  </span>
                                </TableCell>
                              </TableRow>
                            ))
                          ) : (
                            <TableRow>
                              <TableCell colSpan={4} className="text-center text-muted-foreground">
                                No ESI- fragments available
                              </TableCell>
                            </TableRow>
                          )}
                        </TableBody>
                      </Table>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Isotope Pattern</CardTitle>
                      <CardDescription>Predicted isotope distribution</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={300}>
                        <BarChart data={analysisData.isotope_pattern} data-testid="chart-isotope-pattern">
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis
                            dataKey="mz"
                            label={{ value: "m/z", position: "insideBottom", offset: -5 }}
                            tickFormatter={(value) => value.toFixed(2)}
                          />
                          <YAxis label={{ value: "Relative Abundance (%)", angle: -90, position: "insideLeft" }} />
                          <Tooltip
                            formatter={(value: any) => [`${value.toFixed(2)}%`, "Abundance"]}
                            labelFormatter={(label) => `m/z: ${parseFloat(label).toFixed(4)}`}
                          />
                          <Bar dataKey="abundance" radius={[4, 4, 0, 0]}>
                            {analysisData.isotope_pattern.map((entry, index) => (
                              <Cell
                                key={`cell-${index}`}
                                fill={index === 0 ? "hsl(var(--primary))" : "hsl(var(--primary) / 0.7)"}
                              />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-4">
                      <div>
                        <CardTitle>Fragmentation Map</CardTitle>
                        <CardDescription>Visual representation of fragmentation pathways</CardDescription>
                      </div>
                      <Button
                        onClick={handleExportFragmentMap}
                        variant="outline"
                        size="sm"
                        data-testid="button-export-fragment-map"
                      >
                        <Download className="mr-2 h-4 w-4" />
                        Export as PNG
                      </Button>
                    </CardHeader>
                    <CardContent>
                      <Tabs value={fragmentMapMode} onValueChange={(value) => setFragmentMapMode(value as "esi-positive" | "esi-negative")}>
                        <TabsList className="grid w-full grid-cols-2 mb-6" data-testid="tabs-fragment-map-mode">
                          <TabsTrigger value="esi-positive" data-testid="tab-esi-positive">ESI+ Mode</TabsTrigger>
                          <TabsTrigger value="esi-negative" data-testid="tab-esi-negative">ESI- Mode</TabsTrigger>
                        </TabsList>

                        <TabsContent value="esi-positive">
                          <div ref={fragmentMapMode === "esi-positive" ? fragmentMapRef : null} className="p-6 bg-white rounded-lg border" data-testid="fragment-map-esi-positive">
                            {esiPositiveFragments.length > 0 ? (
                              <svg width="100%" height="500" viewBox="0 0 1000 500" className="overflow-visible">
                                {/* Parent molecule at top center */}
                                <g>
                                  <rect x="425" y="20" width="150" height="60" rx="8" fill="hsl(var(--primary))" stroke="hsl(var(--primary))" strokeWidth="2" />
                                  <text x="500" y="45" textAnchor="middle" fill="white" fontSize="14" fontWeight="600">
                                    [M]
                                  </text>
                                  <text x="500" y="65" textAnchor="middle" fill="white" fontSize="12">
                                    {compoundData.monoisotopic_mass.toFixed(4)}
                                  </text>
                                </g>

                                {/* Fragment nodes and connections */}
                                {esiPositiveFragments.slice(0, 6).map((fragment, idx) => {
                                  const totalFragments = Math.min(esiPositiveFragments.length, 6);
                                  const spacing = 900 / (totalFragments + 1);
                                  const x = spacing * (idx + 1);
                                  const y = 200;
                                  
                                  const intensityColor = 
                                    fragment.intensity === "high" ? "#22c55e" :
                                    fragment.intensity === "medium" ? "#eab308" : "#6b7280";

                                  return (
                                    <g key={idx}>
                                      {/* Connection line from parent to fragment */}
                                      <line
                                        x1="500"
                                        y1="80"
                                        x2={x}
                                        y2={y}
                                        stroke="hsl(var(--border))"
                                        strokeWidth="2"
                                        strokeDasharray="5,5"
                                      />
                                      
                                      {/* Fragment box */}
                                      <rect
                                        x={x - 65}
                                        y={y}
                                        width="130"
                                        height="80"
                                        rx="6"
                                        fill="white"
                                        stroke={intensityColor}
                                        strokeWidth="3"
                                      />
                                      
                                      {/* Fragment name */}
                                      <text
                                        x={x}
                                        y={y + 25}
                                        textAnchor="middle"
                                        fontSize="13"
                                        fontWeight="600"
                                        fill="hsl(var(--foreground))"
                                      >
                                        {fragment.name}
                                      </text>
                                      
                                      {/* m/z value */}
                                      <text
                                        x={x}
                                        y={y + 45}
                                        textAnchor="middle"
                                        fontSize="11"
                                        fill="hsl(var(--muted-foreground))"
                                      >
                                        m/z: {fragment.mz.toFixed(4)}
                                      </text>
                                      
                                      {/* Intensity badge */}
                                      <rect
                                        x={x - 30}
                                        y={y + 55}
                                        width="60"
                                        height="18"
                                        rx="4"
                                        fill={intensityColor}
                                        opacity="0.9"
                                      />
                                      <text
                                        x={x}
                                        y={y + 67}
                                        textAnchor="middle"
                                        fontSize="10"
                                        fontWeight="600"
                                        fill="white"
                                      >
                                        {fragment.intensity.toUpperCase()}
                                      </text>
                                    </g>
                                  );
                                })}

                                {/* Legend */}
                                <g transform="translate(750, 400)">
                                  <text x="0" y="0" fontSize="12" fontWeight="600" fill="hsl(var(--foreground))">Intensity:</text>
                                  <rect x="0" y="10" width="20" height="12" rx="2" fill="#22c55e" />
                                  <text x="25" y="20" fontSize="11" fill="hsl(var(--foreground))">High</text>
                                  <rect x="70" y="10" width="20" height="12" rx="2" fill="#eab308" />
                                  <text x="95" y="20" fontSize="11" fill="hsl(var(--foreground))">Medium</text>
                                  <rect x="150" y="10" width="20" height="12" rx="2" fill="#6b7280" />
                                  <text x="175" y="20" fontSize="11" fill="hsl(var(--foreground))">Low</text>
                                </g>
                              </svg>
                            ) : (
                              <div className="text-center py-12 text-muted-foreground">
                                No ESI+ fragments available for visualization
                              </div>
                            )}
                          </div>
                        </TabsContent>

                        <TabsContent value="esi-negative">
                          <div ref={fragmentMapMode === "esi-negative" ? fragmentMapRef : null} className="p-6 bg-white rounded-lg border" data-testid="fragment-map-esi-negative">
                            {esiNegativeFragments.length > 0 ? (
                              <svg width="100%" height="500" viewBox="0 0 1000 500" className="overflow-visible">
                                {/* Parent molecule at top center */}
                                <g>
                                  <rect x="425" y="20" width="150" height="60" rx="8" fill="hsl(var(--primary))" stroke="hsl(var(--primary))" strokeWidth="2" />
                                  <text x="500" y="45" textAnchor="middle" fill="white" fontSize="14" fontWeight="600">
                                    [M]
                                  </text>
                                  <text x="500" y="65" textAnchor="middle" fill="white" fontSize="12">
                                    {compoundData.monoisotopic_mass.toFixed(4)}
                                  </text>
                                </g>

                                {/* Fragment nodes and connections */}
                                {esiNegativeFragments.slice(0, 6).map((fragment, idx) => {
                                  const totalFragments = Math.min(esiNegativeFragments.length, 6);
                                  const spacing = 900 / (totalFragments + 1);
                                  const x = spacing * (idx + 1);
                                  const y = 200;
                                  
                                  const intensityColor = 
                                    fragment.intensity === "high" ? "#22c55e" :
                                    fragment.intensity === "medium" ? "#eab308" : "#6b7280";

                                  return (
                                    <g key={idx}>
                                      {/* Connection line from parent to fragment */}
                                      <line
                                        x1="500"
                                        y1="80"
                                        x2={x}
                                        y2={y}
                                        stroke="hsl(var(--border))"
                                        strokeWidth="2"
                                        strokeDasharray="5,5"
                                      />
                                      
                                      {/* Fragment box */}
                                      <rect
                                        x={x - 65}
                                        y={y}
                                        width="130"
                                        height="80"
                                        rx="6"
                                        fill="white"
                                        stroke={intensityColor}
                                        strokeWidth="3"
                                      />
                                      
                                      {/* Fragment name */}
                                      <text
                                        x={x}
                                        y={y + 25}
                                        textAnchor="middle"
                                        fontSize="13"
                                        fontWeight="600"
                                        fill="hsl(var(--foreground))"
                                      >
                                        {fragment.name}
                                      </text>
                                      
                                      {/* m/z value */}
                                      <text
                                        x={x}
                                        y={y + 45}
                                        textAnchor="middle"
                                        fontSize="11"
                                        fill="hsl(var(--muted-foreground))"
                                      >
                                        m/z: {fragment.mz.toFixed(4)}
                                      </text>
                                      
                                      {/* Intensity badge */}
                                      <rect
                                        x={x - 30}
                                        y={y + 55}
                                        width="60"
                                        height="18"
                                        rx="4"
                                        fill={intensityColor}
                                        opacity="0.9"
                                      />
                                      <text
                                        x={x}
                                        y={y + 67}
                                        textAnchor="middle"
                                        fontSize="10"
                                        fontWeight="600"
                                        fill="white"
                                      >
                                        {fragment.intensity.toUpperCase()}
                                      </text>
                                    </g>
                                  );
                                })}

                                {/* Legend */}
                                <g transform="translate(750, 400)">
                                  <text x="0" y="0" fontSize="12" fontWeight="600" fill="hsl(var(--foreground))">Intensity:</text>
                                  <rect x="0" y="10" width="20" height="12" rx="2" fill="#22c55e" />
                                  <text x="25" y="20" fontSize="11" fill="hsl(var(--foreground))">High</text>
                                  <rect x="70" y="10" width="20" height="12" rx="2" fill="#eab308" />
                                  <text x="95" y="20" fontSize="11" fill="hsl(var(--foreground))">Medium</text>
                                  <rect x="150" y="10" width="20" height="12" rx="2" fill="#6b7280" />
                                  <text x="175" y="20" fontSize="11" fill="hsl(var(--foreground))">Low</text>
                                </g>
                              </svg>
                            ) : (
                              <div className="text-center py-12 text-muted-foreground">
                                No ESI- fragments available for visualization
                              </div>
                            )}
                          </div>
                        </TabsContent>
                      </Tabs>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-4">
                      <div>
                        <CardTitle>Molecular Structure</CardTitle>
                        <CardDescription>2D structure visualization</CardDescription>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="icon"
                          variant="outline"
                          onClick={() => setZoomLevel((prev) => Math.max(0.5, prev - 0.1))}
                          disabled={zoomLevel <= 0.5}
                          data-testid="button-zoom-out"
                        >
                          <ZoomOut className="h-4 w-4" />
                        </Button>
                        <span className="text-sm text-muted-foreground min-w-12 text-center">
                          {Math.round(zoomLevel * 100)}%
                        </span>
                        <Button
                          size="icon"
                          variant="outline"
                          onClick={() => setZoomLevel((prev) => Math.min(2, prev + 0.1))}
                          disabled={zoomLevel >= 2}
                          data-testid="button-zoom-in"
                        >
                          <ZoomIn className="h-4 w-4" />
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div data-testid="molecule-canvas-advanced">
                        {/* Visible MoleculeCanvas with compound data */}
                        <MoleculeCanvas
                          smiles={compoundData.smiles}
                          isLoading={false}
                          error={null}
                          transparentBackground={false}
                          zoomLevel={zoomLevel}
                        />
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}

              {/* Export Buttons - Available when compound data exists */}
              <div className="flex gap-4">
                <Button onClick={handleExportJSON} className="flex-1" data-testid="button-export-json">
                  <FileJson className="mr-2 h-4 w-4" />
                  Export as JSON
                </Button>
                
                <Dialog open={pngExportDialogOpen} onOpenChange={setPngExportDialogOpen}>
                  <DialogTrigger asChild>
                    <Button variant="outline" className="flex-1" data-testid="button-export-png">
                      <Download className="mr-2 h-4 w-4" />
                      Export Structure as PNG
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-md" data-testid="dialog-png-export">
                    <DialogHeader>
                      <DialogTitle>PNG Export Options</DialogTitle>
                      <DialogDescription>
                        Customize your molecular structure export with high-resolution output
                      </DialogDescription>
                    </DialogHeader>
                    
                    <div className="space-y-6 py-4">
                      <div className="space-y-4">
                        <Label className="text-base font-semibold">Resolution (DPI)</Label>
                        <RadioGroup
                          value={pngExportOptions.dpi}
                          onValueChange={(value) =>
                            setPngExportOptions({ ...pngExportOptions, dpi: value })
                          }
                          data-testid="radio-group-dpi"
                        >
                          <div className="flex items-center space-x-3">
                            <RadioGroupItem value="300" id="dpi-300" data-testid="radio-dpi-300" />
                            <Label htmlFor="dpi-300" className="font-normal cursor-pointer">
                              300 DPI (Standard - Recommended)
                            </Label>
                          </div>
                          <div className="flex items-center space-x-3">
                            <RadioGroupItem value="600" id="dpi-600" data-testid="radio-dpi-600" />
                            <Label htmlFor="dpi-600" className="font-normal cursor-pointer">
                              600 DPI (High Quality)
                            </Label>
                          </div>
                          <div className="flex items-center space-x-3">
                            <RadioGroupItem value="1200" id="dpi-1200" data-testid="radio-dpi-1200" />
                            <Label htmlFor="dpi-1200" className="font-normal cursor-pointer">
                              1200 DPI (Publication Quality)
                            </Label>
                          </div>
                        </RadioGroup>
                      </div>

                      <div className="flex items-center justify-between space-x-2">
                        <Label htmlFor="transparent-bg" className="font-normal cursor-pointer">
                          Transparent Background
                        </Label>
                        <Switch
                          id="transparent-bg"
                          checked={pngExportOptions.transparentBackground}
                          onCheckedChange={(checked) =>
                            setPngExportOptions({ ...pngExportOptions, transparentBackground: checked })
                          }
                          data-testid="switch-transparent-bg"
                        />
                      </div>

                      <div className="flex items-center justify-between space-x-2">
                        <div className="flex flex-col space-y-1">
                          <Label htmlFor="title-block" className="font-normal cursor-pointer">
                            Include Title Block
                          </Label>
                          <p className="text-sm text-muted-foreground">
                            Add compound name and molecular formula
                          </p>
                        </div>
                        <Checkbox
                          id="title-block"
                          checked={pngExportOptions.includeTitleBlock}
                          onCheckedChange={(checked) =>
                            setPngExportOptions({ ...pngExportOptions, includeTitleBlock: !!checked })
                          }
                          data-testid="checkbox-title-block"
                        />
                      </div>

                      <div className="flex items-center justify-between space-x-2">
                        <div className="flex flex-col space-y-1">
                          <Label htmlFor="annotate-fragments" className="font-normal cursor-pointer">
                            Annotate Fragments on Structure
                          </Label>
                          <p className="text-sm text-muted-foreground">
                            Display fragment m/z values on the molecular structure
                          </p>
                        </div>
                        <Checkbox
                          id="annotate-fragments"
                          checked={pngExportOptions.annotateFragments}
                          onCheckedChange={(checked) =>
                            setPngExportOptions({ ...pngExportOptions, annotateFragments: !!checked })
                          }
                          data-testid="checkbox-annotate-fragments"
                        />
                      </div>

                      <div className="flex items-center justify-between space-x-2">
                        <div className="flex flex-col space-y-1">
                          <Label htmlFor="summary-table" className="font-normal cursor-pointer">
                            Include Summary Table
                          </Label>
                          <p className="text-sm text-muted-foreground">
                            Add mass data, adducts, and key fragments table
                          </p>
                        </div>
                        <Checkbox
                          id="summary-table"
                          checked={pngExportOptions.includeSummaryTable}
                          onCheckedChange={(checked) =>
                            setPngExportOptions({ ...pngExportOptions, includeSummaryTable: !!checked })
                          }
                          data-testid="checkbox-summary-table"
                        />
                      </div>
                    </div>

                    <DialogFooter className="gap-2">
                      <Button
                        variant="outline"
                        onClick={() => setPngExportDialogOpen(false)}
                        data-testid="button-cancel-export"
                      >
                        Cancel
                      </Button>
                      <Button onClick={handleExportPNG} data-testid="button-confirm-export">
                        <Download className="mr-2 h-4 w-4" />
                        Export PNG
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>

                <Button
                  onClick={handleExportPDF}
                  disabled={exportingPDF}
                  variant="default"
                  className="flex-1"
                  data-testid="button-export-pdf"
                >
                  {exportingPDF ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Generating PDF...
                    </>
                  ) : (
                    <>
                      <FileText className="mr-2 h-4 w-4" />
                      Export as PDF
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
