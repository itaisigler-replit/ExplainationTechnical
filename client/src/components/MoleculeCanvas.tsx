import { useState, useEffect, forwardRef, useImperativeHandle, useRef } from "react";
import { Loader2 } from "lucide-react";

// TypeScript declaration for global RDKit loaded from CDN
declare global {
  interface Window {
    initRDKitModule: () => Promise<any>;
  }
}

interface MoleculeCanvasProps {
  smiles: string | null;
  isLoading: boolean;
  error: string | null;
  transparentBackground: boolean;
  zoomLevel: number;
  onParseError?: (error: Error) => void;
}

export interface MoleculeCanvasRef {
  exportToPNG: () => void;
  getSVGElement: () => SVGSVGElement | null;
}

export const MoleculeCanvas = forwardRef<MoleculeCanvasRef, MoleculeCanvasProps>(
  ({ smiles, isLoading, error, transparentBackground, zoomLevel, onParseError }, ref) => {
    const [rdkit, setRdkit] = useState<any>(null);
    const [svg, setSvg] = useState<string>("");
    const [rdkitError, setRdkitError] = useState<string | null>(null);
    const svgContainerRef = useRef<HTMLDivElement | null>(null);

    // Initialize RDKit module once on mount (loaded from CDN)
    useEffect(() => {
      const loadRDKit = async () => {
        try {
          if (!window.initRDKitModule) {
            throw new Error("RDKit not loaded from CDN");
          }
          const RDKit = await window.initRDKitModule();
          console.log("RDKit loaded successfully, version:", RDKit.version());
          setRdkit(RDKit);
        } catch (err) {
          const errorMsg = err instanceof Error ? err.message : "Failed to load RDKit";
          console.error("RDKit initialization error:", err);
          setRdkitError(errorMsg);
        }
      };

      // Wait a moment for CDN script to load
      const timeout = setTimeout(loadRDKit, 100);
      return () => clearTimeout(timeout);
    }, []);

    // Render molecule when SMILES changes
    useEffect(() => {
      if (!rdkit || !smiles) {
        setSvg("");
        return;
      }

      try {
        const mol = rdkit.get_mol(smiles);
        
        if (!mol || !mol.is_valid()) {
          const err = new Error(`Invalid SMILES structure: ${smiles}`);
          console.error(err.message);
          if (onParseError) {
            onParseError(err);
          }
          mol?.delete();
          return;
        }

        // Generate SVG with custom drawing options
        const drawingOptions = JSON.stringify({
          width: 800,
          height: 600,
          bondLineWidth: 2,
          addStereoAnnotation: true,
          addAtomIndices: false,
          explicitMethyl: false,
        });

        const svgString = mol.get_svg_with_highlights(drawingOptions);
        setSvg(svgString);
        
        // Clean up molecule object (important for memory management)
        mol.delete();
      } catch (err) {
        const error = err instanceof Error ? err : new Error("Failed to render molecule");
        console.error("Molecule rendering error:", error);
        if (onParseError) {
          onParseError(error);
        }
      }
    }, [rdkit, smiles, onParseError]);

    // Expose PNG export function and SVG element getter via ref
    useImperativeHandle(ref, () => ({
      exportToPNG: () => {
        if (!svg) {
          console.warn("No molecule to export");
          return;
        }

        try {
          // Create a canvas and draw the SVG to it
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          
          if (!ctx) {
            console.error("Failed to get canvas context");
            return;
          }

          canvas.width = 800;
          canvas.height = 600;

          // Set background color
          if (!transparentBackground) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }

          // Convert SVG to image
          const img = new Image();
          const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
          const url = URL.createObjectURL(svgBlob);

          img.onload = () => {
            ctx.drawImage(img, 0, 0);
            URL.revokeObjectURL(url);

            // Download as PNG
            canvas.toBlob((blob) => {
              if (blob) {
                const link = document.createElement("a");
                link.download = `molecule-${Date.now()}.png`;
                link.href = URL.createObjectURL(blob);
                link.click();
                URL.revokeObjectURL(link.href);
              }
            }, "image/png");
          };

          img.onerror = () => {
            console.error("Failed to load SVG image");
            URL.revokeObjectURL(url);
          };

          img.src = url;
        } catch (err) {
          console.error("PNG export error:", err);
        }
      },
      getSVGElement: () => {
        if (!svgContainerRef.current) {
          return null;
        }
        return svgContainerRef.current.querySelector("svg");
      },
    }));

    // Show RDKit loading error
    if (rdkitError) {
      return (
        <div className="relative w-full max-w-6xl mx-auto">
          <div className="border-2 border-border rounded-xl bg-white shadow-md p-8">
            <div className="flex items-center justify-center h-[600px]">
              <div className="bg-destructive/10 border-l-4 border-destructive rounded-md p-6 max-w-md">
                <h3 className="font-semibold text-destructive mb-2">
                  Renderer Error
                </h3>
                <p className="text-sm text-destructive/90">
                  Failed to initialize molecular renderer: {rdkitError}
                </p>
              </div>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative w-full max-w-6xl mx-auto">
        <div className="border-2 border-border rounded-xl bg-white shadow-md p-8">
          {/* Loading overlay */}
          {isLoading && (
            <div
              className="absolute inset-0 bg-background/80 backdrop-blur-sm flex flex-col items-center justify-center gap-4 rounded-xl z-10"
              data-testid="loading-overlay"
            >
              <Loader2 className="w-12 h-12 animate-spin text-primary" />
              <p className="text-sm font-medium text-muted-foreground">
                Converting IUPAC name to structure...
              </p>
            </div>
          )}

          {/* Error display */}
          {error && !isLoading && (
            <div
              className="absolute inset-0 flex items-center justify-center p-8 rounded-xl"
              data-testid="error-display"
            >
              <div className="bg-destructive/10 border-l-4 border-destructive rounded-md p-6 max-w-md">
                <h3 className="font-semibold text-destructive mb-2">
                  Conversion Error
                </h3>
                <p className="text-sm text-destructive/90">{error}</p>
              </div>
            </div>
          )}

          {/* Empty state */}
          {!smiles && !isLoading && !error && !rdkit && (
            <div
              className="flex items-center justify-center h-[600px]"
              data-testid="empty-state"
            >
              <div className="text-center max-w-md px-6">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Loader2 className="w-8 h-8 text-primary animate-spin" />
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  Loading molecular renderer...
                </h3>
                <p className="text-sm text-muted-foreground">
                  Initializing RDKit.js WebAssembly module
                </p>
              </div>
            </div>
          )}

          {/* Ready state (no molecule drawn yet) */}
          {!smiles && !isLoading && !error && rdkit && (
            <div
              className="flex items-center justify-center h-[600px]"
              data-testid="empty-state"
            >
              <div className="text-center max-w-md px-6">
                <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg
                    className="w-8 h-8 text-primary"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"
                    />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  Ready to visualize molecules
                </h3>
                <p className="text-sm text-muted-foreground">
                  Enter an IUPAC name above or select an example molecule to see
                  its structure
                </p>
              </div>
            </div>
          )}

          {/* SVG molecule display */}
          {svg && !isLoading && !error && (
            <div
              ref={svgContainerRef}
              className="w-full flex items-center justify-center transition-all duration-200"
              style={{ 
                transform: `scale(${zoomLevel})`,
                transformOrigin: 'center center'
              }}
              data-testid="molecule-display"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          )}
        </div>
      </div>
    );
  }
);

MoleculeCanvas.displayName = "MoleculeCanvas";
