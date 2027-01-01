import path from 'node:path';

/** Resolve persistent server data outside the packaged, read-only app resources. */
export function appDataPath(fileName: string): string {
  const configuredDataDir = process.env.POPOI_DATA_DIR;
  if (configuredDataDir) return path.join(configuredDataDir, fileName);
  return path.join(/* turbopackIgnore: true */ process.cwd(), fileName);
}
