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
  annotateFragments?: boolean;
  fragments?: Array<{
    mz: number;
    formula: string;
    name: string;
    intensity?: string;
  }>;
  includeSummaryTable?: boolean;
  summaryData?: {
    molecularFormula: string;
    monoisotopicMass: number;
    averageMolecularWeight: number;
    esiPositiveFragments: Array<{
      name: string;
      mz: number;
      formula: string;
      intensity: string;
    }>;
    esiNegativeFragments: Array<{
      name: string;
      mz: number;
      formula: string;
      intensity: string;
    }>;
    adducts: Array<{
      name: string;
      mz: number;
      formula: string;
    }>;
  };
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
            annotateFragments = false,
            fragments = [],
            includeSummaryTable = false,
            summaryData,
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

            // Draw fragment annotations if requested
            if (annotateFragments && fragments && fragments.length > 0) {
              ctx.save();

              // Select top 5-8 most important fragments (prioritize high intensity)
              const sortedFragments = [...fragments].sort((a, b) => {
                const intensityOrder = { high: 3, medium: 2, low: 1 };
                const aIntensity = intensityOrder[a.intensity as keyof typeof intensityOrder] || 0;
                const bIntensity = intensityOrder[b.intensity as keyof typeof intensityOrder] || 0;
                return bIntensity - aIntensity;
              });
              const topFragments = sortedFragments.slice(0, 8);

              // Configure annotation styling
              const annotationFontSize = 11 * scaleFactor;
              const annotationPadding = 4 * scaleFactor;
              const annotationLineHeight = annotationFontSize + (annotationPadding * 2);
              const annotationSpacing = 6 * scaleFactor;

              ctx.font = `500 ${annotationFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
              ctx.textBaseline = "top";

              // Position annotations around the structure
              // Start from top-right area and work down
              const startX = (baseWidth * scaleFactor) - (200 * scaleFactor);
              let startY = (includeTitleBlock ? titleBlockHeight * scaleFactor : 0) + (40 * scaleFactor);

              topFragments.forEach((fragment, index) => {
                const label = `m/z: ${fragment.mz.toFixed(2)} ${fragment.name}`;
                
                // Measure text for background sizing
                const textMetrics = ctx.measureText(label);
                const textWidth = textMetrics.width;
                const boxWidth = textWidth + (annotationPadding * 2);
                const boxHeight = annotationLineHeight;
                
                // Calculate position (alternate between right and left sides)
                let x: number;
                if (index % 2 === 0) {
                  // Right side
                  x = startX;
                } else {
                  // Left side
                  x = 20 * scaleFactor;
                }
                
                const y = startY + (Math.floor(index / 2) * (boxHeight + annotationSpacing));

                // Draw semi-transparent background
                ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
                ctx.strokeStyle = "#dee2e6";
                ctx.lineWidth = 1 * scaleFactor;
                
                const cornerRadius = 4 * scaleFactor;
                ctx.beginPath();
                ctx.roundRect(x, y, boxWidth, boxHeight, cornerRadius);
                ctx.fill();
                ctx.stroke();

                // Draw text
                ctx.fillStyle = "#212529";
                ctx.fillText(label, x + annotationPadding, y + annotationPadding);
              });

              ctx.restore();
            }

            // Draw summary table if requested
            if (includeSummaryTable && summaryData) {
              ctx.save();

              // Table positioning and sizing
              const tableWidth = 280 * scaleFactor;
              const tableX = canvasWidth - tableWidth - (20 * scaleFactor);
              const tableY = canvasHeight - (380 * scaleFactor);
              const cellPadding = 6 * scaleFactor;
              const rowHeight = 20 * scaleFactor;
              const headerFontSize = 11 * scaleFactor;
              const labelFontSize = 9 * scaleFactor;
              const valueFontSize = 9 * scaleFactor;

              // Semi-transparent white background
              ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
              ctx.strokeStyle = "#dee2e6";
              ctx.lineWidth = 1.5 * scaleFactor;
              const cornerRadius = 6 * scaleFactor;
              
              // Calculate table height dynamically
              const massRowsCount = 3; // Formula, Monoisotopic Mass, Avg Molecular Weight
              const esiPosCount = Math.min(summaryData.esiPositiveFragments.length, 4);
              const esiNegCount = Math.min(summaryData.esiNegativeFragments.length, 4);
              const adductsCount = Math.min(summaryData.adducts.length, 3);
              const headerRows = 1;
              const sectionHeaderRows = (esiPosCount > 0 ? 1 : 0) + (esiNegCount > 0 ? 1 : 0) + (adductsCount > 0 ? 1 : 0);
              const totalRows = headerRows + massRowsCount + sectionHeaderRows + esiPosCount + esiNegCount + adductsCount;
              const tableHeight = (totalRows + 1) * rowHeight;

              // Draw table background and border
              ctx.beginPath();
              ctx.roundRect(tableX, tableY, tableWidth, tableHeight, cornerRadius);
              ctx.fill();
              ctx.stroke();

              // Table header
              ctx.fillStyle = "#f8f9fa";
              ctx.beginPath();
              ctx.moveTo(tableX + cornerRadius, tableY);
              ctx.arcTo(tableX + tableWidth, tableY, tableX + tableWidth, tableY + rowHeight, cornerRadius);
              ctx.lineTo(tableX + tableWidth, tableY + rowHeight);
              ctx.lineTo(tableX, tableY + rowHeight);
              ctx.arcTo(tableX, tableY, tableX + cornerRadius, tableY, cornerRadius);
              ctx.closePath();
              ctx.fill();

              ctx.fillStyle = "#212529";
              ctx.font = `600 ${headerFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
              ctx.textBaseline = "middle";
              ctx.fillText("Summary", tableX + cellPadding, tableY + (rowHeight / 2));

              let currentY = tableY + rowHeight;

              // Helper function to draw a data row
              const drawDataRow = (label: string, value: string, isMonospace: boolean = true) => {
                ctx.fillStyle = "#495057";
                ctx.font = `500 ${labelFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
                ctx.textBaseline = "middle";
                ctx.fillText(label, tableX + cellPadding, currentY + (rowHeight / 2));

                ctx.fillStyle = "#212529";
                if (isMonospace) {
                  ctx.font = `500 ${valueFontSize}px "JetBrains Mono", "Courier New", monospace`;
                } else {
                  ctx.font = `500 ${valueFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
                }
                ctx.textAlign = "right";
                ctx.fillText(value, tableX + tableWidth - cellPadding, currentY + (rowHeight / 2));
                ctx.textAlign = "left";

                currentY += rowHeight;
              };

              // Helper function to draw section header
              const drawSectionHeader = (title: string) => {
                ctx.fillStyle = "#e9ecef";
                ctx.fillRect(tableX, currentY, tableWidth, rowHeight);
                
                ctx.fillStyle = "#495057";
                ctx.font = `600 ${labelFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
                ctx.textBaseline = "middle";
                ctx.fillText(title, tableX + cellPadding, currentY + (rowHeight / 2));

                currentY += rowHeight;
              };

              // Mass data section
              drawDataRow("Formula:", summaryData.molecularFormula, false);
              drawDataRow("Monoisotopic:", `${summaryData.monoisotopicMass.toFixed(4)} Da`, true);
              drawDataRow("Avg Mol Wt:", `${summaryData.averageMolecularWeight.toFixed(4)} Da`, true);

              // ESI+ Fragments section
              if (esiPosCount > 0) {
                drawSectionHeader("ESI+ Fragments");
                summaryData.esiPositiveFragments.slice(0, 4).forEach((fragment) => {
                  drawDataRow(`${fragment.name}:`, `${fragment.mz.toFixed(2)}`, true);
                });
              }

              // ESI- Fragments section
              if (esiNegCount > 0) {
                drawSectionHeader("ESI- Fragments");
                summaryData.esiNegativeFragments.slice(0, 4).forEach((fragment) => {
                  drawDataRow(`${fragment.name}:`, `${fragment.mz.toFixed(2)}`, true);
                });
              }

              // Adducts section
              if (adductsCount > 0) {
                drawSectionHeader("Adducts");
                summaryData.adducts.slice(0, 3).forEach((adduct) => {
                  drawDataRow(`${adduct.name}:`, `${adduct.mz.toFixed(2)}`, true);
                });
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
