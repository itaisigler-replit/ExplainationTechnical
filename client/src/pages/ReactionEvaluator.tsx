import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Beaker, ArrowRight, BookOpen, ExternalLink, RotateCcw } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";

type ReactionType = 'oxidation' | 'heat' | 'base_hydrolysis' | 'acid_hydrolysis' | 'photolytic';

interface ReactionProduct {
  name: string;
  smiles: string;
  molecularFormula: string;
  monoisotopicMass: number;
  description: string;
  confidence: 'high' | 'medium' | 'low';
  mechanism: string;
}

interface Reference {
  title: string;
  citation: string;
  url?: string;
}

interface ReactionPrediction {
  reactionType: ReactionType;
  sourceCompound: {
    name: string;
    smiles: string;
    formula: string;
  };
  products: ReactionProduct[];
  references: Reference[];
}

const reactionTypes: Array<{value: ReactionType; label: string; description: string}> = [
  {
    value: 'oxidation',
    label: 'Oxidation',
    description: 'Predict oxidative degradation products (N-oxides, hydroxylation, alcohol→ketone)',
  },
  {
    value: 'heat',
    label: 'Heat',
    description: 'Predict thermal degradation products (decarboxylation, dehydration)',
  },
  {
    value: 'base_hydrolysis',
    label: 'Base Hydrolysis',
    description: 'Predict alkaline hydrolysis products (ester→acid+alcohol, amide→acid+amine)',
  },
  {
    value: 'acid_hydrolysis',
    label: 'Acid Hydrolysis',
    description: 'Predict acid-catalyzed hydrolysis products (glycosidic cleavage)',
  },
  {
    value: 'photolytic',
    label: 'Photolytic',
    description: 'Predict photodegradation products (ring opening, dehalogenation)',
  },
];

const confidenceBadgeVariant = (confidence: string) => {
  switch (confidence) {
    case 'high':
      return 'default';
    case 'medium':
      return 'secondary';
    case 'low':
      return 'outline';
    default:
      return 'outline';
  }
};

export default function ReactionEvaluator() {
  const [inputType, setInputType] = useState<'name' | 'smiles'>('name');
  const [compoundName, setCompoundName] = useState('');
  const [smiles, setSmiles] = useState('');
  const [reactionType, setReactionType] = useState<ReactionType>('base_hydrolysis');
  const { toast } = useToast();

  // Identify compound first
  const identifyMutation = useMutation({
    mutationFn: async (data: { name?: string; smiles?: string }) => {
      return apiRequest("POST", "/api/identify-compound", data);
    },
  });

  // Predict reaction products
  const predictMutation = useMutation({
    mutationFn: async (data: {
      compound_name: string;
      smiles: string;
      molecular_formula: string;
      reaction_type: ReactionType;
    }) => {
      return apiRequest("POST", "/api/predict-reaction", data);
    },
  });

  const handlePredict = async () => {
    try {
      // Step 1: Identify compound
      const identifyInput = inputType === 'name' ? { name: compoundName } : { smiles };
      const identifyResult = await identifyMutation.mutateAsync(identifyInput);

      if (!identifyResult.success || !identifyResult.compound) {
        toast({
          title: "Compound not found",
          description: identifyResult.error || "Could not identify compound",
          variant: "destructive",
        });
        return;
      }

      // Step 2: Predict reaction products
      const predictResult = await predictMutation.mutateAsync({
        compound_name: identifyResult.compound.iupac_name,
        smiles: identifyResult.compound.smiles,
        molecular_formula: identifyResult.compound.molecular_formula,
        reaction_type: reactionType,
      });

      if (!predictResult.success) {
        toast({
          title: "Prediction failed",
          description: "Could not predict reaction products",
          variant: "destructive",
        });
      }
    } catch (err) {
      toast({
        title: "Error",
        description: err instanceof Error ? err.message : "An unexpected error occurred",
        variant: "destructive",
      });
    }
  };

  const handleClear = () => {
    // Clear all input state
    setCompoundName('');
    setSmiles('');
    setInputType('name');
    setReactionType('base_hydrolysis');
    
    // Clear mutation data
    identifyMutation.reset();
    predictMutation.reset();
    
    toast({
      title: 'Results cleared',
      description: 'Ready for new analysis',
    });
  };

  const prediction = predictMutation.data?.prediction as ReactionPrediction | undefined;
  const isLoading = identifyMutation.isPending || predictMutation.isPending;

  return (
    <div className="container mx-auto px-4 py-8 max-w-6xl">
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
            <Beaker className="w-8 h-8 text-primary" />
            Reaction Evaluator
          </h1>
          <p className="text-muted-foreground mt-2">
            Predict degradation products and transformation pathways from various reaction conditions
          </p>
        </div>

        {/* Input Card */}
        <Card>
          <CardHeader>
            <CardTitle>Source Molecule</CardTitle>
            <CardDescription>
              Enter the compound you want to analyze for degradation
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Input Type Selector */}
            <Tabs value={inputType} onValueChange={(v) => setInputType(v as 'name' | 'smiles')}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="name" data-testid="tab-input-name">Compound Name</TabsTrigger>
                <TabsTrigger value="smiles" data-testid="tab-input-smiles">SMILES</TabsTrigger>
              </TabsList>

              <TabsContent value="name" className="space-y-2 mt-4">
                <Label htmlFor="compound-name">Compound Name (IUPAC or Common)</Label>
                <Input
                  id="compound-name"
                  data-testid="input-compound-name"
                  placeholder="e.g., Paracetamol, Amlodipine, Aspirin"
                  value={compoundName}
                  onChange={(e) => setCompoundName(e.target.value)}
                  className="font-mono"
                />
                <p className="text-sm text-muted-foreground">
                  Examples: Paracetamol, Amlodipine, Ibuprofen
                </p>
              </TabsContent>

              <TabsContent value="smiles" className="space-y-2 mt-4">
                <Label htmlFor="smiles-input">SMILES Notation</Label>
                <Input
                  id="smiles-input"
                  data-testid="input-smiles"
                  placeholder="e.g., CC(=O)Nc1ccc(O)cc1"
                  value={smiles}
                  onChange={(e) => setSmiles(e.target.value)}
                  className="font-mono"
                />
                <p className="text-sm text-muted-foreground">
                  Enter canonical SMILES string
                </p>
              </TabsContent>
            </Tabs>

            <Separator />

            {/* Reaction Type Selector */}
            <div className="space-y-3">
              <Label>Reaction Type</Label>
              <RadioGroup
                value={reactionType}
                onValueChange={(v) => setReactionType(v as ReactionType)}
                className="space-y-3"
              >
                {reactionTypes.map((type) => (
                  <div key={type.value} className="flex items-start space-x-3">
                    <RadioGroupItem value={type.value} id={type.value} data-testid={`radio-${type.value}`} />
                    <div className="space-y-1 leading-none">
                      <Label
                        htmlFor={type.value}
                        className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                      >
                        {type.label}
                      </Label>
                      <p className="text-sm text-muted-foreground">
                        {type.description}
                      </p>
                    </div>
                  </div>
                ))}
              </RadioGroup>
            </div>

            <div className="flex gap-2">
              <Button
                onClick={handlePredict}
                disabled={isLoading || (inputType === 'name' ? !compoundName.trim() : !smiles.trim())}
                className="flex-1"
                data-testid="button-predict-reaction"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Analyzing...
                  </>
                ) : (
                  <>
                    <Beaker className="mr-2 h-4 w-4" />
                    Predict Reaction Products
                  </>
                )}
              </Button>
              
              {prediction && (
                <Button
                  onClick={handleClear}
                  variant="outline"
                  data-testid="button-clear-results"
                >
                  <RotateCcw className="w-4 h-4 mr-2" />
                  Clear
                </Button>
              )}
            </div>

            {isLoading && (
              <Alert data-testid="loading-indicator">
                <Loader2 className="h-4 w-4 animate-spin" />
                <AlertDescription>
                  Analyzing reaction pathways and predicting degradation products...
                </AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>

        {/* Results */}
        {prediction && (
          <div className="space-y-6">
            {/* Source Compound Info */}
            <Card>
              <CardHeader>
                <CardTitle>Source Compound</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <Label className="text-xs text-muted-foreground">Name</Label>
                    <p className="font-medium text-foreground" data-testid="text-source-name">{prediction.sourceCompound.name}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">Formula</Label>
                    <p className="font-mono text-foreground" data-testid="text-source-formula">{prediction.sourceCompound.formula}</p>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">SMILES</Label>
                    <p className="font-mono text-sm text-foreground truncate" data-testid="text-source-smiles">
                      {prediction.sourceCompound.smiles}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Predicted Products */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ArrowRight className="w-5 h-5 text-primary" />
                  Predicted Products ({prediction.products.length})
                </CardTitle>
                <CardDescription>
                  {reactionTypes.find(t => t.value === prediction.reactionType)?.label} degradation products
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {prediction.products.map((product, index) => (
                  <Card key={index} className="border-l-4 border-l-primary" data-testid={`card-product-${index}`}>
                    <CardHeader className="pb-3">
                      <div className="flex items-center justify-between">
                        <CardTitle className="text-lg">{product.name}</CardTitle>
                        <Badge variant={confidenceBadgeVariant(product.confidence)} data-testid={`badge-confidence-${index}`}>
                          {product.confidence} confidence
                        </Badge>
                      </div>
                      <CardDescription>{product.description}</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                        <div>
                          <Label className="text-xs text-muted-foreground">Formula</Label>
                          <p className="font-mono text-foreground">{product.molecularFormula}</p>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground">Monoisotopic Mass</Label>
                          <p className="font-mono text-foreground">
                            {product.monoisotopicMass && product.monoisotopicMass > 0 
                              ? `${product.monoisotopicMass.toFixed(4)} Da` 
                              : 'Not calculated'}
                          </p>
                        </div>
                        <div>
                          <Label className="text-xs text-muted-foreground">SMILES</Label>
                          <p className="font-mono text-sm text-foreground truncate">{product.smiles}</p>
                        </div>
                      </div>
                      <div className="bg-accent/30 p-3 rounded-md">
                        <Label className="text-xs text-muted-foreground block mb-1">Reaction Mechanism</Label>
                        <p className="text-sm text-foreground">{product.mechanism}</p>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </CardContent>
            </Card>

            {/* References */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-primary" />
                  References
                </CardTitle>
                <CardDescription>Scientific literature and guidelines</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {prediction.references.map((ref, index) => (
                  <div key={index} className="border-l-2 border-border pl-4 py-2" data-testid={`reference-${index}`}>
                    <p className="font-medium text-foreground">{ref.title}</p>
                    <p className="text-sm text-muted-foreground mt-1">{ref.citation}</p>
                    {ref.url && (
                      <a
                        href={ref.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-primary hover:underline flex items-center gap-1 mt-2"
                        data-testid={`link-reference-${index}`}
                      >
                        View Source <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
