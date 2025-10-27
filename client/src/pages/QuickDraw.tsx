import { useState, useRef } from "react";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { MoleculeCanvas, type MoleculeCanvasRef } from "@/components/MoleculeCanvas";
import { MoleculeInfo } from "@/components/MoleculeInfo";
import { ControlPanel } from "@/components/ControlPanel";
import { EXAMPLE_MOLECULES, type IupacConversionResponse } from "@shared/types";
import { apiRequest } from "@/lib/queryClient";
import { Eraser, Sparkles } from "lucide-react";

export default function QuickDraw() {
  const [iupacName, setIupacName] = useState("");
  const [currentMolecule, setCurrentMolecule] = useState<IupacConversionResponse | null>(null);
  const [transparentBackground, setTransparentBackground] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1.0);
  const canvasRef = useRef<MoleculeCanvasRef>(null);
  const { toast } = useToast();

  const convertMutation = useMutation({
    mutationFn: async (name: string) => {
      const response = await apiRequest<IupacConversionResponse>(
        "POST",
        "/api/convert-iupac",
        { iupacName: name }
      );
      return response;
    },
    onSuccess: (data) => {
      setCurrentMolecule(data);
      setZoomLevel(1.0);
      
      if (data.success && data.smiles) {
        toast({
          title: "Structure generated",
          description: `Successfully converted "${data.iupacName}" to molecular structure.`,
        });
      } else {
        toast({
          title: "Conversion failed",
          description: data.error || "Unable to convert IUPAC name to structure.",
          variant: "destructive",
        });
      }
    },
    onError: (error: Error) => {
      setCurrentMolecule(null);
      toast({
        title: "Error",
        description: error.message || "An unexpected error occurred.",
        variant: "destructive",
      });
    },
  });

  const handleDrawStructure = () => {
    if (!iupacName.trim()) {
      toast({
        title: "Input required",
        description: "Please enter an IUPAC name.",
        variant: "destructive",
      });
      return;
    }
    convertMutation.mutate(iupacName);
  };

  const handleClear = () => {
    setIupacName("");
    setCurrentMolecule(null);
    setZoomLevel(1.0);
  };

  const handleExampleSelect = (value: string) => {
    if (value) {
      setIupacName(value);
    }
  };

  const handleZoomIn = () => {
    setZoomLevel((prev) => Math.min(prev + 0.2, 3.0));
  };

  const handleZoomOut = () => {
    setZoomLevel((prev) => Math.max(prev - 0.2, 0.4));
  };

  const handleResetZoom = () => {
    setZoomLevel(1.0);
  };

  const handleExport = () => {
    canvasRef.current?.exportToPNG();
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !convertMutation.isPending) {
      handleDrawStructure();
    }
  };

  return (
    <div className="bg-background" data-testid="page-quick-draw">
      <div className="border-b border-border bg-card/50 backdrop-blur-sm">
        <div className="container mx-auto px-4 py-6">
          <div className="max-w-6xl mx-auto">
            <h1 className="text-4xl font-bold text-foreground mb-2">
              IUPAC to Molecular Structure
            </h1>
            <p className="text-muted-foreground">
              Convert chemical nomenclature to visual molecular drawings
            </p>
          </div>
        </div>
      </div>

      <main className="container mx-auto px-4 py-12">
        <div className="max-w-6xl mx-auto space-y-8">
          <div className="bg-card border border-border rounded-lg p-6 shadow-sm">
            <div className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="quickdraw-iupac-input" className="text-sm font-medium uppercase tracking-wide">
                  IUPAC Chemical Name
                </Label>
                <Input
                  id="quickdraw-iupac-input"
                  type="text"
                  placeholder="e.g., 2-methylpropane"
                  value={iupacName}
                  onChange={(e) => setIupacName(e.target.value)}
                  onKeyPress={handleKeyPress}
                  className="h-12 text-base"
                  maxLength={500}
                  data-testid="input-quickdraw-iupac-name"
                />
              </div>

              <div className="flex flex-col sm:flex-row gap-4">
                <div className="flex-1">
                  <Label htmlFor="quickdraw-examples-select" className="text-sm font-medium mb-2 block">
                    Or select an example
                  </Label>
                  <Select onValueChange={handleExampleSelect}>
                    <SelectTrigger id="quickdraw-examples-select" className="h-12" data-testid="select-quickdraw-examples">
                      <SelectValue placeholder="Choose a molecule..." />
                    </SelectTrigger>
                    <SelectContent>
                      {EXAMPLE_MOLECULES.map((molecule) => (
                        <SelectItem key={molecule.value} value={molecule.value}>
                          {molecule.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="flex gap-3 sm:items-end">
                  <Button
                    onClick={handleDrawStructure}
                    disabled={convertMutation.isPending || !iupacName.trim()}
                    size="default"
                    className="h-12 px-8 gap-2"
                    data-testid="button-quickdraw-draw-structure"
                  >
                    <Sparkles className="w-4 h-4" />
                    Draw Structure
                  </Button>
                  <Button
                    onClick={handleClear}
                    variant="outline"
                    size="default"
                    className="h-12 px-6 gap-2"
                    data-testid="button-quickdraw-clear"
                  >
                    <Eraser className="w-4 h-4" />
                    Clear
                  </Button>
                </div>
              </div>

              {convertMutation.isPending && (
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
            </div>
          </div>

          <MoleculeCanvas
            ref={canvasRef}
            smiles={currentMolecule?.smiles || null}
            isLoading={convertMutation.isPending}
            error={currentMolecule?.success === false ? currentMolecule.error || null : null}
            transparentBackground={transparentBackground}
            zoomLevel={zoomLevel}
            onParseError={(err) => {
              toast({
                title: "Rendering Error",
                description: `Failed to render molecular structure: ${err.message}`,
                variant: "destructive",
              });
            }}
          />

          <MoleculeInfo
            iupacName={currentMolecule?.iupacName}
            smiles={currentMolecule?.smiles}
            molecularFormula={currentMolecule?.molecularFormula}
            molecularWeight={currentMolecule?.molecularWeight}
          />

          <ControlPanel
            onExport={handleExport}
            onZoomIn={handleZoomIn}
            onZoomOut={handleZoomOut}
            onResetZoom={handleResetZoom}
            transparentBackground={transparentBackground}
            onTransparentBackgroundChange={setTransparentBackground}
            hasStructure={!!currentMolecule?.smiles}
          />
        </div>
      </main>

      <footer className="border-t border-border mt-20">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-6xl mx-auto text-center text-sm text-muted-foreground">
            <p>
              Powered by RDKit.js and NIH NCI/CADD Chemical Identifier Resolver
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
