import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Download,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from "lucide-react";

interface ControlPanelProps {
  onExport: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  transparentBackground: boolean;
  onTransparentBackgroundChange: (checked: boolean) => void;
  hasStructure: boolean;
}

export function ControlPanel({
  onExport,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  transparentBackground,
  onTransparentBackgroundChange,
  hasStructure,
}: ControlPanelProps) {
  return (
    <div className="w-full max-w-6xl mx-auto mt-6" data-testid="control-panel">
      <div className="bg-card border border-border rounded-lg p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              onClick={onExport}
              disabled={!hasStructure}
              size="default"
              variant="default"
              className="gap-2"
              data-testid="button-export-png"
            >
              <Download className="w-4 h-4" />
              Save as PNG
            </Button>

            <div className="flex items-center gap-2 border-l pl-3 ml-1">
              <Button
                onClick={onZoomIn}
                disabled={!hasStructure}
                size="icon"
                variant="outline"
                data-testid="button-zoom-in"
              >
                <ZoomIn className="w-4 h-4" />
              </Button>
              <Button
                onClick={onZoomOut}
                disabled={!hasStructure}
                size="icon"
                variant="outline"
                data-testid="button-zoom-out"
              >
                <ZoomOut className="w-4 h-4" />
              </Button>
              <Button
                onClick={onResetZoom}
                disabled={!hasStructure}
                size="icon"
                variant="outline"
                data-testid="button-reset-zoom"
              >
                <RotateCcw className="w-4 h-4" />
              </Button>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Label
              htmlFor="transparent-bg"
              className="text-sm font-medium cursor-pointer"
            >
              Transparent Background
            </Label>
            <Switch
              id="transparent-bg"
              checked={transparentBackground}
              onCheckedChange={onTransparentBackgroundChange}
              data-testid="switch-transparent-bg"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
