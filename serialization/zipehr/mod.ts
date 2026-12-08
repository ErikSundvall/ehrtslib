/**
 * ZipEHR compact serialization format (emoji type symbols).
 *
 * Three output variants:
 * - **zipehr.json**: flow-style JSON text from canonical JSON (_type) via direct emoji substitution
 * - **zipehr.yaml**: YAML with terse format, type inference, emoji symbols, and hybrid layout
 * - **zipehr.xhtml**: FHIR-safe XHTML fragment (letter-code `class`; letter or emoji `title` codes)
 */

export {
  ARCHETYPE_DETAIL_SYMBOLS,
  ARCHETYPE_ID_SAME_AS_NODE_ID,
  isArchetypeIdSameAsNodeIdFlag,
  buildLocatableStructuredObject,
  canFoldInferrableValueLeaf,
  compactArchetypeDetails,
  defaultPropertyType,
  escapeXmlAttr,
  escapeXmlText,
  expandTerseString,
  extractLanguageCode,
  getSymbolFor,
  inferrablePropertyType,
  inferType,
  isLocatableLike,
  isLocatableStructuredObject,
  looksLikeLocatableStructuredObject,
  isPolymorphicType,
  isSymbolKey,
  isTerseCodePhrase,
  isTerseDvCodedText,
  isValueOnlyRmObject,
  isZipehrDataValueLike,
  isZipehrLeafRmType,
  LANGUAGE_CARRIER_TYPES,
  TECHNICAL_ID_TYPES,
  languageCodePhrase,
  languageTerseString,
  loadSymbolMapFromText,
  parseLocatableStructuredObject,
  parseTerseDvCodedText,
  propertyTypesFor,
  propertySlotAmbiguous,
  formatPropertyComment,
  shouldEmitPropertyAttribute,
  shouldEmitPropertyComment,
  resolveType,
  shortenTerseString,
  shouldUseTerminologyShortcuts,
  stripInvalidXmlChars,
  MAGNITUDE_STATUS_EXACT_RM,
  MAGNITUDE_STATUS_OPERATORS,
  TERMINOLOGY_FIELD_PROMOTIONS,
  TERMINOLOGY_SHORTCUTS,
} from "./shared.ts";

export {
  buildReverseSymbolMap,
  loadDefaultSymbolMap,
  loadSymbolMap,
  loadSymbolMapFromFileText,
  type ZipehrSymbolVariant,
} from "./symbol_map.ts";

export {
  FLOW_YAML_CONFIG,
  jsonToCompactPlain,
  toPlainObjectCompact,
} from "./compact.ts";

export {
  applyEmojiToCompact,
  applyZipehrShorthands,
  convertObjectDirect,
  convertObjectEhrtslib,
} from "./convert.ts";

export { expandZipehrToCanonical } from "./deserialize.ts";

export {
  detectInputFormat,
  type InputDetectionResult,
  parseZipehrText,
  parseZipehrTextWithMeta,
  type ZipehrParseResult,
  type ZipehrVariant,
} from "./detect.ts";

export {
  stripZipehrJsonSchemaProperty,
  stripZipehrYamlSchemaDirective,
  warnMissingZipehrSchema,
  warnMismatchedZipehrSchema,
  ZIPEHR_SCHEMA_URL,
  ZIPEHR_YAML_SCHEMA_DIRECTIVE,
} from "./schema.ts";

export { flowFormat } from "./flow_format.ts";

export {
  buildLocatableTitleFromCanonical,
  ensureLetterCodeMapLoaded,
  serializeCanonicalToXhtml,
  serializeZipehrPlainToXhtml,
  UnsupportedZipehrXhtmlTypeError,
  wrapFhirNarrative,
  ZIPEHR_XHTML_VERSION_URI,
} from "./xhtml_serialize.ts";

export {
  xhtmlElementToZipehrObject,
  zipehrXhtmlToCanonical,
  zipehrXhtmlToLetterObject,
} from "./xhtml_deserialize.ts";

export {
  classFromRmType,
  getLetterCodeReverseMap,
  knownLetterClassTokens,
  loadLetterCodeMap,
  rmTypeFromClass,
} from "./letter_codes.ts";

export {
  escapeTitleValue,
  formatLocatableTitle,
  formatTitleWithProperty,
  parseLocatableTitle,
  splitTitlePairs,
  splitTitlePropertyPrefix,
  TITLE_PROPERTY_DELIMITER,
  unescapeTitleValue,
  type LocatableTitleFields,
  type TitleSymbolVariant,
} from "./title_grammar.ts";

export {
  rmToCanonicalPlain,
  serializeToHtml5Variant,
  serializeToJZipehr,
  serializeToXZipehr,
  serializeToYZipehr,
  serializeToZipehrHtml5,
  serializeZipehrPlainToJson,
  serializeZipehrPlainToYaml,
  type Html5Dialect,
  type Html5Layout,
  type Html5SerializeOptions,
  type RmPropertyEmitMode,
  type XhtmlSerializeOptions,
  type ZipehrOutputVariant,
  zipehrTextToCanonical,
} from "./serializer.ts";

export {
  serializeCanonicalToHtml5,
  ZIPEHR_HTML5_FMT_TOKEN,
  ZIPEHR_HTML5_URI,
} from "./html5_serialize.ts";

export {
  detectHtml5Dialect,
  looksLikeZipehrHtml5,
  zipehrHtml5ToCanonical,
} from "./html5_deserialize.ts";

export {
  OPT_HTML5_FMT_TOKEN,
  OPT_HTML5_URI,
  optTagForType,
  serializeOperationalTemplateToHtml5,
  serializeToOptHtml5Variant,
  type OptHtml5Dialect,
  type OptHtml5Layout,
  type OptHtml5SerializeOptions,
} from "./opt_html5_serialize.ts";

export {
  detectOptHtml5Dialect,
  looksLikeOptHtml5,
  optHtml5ElementToPlain,
  optHtml5ToPlain,
  resolveOptTag,
} from "./opt_html5_deserialize.ts";

export {
  hydrateOptHtml5,
  wrapOptHtml5PreviewDocument,
  type OptHydrateMode,
  type OptHydrateOptions,
} from "./opt_html5_hydrate.ts";

export {
  composeQuietStructureCss,
  stripCssImports,
  ZIP_QUIET_STRUCTURE_CSS,
  ZIP_QUIET_PREVIEW_SCRIPT,
  ZIP_QUIET_CONTAINER_TAGS,
  ZIP_QUIET_TECH_TAGS,
  buildZipehrPreviewDocument,
  type ZipehrPreviewDocumentOptions,
} from "./css/compose_quiet_css.ts";

export {
  annotationKeyMatchesFilter,
  DATA_ANTN_PREFIX,
  filterAnnotationRecord,
  isZipEhrTemplatePresentationHtmlAttr,
  OPT_ALIAS_ATTR,
  OPT_VISIBILITY_ATTR,
  RM_ALIAS_ATTR,
  RM_VISIBILITY_ATTR,
  ZIP_ANNOTATION_FILTER_DOCS_PATH,
  normalizeAnnotationKeySlug,
  type PresentationIndex,
  resetAnnotationSlugCollisionWarnForTests,
  setAnnotationSlugCollisionWarnForTests,
} from "./template_annotations.ts";

export {
  resolveZipEhrTemplatePresentation,
  type ZipEhrTemplatePresentationContext,
  type ZipEhrTemplatePresentationSource,
} from "./template_presentation_input.ts";

export {
  createZipEhrDisplayLocalizer,
  type ZipEhrDisplayLocalizer,
} from "./display_l10n.ts";
