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
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const drawerRef = useRef<any>(null);

    useEffect(() => {
      if (!drawerRef.current) {
        const options = {
          width: 800,
          height: 600,
          bondThickness: 1.5,
          fontSizeLarge: 16,
          fontSizeSmall: 14,
          padding: 40,
          atomVisualization: "default",
          explicitHydrogens: false,
          compactDrawing: false,
          themes: {
            light: {
              C: "#1a1a1a",
              O: "#dc2626",
              N: "#2563eb",
              S: "#eab308",
              P: "#f97316",
              F: "#10b981",
              Cl: "#10b981",
              Br: "#92400e",
              I: "#7c2d12",
              background: "#ffffff",
            },
          },
        };
        drawerRef.current = new SmilesDrawer.Drawer(options);
      }
    }, []);

    useEffect(() => {
      if (smiles && canvasRef.current && drawerRef.current) {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (!transparentBackground) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }

        try {
          SmilesDrawer.parse(
            smiles,
            (tree: any) => {
              const canvasElement = document.getElementById("molecule-canvas");
              if (!drawerRef.current || !canvasElement) {
                console.error("Canvas element not found or drawer not initialized");
                return;
              }
              drawerRef.current.draw(tree, canvasElement, "light", false);
            },
            (err: Error) => {
              console.error("Error parsing SMILES:", err);
              if (onParseError) {
                onParseError(err);
              }
            }
          );
        } catch (err) {
          console.error("Error drawing molecule:", err);
          if (onParseError && err instanceof Error) {
            onParseError(err);
          }
        }
      }
    }, [smiles, transparentBackground]);

    useImperativeHandle(ref, () => ({
      exportToPNG: () => {
        if (canvasRef.current) {
          const link = document.createElement("a");
          link.download = `molecule-${Date.now()}.png`;
          link.href = canvasRef.current.toDataURL("image/png");
          link.click();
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

          <canvas
            id="molecule-canvas"
            ref={canvasRef}
            width={800}
            height={600}
            className={`w-full h-auto transition-all duration-200 ${!smiles || isLoading || error ? "opacity-0" : "opacity-100"}`}
            style={{ transform: `scale(${zoomLevel})` }}
            data-testid="molecule-canvas"
          />
        </div>
      </div>
    );
  }
);

MoleculeCanvas.displayName = "MoleculeCanvas";
