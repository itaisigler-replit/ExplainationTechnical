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

export interface PNGExportOptions {
  dpi?: number;
  transparentBackground?: boolean;
  includeTitleBlock?: boolean;
  compoundName?: string;
  molecularFormula?: string;
}

export interface MoleculeCanvasRef {
  exportToPNG: (options?: PNGExportOptions) => void;
  getSVGElement: () => SVGSVGElement | null;
  initializeRDKit: () => Promise<void>;
}

export const MoleculeCanvas = forwardRef<MoleculeCanvasRef, MoleculeCanvasProps>(
  ({ smiles, isLoading, error, transparentBackground, zoomLevel, onParseError }, ref) => {
    const [rdkit, setRdkit] = useState<any>(null);
    const [svg, setSvg] = useState<string>("");
    const [rdkitError, setRdkitError] = useState<string | null>(null);
    const [isInitializing, setIsInitializing] = useState(false);
    const svgContainerRef = useRef<HTMLDivElement | null>(null);
    const initPromiseRef = useRef<Promise<void> | null>(null);

    // Centralized RDKit initialization function
    const loadRDKit = async () => {
      // If already loaded or currently loading, don't load again
      if (rdkit || isInitializing || initPromiseRef.current) {
        return initPromiseRef.current || Promise.resolve();
      }

      setIsInitializing(true);
      
      const promise = (async () => {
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
        } finally {
          setIsInitializing(false);
          initPromiseRef.current = null;
        }
      })();

      initPromiseRef.current = promise;
      return promise;
    };

    // Initialize RDKit module once on mount (loaded from CDN)
    useEffect(() => {
      // Wait a moment for CDN script to load, then initialize
      const timeout = setTimeout(() => {
        loadRDKit();
      }, 100);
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

    // Expose PNG export function, SVG element getter, and RDKit initializer via ref
    useImperativeHandle(ref, () => ({
      initializeRDKit: () => {
        // Trigger RDKit initialization (idempotent - safe to call multiple times)
        return loadRDKit();
      },
      exportToPNG: (options: PNGExportOptions = {}) => {
        if (!svg) {
          console.warn("No molecule to export");
          return;
        }

        try {
          // Default options
          const {
            dpi = 300,
            transparentBackground: useTransparentBg = false,
            includeTitleBlock = false,
            compoundName = "",
            molecularFormula = "",
          } = options;

          // Calculate scale factor for DPI (96 is standard screen DPI)
          const scaleFactor = dpi / 96;
          
          // Base dimensions
          const baseWidth = 800;
          const baseHeight = 600;
          const titleBlockHeight = includeTitleBlock ? 80 : 0;
          
          // Scaled dimensions
          const canvasWidth = Math.round(baseWidth * scaleFactor);
          const canvasHeight = Math.round((baseHeight + titleBlockHeight) * scaleFactor);

          // Create a canvas and draw the SVG to it
          const canvas = document.createElement("canvas");
          const ctx = canvas.getContext("2d");
          
          if (!ctx) {
            console.error("Failed to get canvas context");
            return;
          }

          canvas.width = canvasWidth;
          canvas.height = canvasHeight;

          // Set background color
          if (!useTransparentBg) {
            ctx.fillStyle = "#ffffff";
            ctx.fillRect(0, 0, canvasWidth, canvasHeight);
          }

          // Convert SVG to image
          const img = new Image();
          const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
          const url = URL.createObjectURL(svgBlob);

          img.onload = () => {
            // Draw molecule SVG with scaling
            const moleculeY = includeTitleBlock ? titleBlockHeight * scaleFactor : 0;
            ctx.drawImage(
              img, 
              0, 
              moleculeY, 
              baseWidth * scaleFactor, 
              baseHeight * scaleFactor
            );
            URL.revokeObjectURL(url);

            // Draw title block if requested
            if (includeTitleBlock && (compoundName || molecularFormula)) {
              ctx.save();
              
              // Title block background
              if (!useTransparentBg) {
                ctx.fillStyle = "#f8f9fa";
                ctx.fillRect(0, 0, canvasWidth, titleBlockHeight * scaleFactor);
              }
              
              // Border line
              ctx.strokeStyle = "#dee2e6";
              ctx.lineWidth = 2 * scaleFactor;
              ctx.beginPath();
              ctx.moveTo(0, titleBlockHeight * scaleFactor);
              ctx.lineTo(canvasWidth, titleBlockHeight * scaleFactor);
              ctx.stroke();

              // Title text
              const fontSize = 16 * scaleFactor;
              const smallFontSize = 12 * scaleFactor;
              const padding = 12 * scaleFactor;
              
              ctx.fillStyle = "#212529";
              ctx.textBaseline = "top";

              if (compoundName) {
                ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
                ctx.fillText(compoundName, padding, padding);
              }

              if (molecularFormula) {
                ctx.font = `400 ${smallFontSize}px "JetBrains Mono", "Courier New", monospace`;
                ctx.fillStyle = "#6c757d";
                const formulaY = compoundName ? padding + fontSize + (4 * scaleFactor) : padding;
                ctx.fillText(molecularFormula, padding, formulaY);
              }

              ctx.restore();
            }

            // Download as PNG
            canvas.toBlob((blob) => {
              if (blob) {
                const link = document.createElement("a");
                const filename = compoundName 
                  ? `${compoundName.replace(/[^a-zA-Z0-9]/g, "-")}-${dpi}dpi.png`
                  : `molecule-${dpi}dpi-${Date.now()}.png`;
                link.download = filename;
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
