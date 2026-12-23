import fs from "fs";
import Tesseract from "tesseract.js";
import sharp from "sharp";
import logger from "../../config/logger.js";

export class ImageProcessingService {
    async preprocessImage(inputPath, outputPath, type) {
        const image = sharp(inputPath);
        // Get metadata to determine resizing dimensions
        const metadata = await image.metadata();
        const targetWidth = metadata.width > 1000 ? 1000 : metadata.width; // Adjust target width as needed

        // Processing the image
        if (type == "text") {
            await image
                .resize({ width: targetWidth }) // Resize to a maximum width ل
                .grayscale() // Convert to grayscale
                .modulate({
                    contrast: 2, // Increase contrast
                }) // Enhance brightness and contrast
                .median(3) // Optional: Reduce noise with a median filter
                .sharpen(2, 1, 1) // Sharpen the image (adjust parameters if necessary)
                .toFile(outputPath); // Save to file
        } else {
            await image
                .resize({ width: targetWidth }) // Resize to a maximum width
                // .grayscale() // Convert to grayscale
                .modulate({
                    contrast: 2, // Increase contrast
                }) // Enhance brightness and contrast
                .median(3) // Optional: Reduce noise with a median filter
                .sharpen(4, 2, 2) // Sharpen the image (adjust parameters if necessary)
                .toFile(outputPath); // Save to file
        }
    }

    cutStringAtNewline(inputString) {
        const newlineIndex = inputString.indexOf("\n");
        if (newlineIndex === -1) {
            // If no newline character is found, return the whole string
            return inputString;
        }
        return inputString.substring(0, newlineIndex);
    }

    readFile(filePath) {
        return fs.readFileSync(filePath, { encoding: null });
    }

    async recognizeText(imageBuffer, imageLang) {
        const { data: { text } } = await Tesseract.recognize(imageBuffer, imageLang, {
            logger: (m) => logger.debug({ ocrProgress: m }, "OCR progress"),
        });
        return text;
    }
}

export default ImageProcessingService;
