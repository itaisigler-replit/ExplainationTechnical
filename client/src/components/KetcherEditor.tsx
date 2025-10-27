import { useRef, useImperativeHandle, forwardRef, useEffect, useState } from "react";

export interface KetcherEditorRef {
  getSmiles: () => Promise<string>;
  setMolecule: (smiles: string) => Promise<void>;
}

interface KetcherEditorProps {
  onError?: (error: string) => void;
}

const KetcherEditor = forwardRef<KetcherEditorRef, KetcherEditorProps>(({ onError }, ref) => {
  const editorRef = useRef<any>(null);
  const [ketcherLoaded, setKetcherLoaded] = useState(false);
  const [KetcherComponent, setKetcherComponent] = useState<any>(null);
  const [structServiceProvider, setStructServiceProvider] = useState<any>(null);

  useEffect(() => {
    // Dynamically load Ketcher libraries only in the browser
    if (typeof window !== "undefined") {
      Promise.all([
        import("ketcher-react"),
        import("ketcher-standalone"),
        import("ketcher-react/dist/index.css"),
      ])
        .then(([ketcherReact, ketcherStandalone]) => {
          setKetcherComponent(() => ketcherReact.Editor);
          setStructServiceProvider(new ketcherStandalone.StandaloneStructServiceProvider());
          setKetcherLoaded(true);

          // Load Miew for 3D viewer (optional)
          import("miew")
            .then((MiewModule) => {
              (window as any).Miew = MiewModule.default || MiewModule;
            })
            .catch((err) => {
              console.warn("Failed to load Miew for 3D viewer:", err);
            });
        })
        .catch((error) => {
          console.error("Failed to load Ketcher:", error);
          onError?.("Failed to load molecular drawing editor");
        });
    }
  }, [onError]);

  useImperativeHandle(ref, () => ({
    getSmiles: async () => {
      try {
        if (!editorRef.current) {
          throw new Error("Ketcher editor not initialized");
        }
        const smiles = await editorRef.current.getSmiles();
        return smiles;
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Failed to export SMILES";
        onError?.(errorMessage);
        throw error;
      }
    },
    setMolecule: async (smiles: string) => {
      try {
        if (!editorRef.current) {
          throw new Error("Ketcher editor not initialized");
        }
        await editorRef.current.setMolecule(smiles);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : "Failed to set molecule";
        onError?.(errorMessage);
        throw error;
      }
    },
  }));

  const onInit = (ketcher: any) => {
    editorRef.current = ketcher;
    (window as any).ketcher = ketcher;
  };

  if (!ketcherLoaded || !KetcherComponent || !structServiceProvider) {
    return (
      <div className="flex items-center justify-center" style={{ minHeight: "600px", height: "600px" }}>
        <div className="text-center">
          <div className="inline-block h-8 w-8 animate-spin rounded-full border-4 border-solid border-current border-r-transparent align-[-0.125em] motion-reduce:animate-[spin_1.5s_linear_infinite]" role="status">
            <span className="!absolute !-m-px !h-px !w-px !overflow-hidden !whitespace-nowrap !border-0 !p-0 ![clip:rect(0,0,0,0)]">Loading...</span>
          </div>
          <p className="mt-2 text-sm text-muted-foreground">Loading molecular editor...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="ketcher-editor-container" style={{ minHeight: "600px", height: "600px" }}>
      <KetcherComponent
        staticResourcesUrl=""
        structServiceProvider={structServiceProvider}
        onInit={onInit}
        errorHandler={(error: string) => {
          console.error("Ketcher error:", error);
          onError?.(error);
        }}
      />
    </div>
  );
});

KetcherEditor.displayName = "KetcherEditor";

export default KetcherEditor;
