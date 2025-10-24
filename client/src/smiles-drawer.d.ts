declare module "smiles-drawer" {
  export interface DrawerOptions {
    width?: number;
    height?: number;
    bondThickness?: number;
    fontSizeLarge?: number;
    fontSizeSmall?: number;
    padding?: number;
    atomVisualization?: string;
    explicitHydrogens?: boolean;
    compactDrawing?: boolean;
    themes?: {
      [key: string]: {
        [element: string]: string;
      };
    };
  }

  export class Drawer {
    constructor(options: DrawerOptions);
    draw(tree: any, canvas: HTMLCanvasElement, theme: string, infoOnly: boolean): void;
  }

  export function parse(
    smiles: string,
    callback: (tree: any) => void,
    errorCallback?: (error: any) => void
  ): void;

  const SmilesDrawer: {
    Drawer: typeof Drawer;
    parse: typeof parse;
  };

  export default SmilesDrawer;
}
