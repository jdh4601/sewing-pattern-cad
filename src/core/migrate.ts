/**
 * File format migrations. Each step takes a raw record of version N and returns
 * a new record of version N + 1; unknown versions are returned untouched so the
 * loader can refuse them with a clear error.
 */

type RawDocument = Record<string, unknown>;

/** Version 1 had no notes; version 2 adds an empty annotation list (PRD R16). */
function migrateV1ToV2(data: RawDocument): RawDocument {
  return { ...data, version: 2, annotations: [] };
}

export function migrateDocument(data: RawDocument): RawDocument {
  if (data.version === 1) return migrateV1ToV2(data);
  return data;
}
