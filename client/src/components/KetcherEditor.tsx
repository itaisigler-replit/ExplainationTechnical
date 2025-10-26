import { useRef, useImperativeHandle, forwardRef, useEffect } from "react";
import { Editor } from "ketcher-react";
import { StandaloneStructServiceProvider } from "ketcher-standalone";
import "ketcher-react/dist/index.css";

export interface KetcherEditorRef {
  getSmiles: () => Promise<string>;
  setMolecule: (smiles: string) => Promise<void>;
}

interface KetcherEditorProps {
  onError?: (error: string) => void;
}

const structServiceProvider = new StandaloneStructServiceProvider();

const KetcherEditor = forwardRef<KetcherEditorRef, KetcherEditorProps>(({ onError }, ref) => {
  const editorRef = useRef<any>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      import("miew").then((MiewModule) => {
        (window as any).Miew = MiewModule.default || MiewModule;
      }).catch((err) => {
        console.warn("Failed to load Miew for 3D viewer:", err);
      });
    }
  }, []);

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

  return (
    <div className="ketcher-editor-container" style={{ minHeight: "600px", height: "600px" }}>
      <Editor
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
