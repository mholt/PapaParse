import type { PapaParseConfig } from "../types/index.js";
import { isFunction, stripBom } from "../utils/index.js";

export function normalizeHeaders(fields: string[], transformHeader?: PapaParseConfig["transformHeader"]) {
  const headerCount = Object.create(null);
  const usedHeaders = new Set(fields);
  let renamedHeaders: Record<string, string> | null = null;

  for (let i = 0; i < fields.length; i++) {
    let header = stripBom(fields[i]);

    // Apply header transformation if provided
    if (isFunction(transformHeader)) {
      header = transformHeader(header, i);
    }

    if (!headerCount[header]) {
      headerCount[header] = 1;
      fields[i] = header;
    } else {
      // Handle duplicate header
      let newHeader: string;
      let suffixCount = headerCount[header];

      // Find unique header name
      do {
        newHeader = `${header}_${suffixCount}`;
        suffixCount++;
      } while (usedHeaders.has(newHeader));

      usedHeaders.add(newHeader);
      fields[i] = newHeader;
      headerCount[header]++;

      // Track renamed headers
      if (renamedHeaders === null) {
        renamedHeaders = {};
      }
      renamedHeaders[newHeader] = header;
    }

    usedHeaders.add(header);
  }

  if (renamedHeaders) {
    console.warn("Duplicate headers found and renamed.");
  }

  return renamedHeaders;
}
