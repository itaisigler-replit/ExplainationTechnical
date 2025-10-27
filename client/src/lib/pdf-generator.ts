// Dynamic imports for jsPDF - only load when needed to avoid CommonJS issues
// import jsPDF from "jspdf";
// import autoTable from "jspdf-autotable";

interface CompoundData {
  iupac_name: string;
  common_names: string[];
  cas_number: string | null;
  molecular_formula: string;
  smiles: string;
  inchi: string | null;
  monoisotopic_mass: number;
  average_molecular_weight: number;
  nominal_mass: number;
}

interface Fragment {
  name: string;
  mz: number;
  formula: string;
  intensity: string;
}

interface IsotopeData {
  mz: number;
  abundance: number;
}

interface AnalysisData {
  predicted_fragments: Fragment[];
  isotope_pattern: IsotopeData[];
}

/**
 * Convert SVG element to base64 PNG data URL
 */
async function svgToDataURL(svgElement: SVGSVGElement): Promise<string> {
  return new Promise((resolve, reject) => {
    try {
      const svgString = new XMLSerializer().serializeToString(svgElement);
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        reject(new Error("Failed to get canvas context"));
        return;
      }

      // Set canvas size to match SVG
      canvas.width = 800;
      canvas.height = 600;

      // White background for PDF
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      const img = new Image();
      const svgBlob = new Blob([svgString], {
        type: "image/svg+xml;charset=utf-8",
      });
      const url = URL.createObjectURL(svgBlob);

      img.onload = () => {
        ctx.drawImage(img, 0, 0);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/png"));
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Failed to load SVG image"));
      };

      img.src = url;
    } catch (error) {
      reject(error);
    }
  });
}

/**
 * Generate a professional PDF report for compound analysis
 * Uses dynamic imports to avoid bundling jsPDF in main bundle
 */
export async function generateCompoundPDF(
  compoundData: CompoundData,
  analysisData: AnalysisData,
  svgElement: SVGSVGElement | null | undefined
): Promise<void> {
  // Dynamically import jsPDF and autoTable only when needed
  const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  let yPos = margin;

  // Helper function to check if we need a new page
  const checkPageBreak = (heightNeeded: number) => {
    if (yPos + heightNeeded > pageHeight - margin) {
      doc.addPage();
      yPos = margin;
      return true;
    }
    return false;
  };

  // ============ HEADER ============
  doc.setFontSize(20);
  doc.setFont("helvetica", "bold");
  doc.text("Chemical Analysis Report", pageWidth / 2, yPos, {
    align: "center",
  });
  yPos += 10;

  doc.setFontSize(14);
  doc.setFont("helvetica", "normal");
  doc.text(compoundData.iupac_name, pageWidth / 2, yPos, { align: "center" });
  yPos += 8;

  doc.setFontSize(10);
  doc.setTextColor(100, 100, 100);
  const generatedDate = new Date().toLocaleString();
  doc.text(`Generated: ${generatedDate}`, pageWidth / 2, yPos, {
    align: "center",
  });
  yPos += 12;

  // Reset text color
  doc.setTextColor(0, 0, 0);

  // ============ SECTION 1: Compound Information ============
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("Compound Information", margin, yPos);
  yPos += 7;

  const compoundInfo = [
    ["IUPAC Name", compoundData.iupac_name],
    [
      "Common Names",
      compoundData.common_names.length > 0
        ? compoundData.common_names.join(", ")
        : "N/A",
    ],
    ["CAS Number", compoundData.cas_number || "N/A"],
    ["Molecular Formula", compoundData.molecular_formula],
    ["SMILES", compoundData.smiles],
    ["InChI", compoundData.inchi || "N/A"],
  ];

  autoTable(doc, {
    startY: yPos,
    head: [["Property", "Value"]],
    body: compoundInfo,
    theme: "grid",
    headStyles: {
      fillColor: [66, 66, 66],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    styles: {
      fontSize: 9,
      cellPadding: 3,
    },
    columnStyles: {
      0: { cellWidth: 45, fontStyle: "bold" },
      1: { cellWidth: pageWidth - 2 * margin - 45, font: "courier" },
    },
  });

  yPos = (doc as any).lastAutoTable.finalY + 10;

  // ============ SECTION 2: Mass Spectrometry Data ============
  checkPageBreak(30);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("Mass Spectrometry Data", margin, yPos);
  yPos += 7;

  const massData = [
    [
      "Monoisotopic Mass",
      compoundData.monoisotopic_mass.toFixed(6),
      "Da",
    ],
    [
      "Average Molecular Weight",
      compoundData.average_molecular_weight.toFixed(6),
      "Da",
    ],
    ["Nominal Mass", compoundData.nominal_mass.toString(), "Da"],
  ];

  autoTable(doc, {
    startY: yPos,
    head: [["Property", "Value", "Unit"]],
    body: massData,
    theme: "grid",
    headStyles: {
      fillColor: [66, 66, 66],
      textColor: [255, 255, 255],
      fontStyle: "bold",
    },
    styles: {
      fontSize: 9,
      cellPadding: 3,
    },
    columnStyles: {
      0: { cellWidth: 65, fontStyle: "bold" },
      1: { cellWidth: 50, font: "courier", halign: "right" },
      2: { cellWidth: 20, halign: "center" },
    },
  });

  yPos = (doc as any).lastAutoTable.finalY + 10;

  // ============ SECTION 3: Molecular Structure ============
  checkPageBreak(100);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text("Molecular Structure", margin, yPos);
  yPos += 7;

  if (svgElement) {
    try {
      const imageData = await svgToDataURL(svgElement);
      const imgWidth = pageWidth - 2 * margin;
      const imgHeight = (imgWidth * 600) / 800; // Maintain aspect ratio

      checkPageBreak(imgHeight + 5);
      doc.addImage(imageData, "PNG", margin, yPos, imgWidth, imgHeight);
      yPos += imgHeight + 10;
    } catch (error) {
      console.error("Failed to embed structure image:", error);
      doc.setFontSize(10);
      doc.setFont("helvetica", "italic");
      doc.setTextColor(150, 150, 150);
      doc.text("Structure image not available", margin, yPos);
      doc.setTextColor(0, 0, 0);
      yPos += 10;
    }
  } else {
    doc.setFontSize(10);
    doc.setFont("helvetica", "italic");
    doc.setTextColor(150, 150, 150);
    doc.text("Structure image not available", margin, yPos);
    doc.setTextColor(0, 0, 0);
    yPos += 10;
  }

  // ============ SECTION 4: ESI+ Fragments ============
  const esiPositiveFragments = analysisData.predicted_fragments.filter(
    (f) =>
      f.name.includes("+") ||
      f.name === "[M+H]+" ||
      f.name === "[M+Na]+" ||
      f.name === "[M+K]+" ||
      f.name === "[M+NH4]+"
  );

  if (esiPositiveFragments.length > 0) {
    checkPageBreak(20);
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("ESI+ Fragments", margin, yPos);
    yPos += 2;

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 100, 100);
    doc.text("Predicted positive mode electrospray ionization fragments", margin, yPos);
    doc.setTextColor(0, 0, 0);
    yPos += 5;

    const esiPosData = esiPositiveFragments.map((f) => [
      f.name,
      f.mz.toFixed(4),
      f.formula,
      f.intensity.charAt(0).toUpperCase() + f.intensity.slice(1),
    ]);

    autoTable(doc, {
      startY: yPos,
      head: [["Fragment Type", "m/z Value", "Formula", "Intensity"]],
      body: esiPosData,
      theme: "grid",
      headStyles: {
        fillColor: [66, 66, 66],
        textColor: [255, 255, 255],
        fontStyle: "bold",
      },
      styles: {
        fontSize: 9,
        cellPadding: 3,
      },
      columnStyles: {
        0: { cellWidth: 40, fontStyle: "bold" },
        1: { cellWidth: 35, font: "courier", halign: "right" },
        2: { cellWidth: 45, font: "courier" },
        3: { cellWidth: 30, halign: "center" },
      },
    });

    yPos = (doc as any).lastAutoTable.finalY + 10;
  }

  // ============ SECTION 5: ESI- Fragments ============
  const esiNegativeFragments = analysisData.predicted_fragments.filter(
    (f) =>
      f.name.includes("-") ||
      f.name === "[M-H]-" ||
      f.name === "[M+Cl]-" ||
      f.name === "[M+FA-H]-" ||
      f.name === "[M+Ac-H]-"
  );

  if (esiNegativeFragments.length > 0) {
    checkPageBreak(20);
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("ESI- Fragments", margin, yPos);
    yPos += 2;

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 100, 100);
    doc.text("Predicted negative mode electrospray ionization fragments", margin, yPos);
    doc.setTextColor(0, 0, 0);
    yPos += 5;

    const esiNegData = esiNegativeFragments.map((f) => [
      f.name,
      f.mz.toFixed(4),
      f.formula,
      f.intensity.charAt(0).toUpperCase() + f.intensity.slice(1),
    ]);

    autoTable(doc, {
      startY: yPos,
      head: [["Fragment Type", "m/z Value", "Formula", "Intensity"]],
      body: esiNegData,
      theme: "grid",
      headStyles: {
        fillColor: [66, 66, 66],
        textColor: [255, 255, 255],
        fontStyle: "bold",
      },
      styles: {
        fontSize: 9,
        cellPadding: 3,
      },
      columnStyles: {
        0: { cellWidth: 40, fontStyle: "bold" },
        1: { cellWidth: 35, font: "courier", halign: "right" },
        2: { cellWidth: 45, font: "courier" },
        3: { cellWidth: 30, halign: "center" },
      },
    });

    yPos = (doc as any).lastAutoTable.finalY + 10;
  }

  // ============ SECTION 6: Isotope Pattern ============
  if (analysisData.isotope_pattern && analysisData.isotope_pattern.length > 0) {
    checkPageBreak(20);
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("Isotope Pattern", margin, yPos);
    yPos += 2;

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(100, 100, 100);
    doc.text("Predicted isotope distribution pattern", margin, yPos);
    doc.setTextColor(0, 0, 0);
    yPos += 5;

    const isotopeData = analysisData.isotope_pattern
      .slice(0, 10) // Limit to top 10 isotopes
      .map((iso) => [
        iso.mz.toFixed(4),
        (iso.abundance * 100).toFixed(2) + "%",
      ]);

    autoTable(doc, {
      startY: yPos,
      head: [["m/z Value", "Relative Abundance"]],
      body: isotopeData,
      theme: "grid",
      headStyles: {
        fillColor: [66, 66, 66],
        textColor: [255, 255, 255],
        fontStyle: "bold",
      },
      styles: {
        fontSize: 9,
        cellPadding: 3,
      },
      columnStyles: {
        0: { cellWidth: 50, font: "courier", halign: "right" },
        1: { cellWidth: 50, font: "courier", halign: "right" },
      },
    });
  }

  // ============ FOOTER (on last page) ============
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(
      `Page ${i} of ${totalPages}`,
      pageWidth / 2,
      pageHeight - 10,
      { align: "center" }
    );
  }

  // Save the PDF
  const filename = `${compoundData.iupac_name
    .replace(/[^a-zA-Z0-9]/g, "-")
    .substring(0, 50)}-analysis.pdf`;
  doc.save(filename);
}
