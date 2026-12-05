/**
 * openEHR simplified formats (Web Template, FLAT, STRUCTURED).
 */

export type {
  FlatDialect,
  FlatPayload,
  FlatValidationResult,
  SimplifiedValidationMessage,
  WebTemplate,
  WebTemplateInput,
  WebTemplateNode,
} from "./types.ts";

export {
  type AqlPathSegment,
  aqlPathSegments,
  joinAqlPath,
  acceptedFlatRoots,
  ehrbaseWebTemplateId,
  archetypeConceptFromHrid,
  flatRootId,
  nodeIdToAtCode,
  normalizeWebTemplateId,
  templateRootId,
} from "./normalize.ts";

export {
  buildWebTemplate,
  WebTemplateBuilder,
  type WebTemplateBuilderOptions,
  type WebTemplateIdLanguage,
} from "./web_template_builder.ts";

export {
  FlatSerializer,
  type FlatSerializerOptions,
  serializeToFlat,
  serializeToFlatJson,
} from "./flat_serializer.ts";

export { type SimplifiedFlavor } from "./flavor.ts";

export {
  type CdrProfile,
  DEFAULT_CDR_PROFILE,
  mergeFlatSerializerOptions,
  mergeFlatValidatorOptions,
  mergeWebTemplateBuilderOptions,
  resolveCdrProfile,
} from "./cdr_profiles.ts";

export {
  deserializeFromFlat,
  deserializeFromFlatJson,
  deserializeFromFlatWithIssues,
  type CodedTextDisplayValue,
  type CodedTextMismatch,
  CodedTextMismatchError,
  type FlatDeserializeOptions,
  FlatDeserializer,
  FlatElementValueError,
  type FlatRmDefaultIssue,
  type ContextDefaults,
  type FlatContextOptions,
  throwOnElementValueIssue,
  throwOnUnknownFlatKey,
  UnknownFlatKeyError,
  type UnknownFlatKeys,
} from "./flat_deserializer.ts";

export {
  flatToStructured,
  serializeToStructured,
  serializeToStructuredJson,
  StructuredSerializer,
  type StructuredSerializerOptions,
} from "./structured_serializer.ts";

export {
  deserializeFromStructured,
  deserializeFromStructuredJson,
  deserializeFromStructuredWithIssues,
  StructuredDeserializer,
} from "./structured_deserializer.ts";

export { structuredToFlat } from "./structured_to_flat.ts";

export {
  type FlatValidatorOptions,
  validateFlatPayload,
} from "./flat_validator.ts";

export {
  isWebTemplateJson,
  parseWebTemplate,
} from "./web_template_parser.ts";

export {
  WebTemplateToOptConverter,
  webTemplateToOpt,
} from "./web_template_to_opt.ts";

export { toTypedRm } from "./typed_rm.ts";

export {
  buildDvValue,
  extractFields,
  fallbackFieldMap,
  getFieldMap,
  inputsForRmType,
  resolveDvType,
  type DvValueBuildContext,
} from "./dv_field_maps.ts";

export { countInstancesAtPath, resolveAtPath } from "./instance_nav.ts";
export { extractContextField, extractValueFields } from "./value_extract.ts";
export { applyContextFromFields, buildRmValue } from "./value_build.ts";
export { assignAtAqlPath } from "./rm_instance_builder.ts";
export {
  detectJsonSourceFormat,
  enrichSimplifiedMessagesWithSource,
  type ValidationSourceFormat,
} from "../../validation/source_location.ts";
