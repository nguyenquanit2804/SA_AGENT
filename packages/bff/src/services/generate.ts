// Shared by the services that render views and documents: runs the engine generator and turns a
// schema-invalid model into a domain error.
import { DocumentGenerationError, generateDeliverables, type Decision, type Generated, type Lifecycle } from "@sa-agent/engine";
import { UnprocessableError } from "../domain/errors.js";

/** `decisions` (from `<ws>/decisions`) adds the ADR section and ADR.md; omit it when the folder is missing. */
export function generate(model: unknown, profile?: Lifecycle, decisions?: Decision[]): Generated {
  try {
    return generateDeliverables(model, { profile, decisions });
  } catch (e) {
    if (e instanceof DocumentGenerationError) throw new UnprocessableError(e.message, e.validation);
    throw e;
  }
}
