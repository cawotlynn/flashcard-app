import languageUrl from "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url";
import coreUrl from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url";
import { createWorker, OEM } from "tesseract.js";
import workerUrl from "tesseract.js/dist/worker.min.js?url";
import { ExtractError } from "./index";
import type { Extractor } from "./index";

const LOW_CONFIDENCE = 65;

const absolute = (url: string): string => new URL(url, location.href).href;

export const extractImage: Extractor = async (file, report, signal) => {
  report("Preparing text recognition", null);
  // Everything is served by this app. By default these come from a CDN.
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: absolute(workerUrl),
    workerBlobURL: false,
    corePath: absolute(coreUrl),
    // Tesseract appends "/eng.traineddata.gz" to this. The "#" turns that into
    // a fragment, which fetch ignores, so the bundled file's own URL is used.
    langPath: `${absolute(languageUrl)}#`,
    cacheMethod: "none", // the browser already caches the file
    // Failures already reject the calls below; without this they are also thrown globally.
    errorHandler: () => {},
    logger: ({ status, progress }) => {
      if (status === "recognizing text") report("Reading text from image", progress);
    },
  });
  const stop = () => void worker.terminate();
  try {
    signal.throwIfAborted();
    signal.addEventListener("abort", stop, { once: true });
    const { data } = await worker.recognize(file);
    const lines = data.text
      .split("\n")
      // Round bullets are usually misread as one of these characters.
      .map((line) => line.replace(/^\s*[e¢©«»°]\s+(?=\S)/, "• ").trim());
    if (!lines.some((line) => /\p{L}{2}/u.test(line))) {
      throw new ExtractError(`No readable text found in ${file.name}. Try a sharper or larger image.`);
    }
    return {
      sections: [{ title: "", lines }],
      note: data.confidence < LOW_CONFIDENCE ? "The image was hard to read, so check for misread words." : undefined,
    };
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
};
