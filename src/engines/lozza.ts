import { createUciSearch } from "./uci.ts";

export function createLozza(directory: string) {
  return {
    credit: {
      name: "Lozza 12",
      license: "License",
      licenseUrl: directory + "LICENCE.txt",
      sourceUrl: "https://github.com/op12no2/lozza/releases/tag/v12.0",
    },
    search({ milliseconds, hashMb }: { milliseconds: number; hashMb: number }) {
      return createUciSearch(
        () => new Worker(directory + "lozza12_256.js"),
        { milliseconds, options: { Hash: hashMb } },
      );
    },
  };
}
