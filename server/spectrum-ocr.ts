import Tesseract from 'tesseract.js';
import { Jimp, JimpMime, intToRGBA } from 'jimp';

export interface ExtractedPeak {
  mz: number;
  intensity: number;
  label?: string;
}

export interface SpectrumData {
  peaks: ExtractedPeak[];
  basePeakMz?: number;
  basePeakIntensity?: number;
  totalPeaks: number;
}

export class SpectrumOCR {
  /**
   * Extract text from spectrum image using Tesseract OCR
   */
  async extractTextFromImage(imageBuffer: Buffer): Promise<string> {
    try {
      const { data: { text } } = await Tesseract.recognize(imageBuffer, 'eng', {
        logger: m => console.log(m),
      });
      return text;
    } catch (error) {
      console.error('OCR error:', error);
      throw new Error('Failed to extract text from image');
    }
  }

  /**
   * Preprocess image for better OCR results
   */
  async preprocessImage(imageBuffer: Buffer): Promise<Buffer> {
    try {
      const image = await Jimp.read(imageBuffer);
      
      // Convert to grayscale
      image.greyscale();
      
      // Increase contrast
      image.contrast(0.5);
      
      // Normalize
      image.normalize();
      
      // Get buffer
      return await image.getBuffer(JimpMime.png);
    } catch (error) {
      console.error('Image preprocessing error:', error);
      return imageBuffer; // Return original if preprocessing fails
    }
  }

  /**
   * Parse m/z values from OCR text
   */
  parseMzValues(text: string): number[] {
    const mzValues: number[] = [];
    
    // Look for patterns like "m/z: 123.456" or "123.4"
    const patterns = [
      /m\/z[:\s]*(\d+\.?\d*)/gi,
      /(\d{2,3}\.\d{1,4})/g,
    ];

    for (const pattern of patterns) {
      const matches = Array.from(text.matchAll(pattern));
      for (const match of matches) {
        const value = parseFloat(match[1]);
        if (!isNaN(value) && value > 10 && value < 2000) {
          mzValues.push(value);
        }
      }
    }

    // Remove duplicates and sort
    return Array.from(new Set(mzValues)).sort((a, b) => a - b);
  }

  /**
   * Parse relative intensities from OCR text
   */
  parseIntensities(text: string): number[] {
    const intensities: number[] = [];
    
    // Look for percentage patterns like "100%", "85.5%", or intensity values
    const patterns = [
      /(\d{1,3}\.?\d*)%/g,
      /intensity[:\s]*(\d{1,3}\.?\d*)/gi,
    ];

    for (const pattern of patterns) {
      const matches = Array.from(text.matchAll(pattern));
      for (const match of matches) {
        const value = parseFloat(match[1]);
        if (!isNaN(value) && value >= 0 && value <= 100) {
          intensities.push(value);
        }
      }
    }

    return intensities;
  }

  /**
   * Detect peaks from image pixel data (simple peak detection algorithm)
   */
  async detectPeaksFromImage(imageBuffer: Buffer): Promise<ExtractedPeak[]> {
    try {
      const image = await Jimp.read(imageBuffer);
      const peaks: ExtractedPeak[] = [];

      // Simple peak detection: scan for vertical lines (peaks)
      // This is a simplified approach - real implementation would be more sophisticated
      
      const width = image.bitmap.width;
      const height = image.bitmap.height;
      const threshold = 128; // Brightness threshold for detecting peaks

      // Scan columns for peaks
      const peakColumns: number[] = [];
      for (let x = 0; x < width; x++) {
        let columnDarkness = 0;
        for (let y = 0; y < height; y++) {
          const pixel = intToRGBA(image.getPixelColor(x, y));
          const brightness = (pixel.r + pixel.g + pixel.b) / 3;
          if (brightness < threshold) {
            columnDarkness++;
          }
        }
        
        // If column has significant darkness, it might be a peak
        if (columnDarkness > height * 0.1) {
          peakColumns.push(x);
        }
      }

      // Group consecutive columns into peaks
      const peakGroups: number[][] = [];
      let currentGroup: number[] = [];
      
      for (let i = 0; i < peakColumns.length; i++) {
        if (currentGroup.length === 0 || peakColumns[i] - peakColumns[i - 1] <= 5) {
          currentGroup.push(peakColumns[i]);
        } else {
          if (currentGroup.length > 2) {
            peakGroups.push([...currentGroup]);
          }
          currentGroup = [peakColumns[i]];
        }
      }
      
      if (currentGroup.length > 2) {
        peakGroups.push(currentGroup);
      }

      // Convert peak groups to m/z and intensity estimates
      // This is very simplified - in reality you'd need to extract axis scales
      for (let i = 0; i < peakGroups.length; i++) {
        const group = peakGroups[i];
        const centerX = group[Math.floor(group.length / 2)];
        
        // Estimate m/z based on position (assuming linear scale 0-500 m/z)
        const estimatedMz = (centerX / width) * 500;
        
        // Estimate intensity based on peak height
        let maxHeight = 0;
        for (const x of group) {
          let columnHeight = 0;
          for (let y = 0; y < height; y++) {
            const pixel = intToRGBA(image.getPixelColor(x, y));
            const brightness = (pixel.r + pixel.g + pixel.b) / 3;
            if (brightness < threshold) {
              columnHeight++;
            }
          }
          maxHeight = Math.max(maxHeight, columnHeight);
        }
        
        const estimatedIntensity = (maxHeight / height) * 100;
        
        peaks.push({
          mz: Math.round(estimatedMz * 10) / 10,
          intensity: Math.round(estimatedIntensity),
        });
      }

      return peaks;
    } catch (error) {
      console.error('Peak detection error:', error);
      return [];
    }
  }

  /**
   * Extract spectrum data from image
   */
  async extractSpectrumData(imageBuffer: Buffer): Promise<SpectrumData> {
    try {
      // Preprocess image
      const preprocessed = await this.preprocessImage(imageBuffer);

      // Extract text using OCR
      const text = await this.extractTextFromImage(preprocessed);

      // Parse m/z values and intensities from text
      const mzValues = this.parseMzValues(text);
      const intensities = this.parseIntensities(text);

      // Detect peaks from image
      const detectedPeaks = await this.detectPeaksFromImage(preprocessed);

      // Combine OCR and image-based peak detection
      const peaks: ExtractedPeak[] = [];

      // Use OCR data if available
      if (mzValues.length > 0) {
        for (let i = 0; i < mzValues.length; i++) {
          peaks.push({
            mz: mzValues[i],
            intensity: intensities[i] || 100,
          });
        }
      }

      // Fallback to image-based detection if OCR didn't find peaks
      if (peaks.length === 0 && detectedPeaks.length > 0) {
        peaks.push(...detectedPeaks);
      }

      // Find base peak
      let basePeak = peaks.reduce((max, peak) => 
        peak.intensity > max.intensity ? peak : max, 
        peaks[0] || { mz: 0, intensity: 0 }
      );

      return {
        peaks,
        basePeakMz: basePeak?.mz,
        basePeakIntensity: basePeak?.intensity,
        totalPeaks: peaks.length,
      };
    } catch (error) {
      console.error('Spectrum extraction error:', error);
      throw new Error('Failed to extract spectrum data from image');
    }
  }

  /**
   * Match extracted spectrum against predicted spectrum
   */
  matchSpectrum(
    extracted: SpectrumData,
    predicted: { mz: number; intensity?: number }[],
    tolerance: number = 0.5
  ): {
    matches: Array<{ extractedMz: number; predictedMz: number; diff: number }>;
    matchRate: number;
  } {
    const matches: Array<{ extractedMz: number; predictedMz: number; diff: number }> = [];

    for (const extractedPeak of extracted.peaks) {
      for (const predictedPeak of predicted) {
        const diff = Math.abs(extractedPeak.mz - predictedPeak.mz);
        if (diff <= tolerance) {
          matches.push({
            extractedMz: extractedPeak.mz,
            predictedMz: predictedPeak.mz,
            diff,
          });
          break;
        }
      }
    }

    const matchRate = extracted.peaks.length > 0 
      ? (matches.length / extracted.peaks.length) * 100 
      : 0;

    return { matches, matchRate };
  }
}
