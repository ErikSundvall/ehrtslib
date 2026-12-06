/**
 * openEHR Web Template and simplified format (FLAT / STRUCTURED) types.
 * @see openehr://guides/specs/its-rest-simplified_formats
 * @see docs/vendor/simplified_formats.md
 */

/**
 * FLAT dialect. `"ehrtslib"` (default) follows the ITS-REST simplified
 * formats specification as ehrtslib reads it. `"ehrbase"` follows what the
 * EHRbase openEHR SDK builds and accepts: its Web Template node ids and its
 * FLAT input leniency. Use the same dialect for the Web Template and the
 * FLAT reader. See docs/SIMPLIFIED_FORMATS.md "EHRbase dialect".
 */
export type FlatDialect = "ehrtslib" | "ehrbase";

export interface WebTemplateInputListItem {
  value: string;
  label?: string;
  localizedLabels?: Record<string, string>;
  localizedDescriptions?: Record<string, string>;
  validation?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface WebTemplateInput {
  type: string;
  /**
   * Pipe suffix for the flat key (e.g. "magnitude"). Absent/undefined means
   * the value is written on the bare path key (no `|suffix`), per the
   * simplified formats spec (e.g. DV_TEXT, DV_DATE_TIME, DV_COUNT).
   */
  suffix?: string;
  validation?: Record<string, unknown>;
  list?: WebTemplateInputListItem[];
  /** True when a coded list is open (free text allowed via `|other`). */
  listOpen?: boolean;
  terminology?: string;
  defaultValue?: unknown;
}

/** An RM object without a Web Template node of its own (spec "Level Removal"). */
export interface CollapsedRmObject {
  rmType: string;
  name?: string;
  localizedNames?: Record<string, string>;
}

export interface WebTemplateNode {
  id: string;
  name?: string;
  localizedName?: string;
  rmType: string;
  nodeId?: string;
  min: number;
  /** -1 = unbounded */
  max: number;
  aqlPath: string;
  inContext?: boolean;
  /**
   * ehrtslib extension, set with `dialect: "ehrbase"` when the template
   * constrains the node's `name` to one coded text: the FLAT reader then
   * writes the name as a DV_CODED_TEXT with this code.
   */
  nameCode?: { terminology: string; code: string };
  dependsOn?: string[];
  inputs?: WebTemplateInput[];
  children?: WebTemplateNode[];
  localizedNames?: Record<string, string>;
  localizedDescriptions?: Record<string, string>;
  annotations?: Record<string, unknown>;
  termBindings?: Record<string, { value?: string; terminologyId?: string }>;
  /**
   * ehrtslib extension, set on the tree root only: RM objects that the
   * simplified formats collapse (HISTORY, a single EVENT, ITEM_STRUCTUREs),
   * keyed by AQL path. FLAT/STRUCTURED → RM uses it for their RM type and
   * name. Optional; without it the deserializer falls back to RM defaults.
   */
  collapsed?: Record<string, CollapsedRmObject>;
}

export interface WebTemplate {
  templateId: string;
  semVer?: string;
  version?: string;
  defaultLanguage: string;
  languages?: string[];
  tree: WebTemplateNode;
}

/**
 * FLAT payload. Values are primitives; `|raw` keys may carry embedded
 * canonical JSON objects.
 */
export type FlatValue =
  | string
  | number
  | boolean
  | null
  | Record<string, unknown>;

export type FlatPayload = Record<string, FlatValue>;

export interface SimplifiedValidationMessage {
  path: string;
  message: string;
  severity: "error" | "warning";
  /** JSON Pointer into the original JSON source when `jsonSource` was provided. */
  jsonPointer?: string;
  /** 1-based line in the original JSON source (when available). */
  sourceLine?: number;
  /** 1-based column in the original JSON source (when available). */
  sourceColumn?: number;
  /** True when the location points to the nearest existing ancestor because the path is missing. */
  sourceIsAncestor?: boolean;
  /** Target-format path (e.g. FLAT key or `ctx/...`) where the value is or belongs. */
  targetPath?: string;
  /** Concise example snippet showing approximately what missing content should look like. */
  expectedExample?: string;
}

export interface FlatValidationResult {
  valid: boolean;
  errors: SimplifiedValidationMessage[];
  warnings: SimplifiedValidationMessage[];
}
