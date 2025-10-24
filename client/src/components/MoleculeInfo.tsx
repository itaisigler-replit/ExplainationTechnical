import { Badge } from "@/components/ui/badge";
import { Beaker, Hash, Code } from "lucide-react";

interface MoleculeInfoProps {
  molecularFormula?: string;
  molecularWeight?: number;
  smiles?: string;
  iupacName?: string;
}

export function MoleculeInfo({
  molecularFormula,
  molecularWeight,
  smiles,
  iupacName,
}: MoleculeInfoProps) {
  if (!smiles && !iupacName) {
    return null;
  }

  return (
    <div className="w-full max-w-6xl mx-auto mt-6" data-testid="molecule-info">
      <div className="bg-card border-t-2 border-border rounded-lg p-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {iupacName && (
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-primary/10 rounded-md flex items-center justify-center flex-shrink-0">
                <Beaker className="w-5 h-5 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                  IUPAC Name
                </p>
                <p className="text-sm font-medium text-foreground break-words" data-testid="text-iupac-name">
                  {iupacName}
                </p>
              </div>
            </div>
          )}

          {smiles && (
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-primary/10 rounded-md flex items-center justify-center flex-shrink-0">
                <Code className="w-5 h-5 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                  SMILES Notation
                </p>
                <code
                  className="text-sm font-mono font-medium text-foreground break-all block"
                  data-testid="text-smiles"
                >
                  {smiles}
                </code>
              </div>
            </div>
          )}

          {molecularFormula && (
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 bg-primary/10 rounded-md flex items-center justify-center flex-shrink-0">
                <Hash className="w-5 h-5 text-primary" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                  Molecular Formula
                </p>
                <p className="text-sm font-mono font-medium text-foreground" data-testid="text-formula">
                  {molecularFormula}
                </p>
                {typeof molecularWeight === 'number' && !isNaN(molecularWeight) && (
                  <Badge variant="secondary" className="mt-2 font-mono text-xs">
                    MW: {molecularWeight.toFixed(2)} g/mol
                  </Badge>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
