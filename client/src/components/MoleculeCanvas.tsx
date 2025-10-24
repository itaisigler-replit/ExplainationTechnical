import { useEffect, useRef, forwardRef, useImperativeHandle } from "react";
import SmilesDrawer from "smiles-drawer";
import { Loader2 } from "lucide-react";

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
}

export const MoleculeCanvas = forwardRef<MoleculeCanvasRef, MoleculeCanvasProps>(
  ({ smiles, isLoading, error, transparentBackground, zoomLevel, onParseError }, ref) => {
    const svgRef = useRef<HTMLDivElement>(null);
    const drawerRef = useRef<any>(null);

    useEffect(() => {
      if (!drawerRef.current) {
        const options = {
          width: 800,
          height: 600,
          bondThickness: 0.6,
          bondLength: 15,
          fontSizeLarge: 5,
          fontSizeSmall: 3,
          padding: 20.0,
          atomVisualization: "default",
          explicitHydrogens: false,
          compactDrawing: true,
          themes: {
            light: {
              C: "#222",
              O: "#e74c3c",
              N: "#3498db",
              F: "#27ae60",
              CL: "#16a085",
              BR: "#d35400",
              I: "#8e44ad",
              P: "#d35400",
              S: "#f1c40f",
              B: "#e67e22",
              SI: "#e67e22",
              H: "#222",
              BACKGROUND: "#fff"
            },
          },
        };
        drawerRef.current = new SmilesDrawer.SvgDrawer(options);
      }
    }, []);

    useEffect(() => {
      const svg = svgRef.current;
      const drawer = drawerRef.current;
      
      if (!smiles || !svg || !drawer) {
        return;
      }

      try {
        SmilesDrawer.parse(
          smiles,
          (tree: any) => {
            const currentSvg = svgRef.current;
            const currentDrawer = drawerRef.current;
            
            if (!currentDrawer || !currentSvg) {
              return;
            }
            
            try {
              // Clear previous content
              currentSvg.innerHTML = '';
              // Draw to the container div - SvgDrawer will create SVG inside it
              currentDrawer.draw(tree, "molecule-svg", "light", false);
            } catch (drawError) {
              console.error("Failed to render molecular structure:", drawError);
              if (onParseError && drawError instanceof Error) {
                onParseError(drawError);
              }
            }
          },
          (err: Error) => {
            console.error("Failed to parse SMILES string:", err);
            if (onParseError) {
              onParseError(err);
            }
          }
        );
      } catch (err) {
        console.error("Unexpected error during molecule rendering:", err);
        if (onParseError && err instanceof Error) {
          onParseError(err);
        }
      }
    }, [smiles, onParseError]);

    useImperativeHandle(ref, () => ({
      exportToPNG: () => {
        const svgElement = svgRef.current?.querySelector('svg');
        if (svgElement) {
          // Convert SVG to canvas for PNG export
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          const svgData = new XMLSerializer().serializeToString(svgElement);
          const img = new Image();
          
          canvas.width = 800;
          canvas.height = 600;
          
          img.onload = () => {
            ctx?.drawImage(img, 0, 0);
            const link = document.createElement("a");
            link.download = `molecule-${Date.now()}.png`;
            link.href = canvas.toDataURL("image/png");
            link.click();
          };
          
          img.src = 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svgData)));
        }
      },
    }));

    return (
      <div className="relative w-full max-w-6xl mx-auto">
        <div className="border-2 border-border rounded-xl bg-white shadow-md p-8">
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

          {!smiles && !isLoading && !error && (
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

          <div
            id="molecule-svg"
            ref={svgRef}
            className={`w-full h-auto transition-all duration-200 ${!smiles || isLoading || error ? "opacity-0" : "opacity-100"}`}
            style={{ transform: `scale(${zoomLevel})`, transformOrigin: 'top center' }}
            data-testid="molecule-svg"
          />
        </div>
      </div>
    );
  }
);

MoleculeCanvas.displayName = "MoleculeCanvas";
