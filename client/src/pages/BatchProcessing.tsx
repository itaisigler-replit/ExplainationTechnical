import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";
import { Upload, Download, FileText, CheckCircle2, XCircle, AlertCircle, Eye, FileSpreadsheet, X } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { queryClient } from "@/lib/queryClient";
// Dynamic import for XLSX - only load when needed
// import * as XLSX from 'xlsx';

interface BatchResult {
  compound_id: number | null;
  success: boolean;
  identifier?: string;
  type?: string;
  error?: string;
  iupac_name?: string;
  molecular_formula?: string;
  monoisotopic_mass?: number;
}

interface BatchStatusData {
  success: boolean;
  status: "pending" | "processing" | "completed" | "failed" | "cancelled";
  total_compounds: number;
  processed_compounds: number;
  results: BatchResult[] | null;
  error?: string;
}

export default function BatchProcessing() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [batchJobId, setBatchJobId] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const { toast } = useToast();

  const { data: statusData, refetch } = useQuery<BatchStatusData>({
    queryKey: ["batch-status", batchJobId],
    queryFn: async () => {
      const res = await fetch(`/api/batch-status/${batchJobId}`);
      if (!res.ok) throw new Error("Failed to fetch batch status");
      return res.json();
    },
    enabled: !!batchJobId,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return false;
      if (data.status === "completed" || data.status === "failed" || data.status === "cancelled") {
        return false;
      }
      return 2000;
    },
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/batch-process", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to upload file");
      }

      return response.json();
    },
    onSuccess: (data) => {
      if (data.success) {
        setBatchJobId(data.batch_job_id);
        toast({
          title: "Batch job started",
          description: `Processing ${data.total_compounds} compounds...`,
        });
        queryClient.invalidateQueries({ queryKey: ["batch-status", data.batch_job_id] });
      } else {
        toast({
          title: "Upload failed",
          description: data.error || "An error occurred during upload",
          variant: "destructive",
        });
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Upload failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async (jobId: number) => {
      const response = await fetch(`/api/cancel-batch/${jobId}`, {
        method: "POST",
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to cancel batch job");
      }

      return response.json();
    },
    onSuccess: () => {
      toast({
        title: "Batch job cancelled",
        description: "Processing stopped successfully",
      });
      queryClient.invalidateQueries({ queryKey: ["batch-status", batchJobId] });
    },
    onError: (error: Error) => {
      toast({
        title: "Cancel failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const fileName = file.name.toLowerCase();
      if (!fileName.endsWith(".csv") && !fileName.endsWith(".sdf") && !fileName.endsWith(".mol")) {
        toast({
          title: "Invalid file type",
          description: "Please select a CSV or SDF file",
          variant: "destructive",
        });
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    
    const file = e.dataTransfer.files[0];
    if (file) {
      const fileName = file.name.toLowerCase();
      if (!fileName.endsWith(".csv") && !fileName.endsWith(".sdf") && !fileName.endsWith(".mol")) {
        toast({
          title: "Invalid file type",
          description: "Please select a CSV or SDF file",
          variant: "destructive",
        });
        return;
      }
      setSelectedFile(file);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleUpload = () => {
    if (selectedFile) {
      uploadMutation.mutate(selectedFile);
    }
  };

  const handleReset = () => {
    setSelectedFile(null);
    setBatchJobId(null);
  };

  const handleCancel = () => {
    if (batchJobId) {
      cancelMutation.mutate(batchJobId);
    }
  };

  const handleDownloadTemplate = () => {
    const template = `identifier,type
aspirin,name
50-78-2,cas
CC(=O)Oc1ccccc1C(=O)O,smiles
InChI=1S/C2H6O/c1-2-3/h3H,2H2,1H3,inchi
H2O,formula`;

    const blob = new Blob([template], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "batch-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSdfTemplate = () => {
    const sdfTemplate = `
  Mrv2311 02262516212D          

  6  6  0  0  0  0            999 V2000
   -0.7145    0.4125    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
   -1.4289   -0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
   -1.4289   -0.8250    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
   -0.7145   -1.2375    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    0.0000   -0.8250    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    0.0000   -0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
  1  2  2  0  0  0  0
  2  3  1  0  0  0  0
  3  4  2  0  0  0  0
  4  5  1  0  0  0  0
  5  6  2  0  0  0  0
  6  1  1  0  0  0  0
M  END
$$$$

  Mrv2311 02262516212D          

  3  2  0  0  0  0            999 V2000
    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    0.8250    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    1.2375    0.8250    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0
  1  2  1  0  0  0  0
  2  3  1  0  0  0  0
M  END
$$$$
`;

    const blob = new Blob([sdfTemplate.trim()], { type: "chemical/x-mdl-sdfile" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "batch-template.sdf";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCSV = () => {
    if (!statusData?.results) return;

    const csv = [
      "identifier,type,status,iupac_name,molecular_formula,monoisotopic_mass,error",
      ...statusData.results.map((r) =>
        `${r.identifier || ""},${r.type || ""},${r.success ? "success" : "failed"},${r.iupac_name || ""},${r.molecular_formula || ""},${r.monoisotopic_mass || ""},${r.error || ""}`
      ),
    ].join("\n");

    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `batch-results-${batchJobId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportJSON = () => {
    if (!statusData?.results) return;

    const json = JSON.stringify(statusData.results, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `batch-results-${batchJobId}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportXLSX = async () => {
    if (!statusData?.results) return;

    // Dynamically import XLSX only when exporting
    const XLSX = await import('xlsx');

    const exportData = statusData.results.map((r) => ({
      identifier: r.identifier || "",
      type: r.type || "",
      status: r.success ? "success" : "failed",
      iupac_name: r.iupac_name || "",
      molecular_formula: r.molecular_formula || "",
      monoisotopic_mass: r.monoisotopic_mass || "",
      error: r.error || ""
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Results");
    XLSX.writeFile(workbook, `batch-results-${batchJobId}.xlsx`);
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "completed":
        return "default";
      case "processing":
        return "secondary";
      case "failed":
        return "destructive";
      case "cancelled":
        return "outline";
      default:
        return "secondary";
    }
  };

  const progressPercentage = statusData
    ? (statusData.processed_compounds / statusData.total_compounds) * 100
    : 0;

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-foreground mb-2" data-testid="text-page-title">
          Batch Processing
        </h1>
        <p className="text-muted-foreground">
          Upload a CSV or SDF file to process multiple compounds at once
        </p>
      </div>

      {!batchJobId && (
        <Card className="mb-6">
          <CardHeader>
            <CardTitle>Upload CSV or SDF File</CardTitle>
            <CardDescription>
              Select a CSV or SDF file containing compound identifiers to process
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div
              className={`border-2 border-dashed rounded-lg p-8 text-center transition-colors ${
                isDragging
                  ? "border-primary bg-accent"
                  : "border-border hover-elevate"
              }`}
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              data-testid="dropzone-upload"
            >
              <Upload className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
              {selectedFile ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium" data-testid="text-selected-file">
                    {selectedFile.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {(selectedFile.size / 1024).toFixed(2)} KB
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedFile(null)}
                    data-testid="button-clear-file"
                  >
                    Clear
                  </Button>
                </div>
              ) : (
                <div>
                  <p className="text-sm text-muted-foreground mb-2">
                    Drag and drop your CSV or SDF file here, or click to browse
                  </p>
                  <input
                    type="file"
                    accept=".csv,.sdf,.mol"
                    onChange={handleFileSelect}
                    className="hidden"
                    id="file-upload"
                    data-testid="input-batch-file"
                  />
                  <label htmlFor="file-upload">
                    <Button variant="secondary" asChild>
                      <span>Select File</span>
                    </Button>
                  </label>
                </div>
              )}
            </div>

            <div className="bg-muted p-4 rounded-lg space-y-4">
              <div>
                <h3 className="text-sm font-semibold mb-2 flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  File Format Instructions
                </h3>
                
                <div className="mb-3">
                  <p className="text-xs font-medium text-foreground mb-1">CSV Format:</p>
                  <p className="text-xs text-muted-foreground mb-1">
                    Your CSV file must contain two columns: <code className="bg-background px-1 rounded">identifier</code> and <code className="bg-background px-1 rounded">type</code>
                  </p>
                  <ul className="text-xs text-muted-foreground space-y-1 ml-3">
                    <li>• <strong>identifier:</strong> compound name, CAS number, SMILES, InChI, or molecular formula</li>
                    <li>• <strong>type:</strong> one of "name", "cas", "smiles", "inchi", or "formula"</li>
                  </ul>
                </div>

                <div className="mb-3">
                  <p className="text-xs font-medium text-foreground mb-1">SDF Format:</p>
                  <p className="text-xs text-muted-foreground">
                    SDF files contain molecular structures in MOL format, with each molecule separated by <code className="bg-background px-1 rounded">$$$$</code> delimiter.
                  </p>
                </div>
              </div>

              <div className="flex gap-2 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadTemplate}
                  data-testid="link-download-csv-template"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Download CSV Template
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadSdfTemplate}
                  data-testid="link-download-sdf-template"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Download SDF Template
                </Button>
              </div>
            </div>

            <div className="flex gap-3">
              <Button
                onClick={handleUpload}
                disabled={!selectedFile || uploadMutation.isPending}
                className="flex-1"
                data-testid="button-upload"
              >
                {uploadMutation.isPending ? "Uploading..." : "Start Batch Processing"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {batchJobId && statusData && statusData.status !== "completed" && (
        <Card className="mb-6">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Processing Status</CardTitle>
                <CardDescription>
                  Batch Job #{batchJobId}
                </CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={getStatusBadgeVariant(statusData.status)} data-testid="badge-status">
                  {statusData.status.charAt(0).toUpperCase() + statusData.status.slice(1)}
                </Badge>
                {statusData.status === "processing" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleCancel}
                    disabled={cancelMutation.isPending}
                    data-testid="button-cancel-batch"
                  >
                    <X className="w-4 h-4 mr-2" />
                    {cancelMutation.isPending ? "Cancelling..." : "Cancel"}
                  </Button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-2">
                <span className="text-muted-foreground">Progress</span>
                <span className="font-medium" data-testid="text-progress">
                  {statusData.processed_compounds} / {statusData.total_compounds} compounds
                </span>
              </div>
              <Progress value={progressPercentage} data-testid="progress-bar" />
            </div>

            {statusData.status === "processing" && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <div className="w-2 h-2 bg-primary rounded-full animate-pulse" />
                Processing compound {statusData.processed_compounds + 1} of {statusData.total_compounds}...
              </div>
            )}

            {statusData.error && (
              <div className="flex items-start gap-2 p-3 bg-destructive/10 border border-destructive/20 rounded-md">
                <AlertCircle className="w-4 h-4 text-destructive mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-destructive">Error</p>
                  <p className="text-xs text-destructive/80">{statusData.error}</p>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {batchJobId && statusData && statusData.status === "completed" && statusData.results && (
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Batch Results</CardTitle>
                <CardDescription>
                  Completed processing {statusData.total_compounds} compounds
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportCSV}
                  data-testid="button-export-csv"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Export CSV
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportXLSX}
                  data-testid="button-export-xlsx"
                >
                  <FileSpreadsheet className="w-4 h-4 mr-2" />
                  Export Excel
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleExportJSON}
                  data-testid="button-export-json"
                >
                  <Download className="w-4 h-4 mr-2" />
                  Export JSON
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleReset}
                  data-testid="button-new-batch"
                >
                  New Batch
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="border rounded-lg overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-16">#</TableHead>
                    <TableHead>Identifier</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>IUPAC Name</TableHead>
                    <TableHead>Formula</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {statusData.results.map((result, index) => (
                    <TableRow key={index} data-testid={`row-result-${index}`}>
                      <TableCell className="font-mono text-sm">{index + 1}</TableCell>
                      <TableCell className="font-mono text-sm">
                        {result.identifier || "N/A"}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{result.type || "N/A"}</Badge>
                      </TableCell>
                      <TableCell>
                        {result.success ? (
                          <div className="flex items-center gap-2 text-green-600">
                            <CheckCircle2 className="w-4 h-4" />
                            <span className="text-sm">Success</span>
                          </div>
                        ) : (
                          <Tooltip>
                            <TooltipTrigger>
                              <div className="flex items-center gap-2 text-destructive">
                                <XCircle className="w-4 h-4" />
                                <span className="text-sm">Failed</span>
                              </div>
                            </TooltipTrigger>
                            <TooltipContent>
                              <p className="text-xs max-w-xs">
                                {result.error || "Unknown error"}
                              </p>
                            </TooltipContent>
                          </Tooltip>
                        )}
                      </TableCell>
                      <TableCell className="text-sm">
                        {result.iupac_name || "-"}
                      </TableCell>
                      <TableCell className="font-mono text-sm">
                        {result.molecular_formula || "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        {result.success && result.compound_id && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              window.location.href = `/analysis?compound=${result.compound_id}`;
                            }}
                            data-testid={`button-view-details-${index}`}
                          >
                            <Eye className="w-4 h-4 mr-2" />
                            View
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
              <div>
                Total: {statusData.results.length} compounds |{" "}
                Successful: {statusData.results.filter((r) => r.success).length} |{" "}
                Failed: {statusData.results.filter((r) => !r.success).length}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {!batchJobId && !selectedFile && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Upload className="w-16 h-16 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No batch processing in progress</h3>
            <p className="text-sm text-muted-foreground text-center max-w-md">
              Upload a CSV file to begin batch processing of multiple compounds
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
