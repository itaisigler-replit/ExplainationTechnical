import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Beaker } from "lucide-react";

export function Header() {
  const [location] = useLocation();

  return (
    <header className="border-b border-border bg-card/50 backdrop-blur-sm sticky top-0 z-50">
      <div className="container mx-auto px-4">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-2">
            <Beaker className="w-6 h-6 text-primary" data-testid="icon-app-logo" />
            <h1 className="text-xl font-bold text-foreground">
              MolecuLab
            </h1>
          </div>

          <nav className="flex items-center gap-1" data-testid="nav-main">
            <Link href="/">
              <Button
                variant="ghost"
                className={location === "/" ? "bg-accent" : ""}
                data-testid="link-quick-draw"
              >
                Quick Draw
              </Button>
            </Link>
            <Link href="/database">
              <Button
                variant="ghost"
                className={location === "/database" ? "bg-accent" : ""}
                data-testid="link-database-search"
              >
                Database
              </Button>
            </Link>
            <Link href="/proxy">
              <Button
                variant="ghost"
                className={location === "/proxy" ? "bg-accent" : ""}
                data-testid="link-proxy-search"
              >
                Proxy Search
              </Button>
            </Link>
            <Link href="/spectrum-analyzer">
              <Button
                variant="ghost"
                className={location === "/spectrum-analyzer" ? "bg-accent" : ""}
                data-testid="link-spectrum-analyzer"
              >
                Spectrum Analyzer
              </Button>
            </Link>
            <Link href="/reaction-evaluator">
              <Button
                variant="ghost"
                className={location === "/reaction-evaluator" ? "bg-accent" : ""}
                data-testid="link-reaction-evaluator"
              >
                Reaction Evaluator
              </Button>
            </Link>
            <Link href="/batch">
              <Button
                variant="ghost"
                className={location === "/batch" ? "bg-accent" : ""}
                data-testid="link-batch-processing"
              >
                Batch
              </Button>
            </Link>
          </nav>
        </div>
      </div>
    </header>
  );
}
