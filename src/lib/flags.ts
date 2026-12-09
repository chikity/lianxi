/**
 * Server-side feature flags (read from the environment at request time).
 * `FF_HANDWRITING=1` enables the M4 handwriting/write vector.
 */
export const HANDWRITING_ENABLED = process.env.FF_HANDWRITING === "1";
