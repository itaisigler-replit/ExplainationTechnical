import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Header } from "@/components/Header";
import QuickDraw from "@/pages/QuickDraw";
import AdvancedAnalysis from "@/pages/AdvancedAnalysis";
import BatchProcessing from "@/pages/BatchProcessing";
import ReactionEvaluator from "@/pages/ReactionEvaluator";
import SpectrumAnalyzer from "@/pages/SpectrumAnalyzer";
import DatabaseSearch from "@/pages/DatabaseSearch";
import ProxySearch from "@/pages/ProxySearch";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={QuickDraw} />
      <Route path="/analysis" component={AdvancedAnalysis} />
      <Route path="/database" component={DatabaseSearch} />
      <Route path="/proxy" component={ProxySearch} />
      <Route path="/batch" component={BatchProcessing} />
      <Route path="/spectrum-analyzer" component={SpectrumAnalyzer} />
      <Route path="/reaction-evaluator" component={ReactionEvaluator} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <div className="min-h-screen bg-background">
          <Header />
          <Router />
        </div>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
