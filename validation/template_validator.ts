/**
 * Validation Framework for openEHR Templates
 * 
 * Validates RM instances against operational templates/archetypes.
 * Following PRD Option 1: External Validator (non-intrusive).
 */

import * as openehr_am from "../am/openehr_am.ts";
import { isSubtypeOf } from "../meta/mod.ts";
import { TypeRegistry } from "../serialization/common/type_registry.ts";
import {
  enrichValidationMessagesWithSource,
  type ValidationSourceFormat,
} from "./source_location.ts";
import type { WebTemplate } from "../serialization/simplified/types.ts";
import { UcumService } from "../term/ucum_service.ts";
import { IntervalValidator } from "./interval_validator.ts";
import { instanceRmType } from "./rm_type.ts";
import { RMSpecificationValidator } from "./rm_specification_validator.ts";
import { collectArchetypeAssertions } from "./archetype_rules.ts";
import { InvariantEvaluator } from "./invariant_evaluator.ts";
import {
  isQuantityTupleColumns,
  tupleColumnNames,
  validateAttributeTuples,
} from "../parser/attribute_tuple_support.ts";
import {
  inOrderedRange,
  matchesAdlTemporalPattern,
} from "./temporal_pattern.ts";
import { termScopeOf } from "../generation/term_scope.ts";
import { parseTermBinding } from "../generation/term_binding.ts";

/**
 * Validation result
 */
export interface ValidationResult {
  valid: boolean;
  errors: ValidationMessage[];
  warnings: ValidationMessage[];
}

/**
 * Validation message
 */
export interface ValidationMessage {
  /** RM instance JSON path (e.g. `/data/events[0]/`). */
  path: string;
  /** Constraint path in archetype definition (ADL path when known; otherwise same as `path`). */
  archetypePath?: string;
  message: string;
  severity: "error" | "warning" | "info";
  constraintType: string;
  /** JSON Pointer into the original source when `jsonSource` was provided to `validate`. */
  jsonPointer?: string;
  /** 1-based line in the original JSON source (when available). */
  sourceLine?: number;
  /** 1-based column in the original JSON source (when available). */
  sourceColumn?: number;
  /**
   * True when `sourceLine`/`sourceColumn`/`jsonPointer` point to the nearest
   * existing ancestor container because the failing path is missing from the source.
   */
  sourceIsAncestor?: boolean;
  /**
   * Target-format path where the error or missing content belongs
   * (e.g. FLAT key `my_template/blood_pressure/systolic|unit` or `ctx/setting`).
   */
  targetPath?: string;
  /**
   * Concise example of what the missing content should approximately look like
   * in the target format (`canonical-json`, `flat-json`, or `structured-json`).
   */
  expectedExample?: string;
  /** Node id (or archetype id for an archetype root) of the constraint the message is about. */
  constraintNodeId?: string;
}

/**
 * Optional per-validation inputs (e.g. original JSON for source mapping).
 */
export interface ValidationOptions {
  /** Original JSON text used to build `rmInstance`; enables source line/column on messages. */
  jsonSource?: string;
  /** Format of `jsonSource` (auto-detected from `jsonSource` when omitted). */
  sourceFormat?: ValidationSourceFormat;
  /** Web Template for mapping RM paths to FLAT / STRUCTURED paths and generating missing-content examples. */
  webTemplate?: WebTemplate;
  /** Attach `expectedExample` snippets for missing-content errors (default `true` when `jsonSource` or `webTemplate` is passed). */
  includeMissingHints?: boolean;
}

/**
 * Validation configuration
 */
export interface ValidationConfig {
  failFast?: boolean;
  requiredOnly?: boolean;
  maxDepth?: number;
  validateUnits?: boolean;              // Enable UCUM unit validation
  validateTerminology?: boolean;        // Enable terminology validation
  useTypeRegistry?: boolean;            // Use TypeRegistry for type resolution
  validateIntervals?: boolean;          // Enable DV_INTERVAL validation
  validateRMSpecification?: boolean;    // Enable RM specification constraints
  validateInvariants?: boolean;         // Evaluate archetype rules (not RM invariants)
  /**
   * Attributes that are not in the RM are errors when true, warnings when
   * false (default). Passed to RM specification validation.
   */
  strict?: boolean;
}

/**
 * Main template validator
 */
export class TemplateValidator {
  private config: ValidationConfig;
  private occurrenceValidator: OccurrenceValidator;
  private cardinalityValidator: CardinalityValidator;
  private primitiveValidator: PrimitiveValidator;
  private terminologyValidator?: TerminologyValidator;
  private ucumService?: UcumService;
  private intervalValidator?: IntervalValidator;
  private rmSpecValidator?: RMSpecificationValidator;
  /** Paths already checked for UCUM during the current `validate()` call. */
  private ucumPathsChecked = new Set<string>();
  /** Active archetype / occurrence scopes for rubric lookup during `validate()`. */
  private rubricArchetypeStack: string[] = [];
  constructor(config?: ValidationConfig) {
    this.config = {
      failFast: false,
      requiredOnly: false,
      maxDepth: 100,
      validateUnits: true,
      validateTerminology: true,
      useTypeRegistry: true,
      validateIntervals: true,
      validateRMSpecification: true,
      validateInvariants: true,
      ...config,
    };
    
    this.occurrenceValidator = new OccurrenceValidator();
    this.cardinalityValidator = new CardinalityValidator();
    this.primitiveValidator = new PrimitiveValidator();
    
    if (this.config.validateTerminology) {
      this.terminologyValidator = new TerminologyValidator();
    }
    
    if (this.config.validateUnits) {
      this.ucumService = new UcumService();
    }
    
    if (this.config.validateIntervals) {
      this.intervalValidator = new IntervalValidator();
    }
    
    if (this.config.validateRMSpecification) {
      this.rmSpecValidator = new RMSpecificationValidator(true, {
        strict: this.config.strict === true,
      });
    }
  }

  /**
   * Initialize async dependencies (UCUM service).
   *
   * `validate()` is synchronous; until this resolves, unit checks use a
   * syntax-oriented UCUM fallback in {@link UcumService}. Call `await
   * validator.initialize()` when full `@lhncbc/ucum-lhc` validation is
   * required (recommended whenever `validateUnits` is enabled).
   */
  async initialize(): Promise<void> {
    if (this.ucumService) {
      try {
        await this.ucumService.initialize();
      } catch (e) {
        console.warn("Failed to initialize UCUM service:", e);
      }
    }
  }

  /**
   * Validate an RM instance against a template
   */
  validate(
    rmInstance: any,
    template: openehr_am.OPERATIONAL_TEMPLATE | openehr_am.ARCHETYPE,
    options?: ValidationOptions,
  ): ValidationResult {
    const errors: ValidationMessage[] = [];
    const warnings: ValidationMessage[] = [];
    this.ucumPathsChecked.clear();
    this.rubricArchetypeStack = [];
    if (this.terminologyValidator) {
      const language = compositionLanguage(rmInstance, template);
      this.terminologyValidator.setRubricContext({
        language,
        lookup: (code) =>
          lookupTemplateRubric(
            template,
            code,
            language,
            this.rubricArchetypeStack,
          ),
        boundCode: (terminology, localCode) =>
          lookupTemplateBoundCode(
            template,
            terminology,
            localCode,
            this.rubricArchetypeStack,
          ),
      });
    }
    // Validate against definition
    if (!template.definition) {
      errors.push({
        path: "/",
        message: "Template has no definition",
        severity: "error",
        constraintType: "structure",
      });
    } else {
      this.validateNode(
        rmInstance,
        template.definition,
        "/",
        errors,
        warnings,
        0,
        template.definition.rm_type_name,
      );
    }

    if (this.config.validateUnits && this.ucumService) {
      this.validateRemainingUcum(rmInstance, "/", errors, warnings);
    }

    if (this.config.validateRMSpecification && this.rmSpecValidator) {
      const rmMsgs = this.rmSpecValidator.validateInstance(
        rmInstance,
        template.definition?.rm_type_name,
        "/",
      );
      for (const m of rmMsgs) {
        m.archetypePath = m.archetypePath ?? m.path;
      }
      errors.push(...rmMsgs.filter((m) => m.severity === "error"));
      warnings.push(...rmMsgs.filter((m) => m.severity === "warning"));
    }

    const archetypeRules = this.config.validateInvariants
      ? collectArchetypeAssertions(template)
      : [];
    if (archetypeRules.length) {
      const invariantMsgs = new InvariantEvaluator({
        definition: template.definition,
      }).validateInvariants(
        rmInstance,
        archetypeRules,
        template.definition,
      );
      errors.push(...invariantMsgs.filter((m) => m.severity === "error"));
      warnings.push(...invariantMsgs.filter((m) => m.severity === "warning"));
    }

    if (
      options?.jsonSource || options?.webTemplate ||
      options?.includeMissingHints
    ) {
      enrichValidationMessagesWithSource([...errors, ...warnings], {
        jsonSource: options.jsonSource,
        sourceFormat: options.sourceFormat,
        webTemplate: options.webTemplate,
        template,
        rmInstance,
        includeMissingHints: options.includeMissingHints,
      });
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Validate one node against its `C_OBJECT` (the quick check after a
   * Contribution Builder operation). Callers filter the messages; this does
   * not walk the rest of the composition.
   */
  validateObject(
    rmNode: unknown,
    cObject: openehr_am.C_OBJECT,
    path = "/",
  ): ValidationResult {
    const errors: ValidationMessage[] = [];
    const warnings: ValidationMessage[] = [];
    this.ucumPathsChecked.clear();
    this.validateNode(
      rmNode,
      cObject,
      path,
      errors,
      warnings,
      0,
      cObject.rm_type_name,
    );
    return { valid: errors.length === 0, errors, warnings };
  }

  private validateNode(
    rmNode: any,
    cObject: openehr_am.C_OBJECT,
    path: string,
    errors: ValidationMessage[],
    warnings: ValidationMessage[],
    depth: number,
    parentRmType?: string,
  ): void {
    const rubricScope = this.pushRubricArchetypeScope(cObject);
    try {
      this.validateNodeScoped(
        rmNode,
        cObject,
        path,
        errors,
        warnings,
        depth,
        parentRmType,
      );
    } finally {
      this.popRubricArchetypeScope(rubricScope);
    }
  }

  private pushRubricArchetypeScope(
    cObject: openehr_am.C_OBJECT,
  ): string | undefined {
    if (
      cObject instanceof openehr_am.C_ARCHETYPE_ROOT &&
      typeof cObject.archetype_ref === "string" &&
      cObject.archetype_ref
    ) {
      const scope = termScopeOf(cObject) ?? cObject.archetype_ref;
      this.rubricArchetypeStack.push(scope);
      return scope;
    }
    return undefined;
  }

  private popRubricArchetypeScope(scope: string | undefined): void {
    if (!scope) return;
    const top = this.rubricArchetypeStack[this.rubricArchetypeStack.length - 1];
    if (top === scope) this.rubricArchetypeStack.pop();
  }

  private validateNodeScoped(
    rmNode: any,
    cObject: openehr_am.C_OBJECT,
    path: string,
    errors: ValidationMessage[],
    warnings: ValidationMessage[],
    depth: number,
    parentRmType?: string,
  ): void {
    if (depth > (this.config.maxDepth || 100)) {
      warnings.push({
        path,
        archetypePath: path,
        message: "Maximum validation depth exceeded",
        severity: "warning",
        constraintType: "depth",
      });
      return;
    }

    // Validate type match using TypeRegistry if enabled.
    // Primitive RM types (INTEGER, STRING, …) constrain leaf values, not
    // `_type` tags. Constrained RM classes accept instances of subtypes
    // (POINT_EVENT satisfies EVENT; DV_CODED_TEXT satisfies DV_TEXT).
    if (this.config.useTypeRegistry && cObject.rm_type_name && rmNode) {
      const expected = cObject.rm_type_name;
      if (!isPrimitiveRmType(expected)) {
        const actualType = this.getTypeName(rmNode);
        if (
          actualType &&
          actualType !== expected &&
          !isSubtypeOf(actualType, expected)
        ) {
          errors.push({
            path,
            archetypePath: path,
            message: `Type mismatch: expected ${expected}, got ${actualType}`,
            severity: "error",
            constraintType: "type",
          });
        }
      }
    }

    if (
      cObject instanceof openehr_am.C_ARCHETYPE_ROOT &&
      rmNode &&
      typeof cObject.archetype_ref === "string" &&
      cObject.archetype_ref
    ) {
      const instanceId = typeof rmNode.archetype_node_id === "string"
        ? rmNode.archetype_node_id
        : undefined;
      if (
        instanceId &&
        looksLikeArchetypeId(instanceId) &&
        instanceId !== cObject.archetype_ref
      ) {
        errors.push({
          path,
          archetypePath: path,
          message:
            `archetype_node_id "${instanceId}" does not match template archetype "${cObject.archetype_ref}"`,
          severity: "error",
          constraintType: "archetype_id",
        });
      }
    }

    // Validate occurrences
    if (cObject.occurrences) {
      const msgs = this.occurrenceValidator.validate(rmNode, cObject, path);
      const nodeId = cObject instanceof openehr_am.C_ARCHETYPE_ROOT
        ? cObject.archetype_ref
        : cObject.node_id;
      if (nodeId) for (const m of msgs) m.constraintNodeId = nodeId;
      errors.push(...msgs.filter(m => m.severity === "error"));
      warnings.push(...msgs.filter(m => m.severity === "warning"));
    }

    // Validate primitive constraints. Legacy OPT XML wraps C_INTEGER/C_STRING
    // inside C_PRIMITIVE_OBJECT.item; AOM2 C_TERMINOLOGY_CODE also extends
    // C_PRIMITIVE_OBJECT and is handled by TerminologyValidator instead.
    if (
      isPrimitiveConstraint(cObject) &&
      rmNode !== null && rmNode !== undefined
    ) {
      const msgs = this.primitiveValidator.validate(rmNode, cObject, path, {
        parentRmType,
      });
      errors.push(...msgs.filter((m) => m.severity === "error"));
      warnings.push(...msgs.filter((m) => m.severity === "warning"));
    }

    if (cObject instanceof openehr_am.C_QUANTITY && rmNode) {
      const msgs = validateQuantityConstraint(rmNode, cObject, path);
      errors.push(...msgs.filter((m) => m.severity === "error"));
      warnings.push(...msgs.filter((m) => m.severity === "warning"));
    }

    if (cObject instanceof openehr_am.C_ORDINAL && rmNode) {
      const msgs = validateOrdinalConstraint(rmNode, cObject, path);
      errors.push(...msgs.filter((m) => m.severity === "error"));
      warnings.push(...msgs.filter((m) => m.severity === "warning"));
    }

    if (cObject instanceof openehr_am.C_SCALE && rmNode) {
      const msgs = validateOrdinalConstraint(rmNode, cObject as openehr_am.C_ORDINAL, path);
      errors.push(...msgs.filter((m) => m.severity === "error"));
      warnings.push(...msgs.filter((m) => m.severity === "warning"));
    }

    const attributeTuples = (cObject as {
      attribute_tuples?: openehr_am.C_ATTRIBUTE_TUPLE[];
    }).attribute_tuples;
    if (attributeTuples?.length && rmNode) {
      const general = attributeTuples.filter((tuple) => {
        const cols = tupleColumnNames(tuple);
        if (cObject instanceof openehr_am.C_QUANTITY && isQuantityTupleColumns(cols)) {
          return false;
        }
        if (
          cObject instanceof openehr_am.C_ORDINAL &&
          cols.includes("value") &&
          cols.includes("symbol")
        ) {
          return false;
        }
        if (
          cObject instanceof openehr_am.C_SCALE &&
          cols.includes("value") &&
          cols.includes("symbol")
        ) {
          return false;
        }
        return true;
      });
      if (general.length) {
        const tupleMsgs = validateAttributeTuples(
          rmNode as Record<string, unknown>,
          general,
          path,
        );
        for (const m of tupleMsgs) {
          errors.push({ ...m, severity: "error" });
        }
      }
    }

    // Validate UCUM units once per DV_QUANTITY at this template node (no subtree walk).
    if (this.config.validateUnits && this.ucumService && rmNode) {
      const qtyConstraint = cObject instanceof openehr_am.C_QUANTITY
        ? cObject
        : undefined;
      const actualType = this.getTypeName(rmNode) ?? cObject.rm_type_name;
      if (actualType === "DV_QUANTITY") {
        const unitMsgs = this.validateUcumQuantity(
          rmNode,
          path,
          qtyConstraint,
        );
        errors.push(...unitMsgs.filter((m) => m.severity === "error"));
        warnings.push(...unitMsgs.filter((m) => m.severity === "warning"));
      }
    }

    // Validate terminology if enabled
    if (this.config.validateTerminology && this.terminologyValidator && rmNode) {
      const termMsgs = this.terminologyValidator.validate(rmNode, cObject, path);
      errors.push(...termMsgs.filter(m => m.severity === "error"));
      warnings.push(...termMsgs.filter(m => m.severity === "warning"));
    }

    // Validate intervals if enabled
    if (this.config.validateIntervals && this.intervalValidator && rmNode) {
      const intervalMsgs = this.intervalValidator.validate(rmNode, path);
      errors.push(...intervalMsgs.filter(m => m.severity === "error"));
      warnings.push(...intervalMsgs.filter(m => m.severity === "warning"));
    }

    // Validate RM specification constraints if enabled (parent RM type + attribute name)
    if (
      this.config.validateRMSpecification && this.rmSpecValidator && rmNode &&
      parentRmType
    ) {
      const pathParts = path.split("/").filter(Boolean);
      const attributeName = pathParts[pathParts.length - 1]?.replace(/\[\d+\]$/, "");
      if (attributeName && !/^\d+$/.test(attributeName)) {
        const rmSpecMsgs = this.rmSpecValidator.validate(
          rmNode,
          parentRmType,
          attributeName,
          path,
        );
        for (const m of rmSpecMsgs) {
          m.archetypePath = m.archetypePath ?? path;
        }
        errors.push(...rmSpecMsgs.filter((m) => m.severity === "error"));
        warnings.push(...rmSpecMsgs.filter((m) => m.severity === "warning"));
      }
    }

    // Validate complex object
    if (cObject instanceof openehr_am.C_COMPLEX_OBJECT && rmNode) {
      this.validateComplexObject(
        rmNode,
        cObject,
        path,
        errors,
        warnings,
        depth,
      );
    }
  }

  private validateComplexObject(
    rmNode: any,
    cObject: openehr_am.C_COMPLEX_OBJECT,
    path: string,
    errors: ValidationMessage[],
    warnings: ValidationMessage[],
    depth: number,
  ): void {
    if (!cObject.attributes) return;

    for (const cAttribute of cObject.attributes) {
      const attrName = cAttribute.rm_attribute_name;
      if (!attrName) continue;

      const rawValue = rmNode[attrName];
      if (shouldSkipTemplateAttributeValidation(cObject.rm_type_name, attrName, rawValue)) {
        continue;
      }
      const rmValue = rawValue;
      const attrPath = `${path}${attrName}/`;
      const existence = (
        cAttribute as { existence?: { lower?: number } }
      ).existence;

      if (existence && (existence.lower ?? 0) > 0) {
        const missing = !isPresentRmAttributeValue(rmValue);
        if (missing) {
          errors.push({
            path: attrPath,
            archetypePath: attrPath,
            message: `Required attribute missing: ${attrName}`,
            severity: "error",
            constraintType: "existence",
          });
        }
      }

      const members = Array.isArray(rmValue)
        ? rmValue
        : (isPresentRmAttributeValue(rmValue) ? [rmValue] : []);
      if (
        cAttribute instanceof openehr_am.C_MULTIPLE_ATTRIBUTE ||
        Array.isArray(rmValue)
      ) {
        const msgs = this.cardinalityValidator.validate(
          members,
          cAttribute,
          attrPath,
        );
        errors.push(...msgs.filter((m) => m.severity === "error"));
        warnings.push(...msgs.filter((m) => m.severity === "warning"));
      }

      const children = cAttribute.children ?? [];
      if (!children.length) continue;

      if (Array.isArray(rmValue)) {
        rmValue.forEach((item, i) => {
          const child = matchConstraintChild(children, item) ?? children[0];
          this.validateNode(
            item,
            child,
            appendArrayIndex(attrPath, i),
            errors,
            warnings,
            depth + 1,
            cObject.rm_type_name,
          );
        });
      } else if (isPresentRmAttributeValue(rmValue)) {
        const child = matchConstraintChild(children, rmValue) ?? children[0];
        this.validateNode(
          rmValue,
          child,
          attrPath,
          errors,
          warnings,
          depth + 1,
          cObject.rm_type_name,
        );
      }
      // When the attribute is absent, existence/cardinality on the attribute
      // itself is enough; do not descend into child constraints (#198, #200).
    }
  }

  /**
   * UCUM check for a single DV_QUANTITY instance at `path`.
   * When the template lists the unit in C_DV_QUANTITY, invalid UCUM is a warning only.
   */
  private validateUcumQuantity(
    rmNode: any,
    path: string,
    cQuantity?: openehr_am.C_QUANTITY,
  ): ValidationMessage[] {
    const messages: ValidationMessage[] = [];
    if (!rmNode || typeof rmNode !== "object") return messages;
    const units = rmNode.units;
    if (typeof units !== "string" || !units) return messages;
    this.ucumPathsChecked.add(path);

    const validationResult = this.ucumService!.validate(units);
    if (!validationResult || validationResult.status !== "invalid") {
      return messages;
    }

    const list = (cQuantity as { list?: Array<{ units?: string }> } | undefined)
      ?.list ?? [];
    const allowedUnits = list
      .map((item) => item.units)
      .filter((u): u is string => typeof u === "string" && u.length > 0);
    const inTemplateList = allowedUnits.length > 0 && allowedUnits.includes(units);

    const detail = validationResult.msg
      ? `: ${validationResult.msg.join(", ")}`
      : "";
    const message = inTemplateList
      ? `Unit "${units}" is allowed by the template C_DV_QUANTITY constraint but is not valid UCUM${detail}`
      : `Invalid UCUM unit: "${units}"${detail}`;

    messages.push({
      path,
      archetypePath: path,
      message,
      severity: inTemplateList ? "warning" : "error",
      constraintType: "ucum",
    });
    return messages;
  }

  /** Strict UCUM for DV_QUANTITY nodes not reached by template-guided validation. */
  private validateRemainingUcum(
    rmValue: unknown,
    path: string,
    errors: ValidationMessage[],
    warnings: ValidationMessage[],
  ): void {
    if (rmValue == null || typeof rmValue !== "object") return;
    if (Array.isArray(rmValue)) return;

    const rec = rmValue as Record<string, unknown>;
    const type = instanceRmType(rec);
    if (type === "DV_QUANTITY" && !this.ucumPathsChecked.has(path)) {
      const msgs = this.validateUcumQuantity(rec, path, undefined);
      errors.push(...msgs.filter((m) => m.severity === "error"));
      warnings.push(...msgs.filter((m) => m.severity === "warning"));
    }

    for (const [key, val] of Object.entries(rec)) {
      if (key === "_type" || val == null || typeof val !== "object") continue;
      const attrPath = path.endsWith("/") ? `${path}${key}/` : `${path}/${key}/`;
      if (Array.isArray(val)) {
        val.forEach((item, i) => {
          this.validateRemainingUcum(
            item,
            appendArrayIndex(attrPath, i),
            errors,
            warnings,
          );
        });
      } else {
        this.validateRemainingUcum(val, attrPath, errors, warnings);
      }
    }
  }

  private getTypeName(instance: any): string | undefined {
    return TypeRegistry.getTypeNameFromInstance(instance);
  }
}

function appendArrayIndex(attrPath: string, index: number): string {
  const base = attrPath.endsWith("/") ? attrPath.slice(0, -1) : attrPath;
  return `${base}[${index}]/`;
}

/**
 * Occurrence constraint validator
 */
export class OccurrenceValidator {
  validate(
    rmValue: any,
    cObject: openehr_am.C_OBJECT,
    path: string
  ): ValidationMessage[] {
    const messages: ValidationMessage[] = [];
    if (!cObject.occurrences) return messages;

    const exists = rmValue !== null && rmValue !== undefined;
    const lower = cObject.occurrences.lower || 0;
    const upper = cObject.occurrences.upper;

    if (lower > 0 && !exists) {
      messages.push({
        path,
        message: `Required attribute missing (min: ${lower})`,
        severity: "error",
        constraintType: "occurrence",
      });
    }

    if (exists && upper !== undefined) {
      const count = Array.isArray(rmValue) ? rmValue.length : 1;
      if (count > upper) {
        messages.push({
          path,
          message: `Too many occurrences: ${count} (max: ${upper})`,
          severity: "error",
          constraintType: "occurrence",
        });
      }
    }

    return messages;
  }
}

/**
 * Cardinality constraint validator
 */
export class CardinalityValidator {
  validate(
    rmValue: any[],
    cAttribute: openehr_am.C_ATTRIBUTE,
    path: string,
  ): ValidationMessage[] {
    const messages: ValidationMessage[] = [];
    const members = Array.isArray(rmValue) ? rmValue : [];
    const card = (cAttribute as openehr_am.C_MULTIPLE_ATTRIBUTE).cardinality;
    const interval = card && typeof card === "object"
      ? (card as { interval?: { lower?: number; upper?: number; upper_unbounded?: boolean } }).interval
      : undefined;
    if (!interval) return messages;

    const count = members.length;
    const lower = interval.lower ?? 0;
    const upper = interval.upper_unbounded ? undefined : interval.upper;
    if (count < lower) {
      messages.push({
        path,
        message: `Cardinality ${count} below minimum: ${lower}`,
        severity: "error",
        constraintType: "cardinality",
      });
    }
    if (upper !== undefined && count > upper) {
      messages.push({
        path,
        message: `Cardinality ${count} above maximum: ${upper}`,
        severity: "error",
        constraintType: "cardinality",
      });
    }
    return messages;
  }
}

/**
 * Primitive constraint validator with detailed constraints
 */
export class PrimitiveValidator {
  validate(
    rmValue: any,
    cObject: unknown,
    path: string,
    context?: { parentRmType?: string },
  ): ValidationMessage[] {
    const messages: ValidationMessage[] = [];
    const constraint = unwrapPrimitiveConstraint(cObject);
    const value = extractPrimitiveValue(rmValue);
    // DV_BOOLEAN.value is a boolean even when the OPT has no constraint, or
    // when an older export stored `True` as a C_STRING pattern (#313, #314).
    if (
      typeof value === "boolean" &&
      (isBooleanCarrier(context?.parentRmType) ||
        isBooleanCarrier((cObject as { rm_type_name?: string }).rm_type_name) ||
        isBooleanLiteralConstraint(constraint))
    ) {
      this.applyBooleanAllowance(value, constraint, path, messages);
      return messages;
    }
    if (!constraint) return messages;

    if (constraint instanceof openehr_am.C_STRING) {
      this.validateString(value, constraint, path, messages);
    } else if (constraint instanceof openehr_am.C_INTEGER) {
      this.validateInteger(value, constraint, path, messages);
    } else if (constraint instanceof openehr_am.C_REAL) {
      this.validateReal(value, constraint, path, messages);
    } else if (constraint instanceof openehr_am.C_BOOLEAN) {
      this.validateBoolean(value, constraint, path, messages);
    } else if (
      constraint instanceof openehr_am.C_DATE ||
      constraint instanceof openehr_am.C_TIME ||
      constraint instanceof openehr_am.C_DATE_TIME ||
      constraint instanceof openehr_am.C_DURATION
    ) {
      this.validateTemporal(value, constraint, path, messages);
    }

    return messages;
  }

  private validateString(
    value: any,
    constraint: openehr_am.C_STRING,
    path: string,
    messages: ValidationMessage[]
  ): void {
    if (typeof value !== "string") {
      messages.push({
        path,
        message: `Expected string, got ${typeof value}`,
        severity: "error",
        constraintType: "primitive_type",
      });
      return;
    }

    // Check pattern if provided
    if (constraint.pattern) {
      try {
        const regex = new RegExp(constraint.pattern);
        if (!regex.test(value)) {
          messages.push({
            path,
            message: `String "${value}" does not match pattern: ${constraint.pattern}`,
            severity: "error",
            constraintType: "string_pattern",
          });
        }
      } catch (e) {
        messages.push({
          path,
          message: `Invalid regex pattern: ${constraint.pattern}`,
          severity: "warning",
          constraintType: "string_pattern",
        });
      }
    }

    const list = (constraint as { list?: string[] }).list;
    if (list && list.length > 0) {
      if (!list.includes(value)) {
        messages.push({
          path,
          message: `String "${value}" not in allowed list: [${list.join(", ")}]`,
          severity: "error",
          constraintType: "string_list",
        });
      }
    }
  }

  private validateInteger(
    value: any,
    constraint: openehr_am.C_INTEGER,
    path: string,
    messages: ValidationMessage[]
  ): void {
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      messages.push({
        path,
        message: `Expected integer, got ${typeof value}`,
        severity: "error",
        constraintType: "primitive_type",
      });
      return;
    }

    if (constraint.range && !inOrderedRange(value, constraint.range as RangeLike)) {
      messages.push({
        path,
        message: `Integer ${value} not in range`,
        severity: "error",
        constraintType: "integer_range",
      });
    }

    const list = (constraint as { list?: number[] }).list;
    if (list && list.length > 0 && !list.includes(value)) {
      messages.push({
        path,
        message: `Integer ${value} not in allowed list: [${list.join(", ")}]`,
        severity: "error",
        constraintType: "integer_list",
      });
    }
  }

  private validateReal(
    value: any,
    constraint: openehr_am.C_REAL,
    path: string,
    messages: ValidationMessage[]
  ): void {
    if (typeof value !== 'number') {
      messages.push({
        path,
        message: `Expected number, got ${typeof value}`,
        severity: "error",
        constraintType: "primitive_type",
      });
      return;
    }

    if (constraint.range && !inOrderedRange(value, constraint.range as RangeLike)) {
      messages.push({
        path,
        message: `Real ${value} not in range`,
        severity: "error",
        constraintType: "real_range",
      });
    }

    const list = (constraint as { list?: number[] }).list;
    if (list && list.length > 0 && !list.includes(value)) {
      messages.push({
        path,
        message: `Real ${value} not in allowed list: [${list.join(", ")}]`,
        severity: "error",
        constraintType: "real_list",
      });
    }
  }

  private validateBoolean(
    value: any,
    constraint: openehr_am.C_BOOLEAN,
    path: string,
    messages: ValidationMessage[]
  ): void {
    if (typeof value !== 'boolean') {
      messages.push({
        path,
        message: `Expected boolean, got ${typeof value}`,
        severity: "error",
        constraintType: "primitive_type",
      });
      return;
    }
    this.applyBooleanFlags(
      value,
      constraint.true_valid !== false,
      constraint.false_valid !== false,
      path,
      messages,
    );
  }

  /**
   * A boolean on DV_BOOLEAN. C_BOOLEAN flags apply. A C_STRING whose pattern
   * or list is only True/False (the pre-#313 OPT shape) applies the same
   * way. Any other constraint, including none, accepts the boolean.
   */
  private applyBooleanAllowance(
    value: boolean,
    constraint: unknown,
    path: string,
    messages: ValidationMessage[],
  ): void {
    if (constraint instanceof openehr_am.C_BOOLEAN) {
      this.applyBooleanFlags(
        value,
        constraint.true_valid !== false,
        constraint.false_valid !== false,
        path,
        messages,
      );
      return;
    }
    const tokens = booleanLiteralTokens(constraint);
    if (tokens) {
      this.applyBooleanFlags(
        value,
        tokens.includes("true"),
        tokens.includes("false"),
        path,
        messages,
      );
    }
  }

  private applyBooleanFlags(
    value: boolean,
    trueValid: boolean,
    falseValid: boolean,
    path: string,
    messages: ValidationMessage[],
  ): void {
    if (!trueValid && value === true) {
      messages.push({
        path,
        message: `Boolean value 'true' is not allowed`,
        severity: "error",
        constraintType: "boolean_constraint",
      });
    }
    if (!falseValid && value === false) {
      messages.push({
        path,
        message: `Boolean value 'false' is not allowed`,
        severity: "error",
        constraintType: "boolean_constraint",
      });
    }
  }

  private validateTemporal(
    value: any,
    constraint:
      | openehr_am.C_DATE
      | openehr_am.C_TIME
      | openehr_am.C_DATE_TIME
      | openehr_am.C_DURATION,
    path: string,
    messages: ValidationMessage[],
  ): void {
    if (typeof value !== "string") {
      messages.push({
        path,
        message: `Expected ISO 8601 string, got ${typeof value}`,
        severity: "error",
        constraintType: "primitive_type",
      });
      return;
    }
    const pattern = (constraint as { pattern?: string }).pattern ??
      (constraint as { pattern_constraint?: string }).pattern_constraint;
    if (pattern && !matchesAdlTemporalPattern(value, pattern)) {
      messages.push({
        path,
        message: `Value "${value}" does not match temporal pattern ${pattern}`,
        severity: "error",
        constraintType: "temporal_pattern",
      });
    }
    const range = (constraint as { range?: RangeLike }).range;
    if (range && !inOrderedRange(value, range)) {
      messages.push({
        path,
        message: `Value "${value}" is outside the constrained range`,
        severity: "error",
        constraintType: "temporal_range",
      });
    }
  }
}

/**
 * Terminology validator
 */
export class TerminologyValidator {
  private rubricContext?: {
    language: string;
    lookup: (code: string) => string | undefined;
    boundCode?: (terminology: string, localCode: string) => string | undefined;
  };

  /**
   * Template rubrics for the composition language, and the template's term
   * bindings (`boundCode`). Cleared when unset.
   */
  setRubricContext(
    context?: {
      language: string;
      lookup: (code: string) => string | undefined;
      boundCode?: (terminology: string, localCode: string) => string | undefined;
    },
  ): void {
    this.rubricContext = context;
  }

  validate(
    rmValue: any,
    cObject: openehr_am.C_OBJECT,
    path: string,
  ): ValidationMessage[] {
    const messages: ValidationMessage[] = [];
    if (!rmValue) return messages;

    if (cObject instanceof openehr_am.C_TERMINOLOGY_CODE) {
      this.validateCodePhrase(rmValue, cObject, path, messages);
      return messages;
    }

    const isCodedText = cObject.rm_type_name === "DV_CODED_TEXT" ||
      (typeof rmValue === "object" && rmValue && "defining_code" in rmValue);
    if (isCodedText) {
      if (rmValue.defining_code) {
        this.validateCodePhrase(
          rmValue.defining_code,
          cObject,
          path,
          messages,
        );
        this.warnRubricMismatch(rmValue, path, messages);
      } else if (cObject.rm_type_name === "DV_CODED_TEXT") {
        messages.push({
          path,
          message: "Missing defining_code in DV_CODED_TEXT",
          severity: "error",
          constraintType: "terminology",
        });
      }
    }

    return messages;
  }

  /**
   * local / openehr DV_CODED_TEXT.value should be the template rubric in the
   * composition language. Mismatch is a warning and is case-sensitive.
   */
  private warnRubricMismatch(
    rmValue: { value?: unknown; defining_code?: unknown },
    path: string,
    messages: ValidationMessage[],
  ): void {
    const ctx = this.rubricContext;
    if (!ctx) return;
    const terminology = terminologyIdOf(rmValue.defining_code);
    const term = terminology?.toLowerCase();
    if (term !== "local" && term !== "openehr") return;
    const code = codeStringOf(rmValue.defining_code);
    if (!code) return;
    if (typeof rmValue.value !== "string" || rmValue.value.length === 0) return;
    const rubric = ctx.lookup(code);
    if (!rubric || rmValue.value === rubric) return;
    const valuePath = path.endsWith("/") ? `${path}value` : `${path}/value`;
    messages.push({
      path: valuePath,
      archetypePath: valuePath,
      message:
        `DV_CODED_TEXT.value "${rmValue.value}" does not match the ${ctx.language} template rubric "${rubric}" for ${terminology}::${code}`,
      severity: "warning",
      constraintType: "term_rubric",
    });
  }

  private validateCodePhrase(
    code: any,
    cObject: openehr_am.C_OBJECT,
    path: string,
    messages: ValidationMessage[],
  ): void {
    const terminologyId = terminologyIdOf(code);
    const codeString = codeStringOf(code);
    if (!terminologyId) {
      messages.push({
        path,
        archetypePath: path,
        message: "Missing terminology_id in coded text",
        severity: "error",
        constraintType: "terminology",
      });
    }
    if (!codeString) {
      messages.push({
        path,
        message: "Missing code_string in coded text",
        severity: "error",
        constraintType: "terminology",
      });
    }

    const runtime = cObject as openehr_am.C_TERMINOLOGY_CODE & {
      code_list?: string[];
      terminology_id?: string;
    };
    const allowed = runtime.code_list?.length
      ? runtime.code_list
      : (runtime.constraint ? [runtime.constraint] : []);
    // Data may carry the openEHR code an allowed local code is bound to, e.g.
    // openehr::433 for `[at9000]` with at9000 → openehr::433 on
    // COMPOSITION.category, where the RM requires openEHR terminology.
    const matchesBoundCode = terminologyId === "openehr" && !!codeString &&
      allowed.some((local) =>
        this.rubricContext?.boundCode?.(terminologyId, local) === codeString
      );
    if (runtime.terminology_id && terminologyId && !matchesBoundCode) {
      if (runtime.terminology_id !== terminologyId) {
        messages.push({
          path,
          message:
            `terminology_id "${terminologyId}" does not match constrained terminology "${runtime.terminology_id}"`,
          severity: "error",
          constraintType: "terminology_id",
        });
      }
    }
    if (
      allowed.length && codeString && !allowed.includes(codeString) &&
      !matchesBoundCode
    ) {
      messages.push({
        path,
        message: `code_string "${codeString}" is not in C_CODE_PHRASE.code_list`,
        severity: "error",
        constraintType: "code_list",
      });
    }
  }
}

type RangeLike = {
  lower?: unknown;
  upper?: unknown;
  lower_included?: boolean;
  upper_included?: boolean;
  lower_unbounded?: boolean;
  upper_unbounded?: boolean;
};

const PRIMITIVE_RM_TYPES = new Set([
  "INTEGER",
  "REAL",
  "BOOLEAN",
  "STRING",
  "DATE",
  "TIME",
  "DATE_TIME",
  "DURATION",
  "ISO8601_DATE",
  "ISO8601_TIME",
  "ISO8601_DATE_TIME",
  "ISO8601_DURATION",
]);

function isPrimitiveRmType(rmType: string): boolean {
  return PRIMITIVE_RM_TYPES.has(rmType.toUpperCase());
}

function isPrimitiveConstraint(cObject: unknown): boolean {
  if (cObject instanceof openehr_am.C_TERMINOLOGY_CODE) return false;
  return cObject instanceof openehr_am.C_PRIMITIVE_OBJECT ||
    cObject instanceof openehr_am.C_STRING ||
    cObject instanceof openehr_am.C_INTEGER ||
    cObject instanceof openehr_am.C_REAL ||
    cObject instanceof openehr_am.C_BOOLEAN ||
    cObject instanceof openehr_am.C_DATE ||
    cObject instanceof openehr_am.C_TIME ||
    cObject instanceof openehr_am.C_DATE_TIME ||
    cObject instanceof openehr_am.C_DURATION;
}

const EVENT_RM_TYPES = new Set(["EVENT", "POINT_EVENT", "INTERVAL_EVENT"]);

/**
 * Skip template constraints on RM-derived attributes (e.g. EVENT.offset from
 * time − history.origin) that are not stored on instances (#200).
 */
function shouldSkipTemplateAttributeValidation(
  rmTypeName: string | undefined,
  attrName: string,
  rawValue: unknown,
): boolean {
  if (typeof rawValue === "function") return true;
  if (attrName === "offset" && rmTypeName && EVENT_RM_TYPES.has(rmTypeName)) {
    return true;
  }
  return false;
}

/** RM data on an instance (excludes computed RM methods such as EVENT.offset). */
function isPresentRmAttributeValue(rmValue: unknown): boolean {
  if (rmValue === null || rmValue === undefined) return false;
  if (typeof rmValue === "function") return false;
  if (Array.isArray(rmValue) && rmValue.length === 0) return false;
  return true;
}

function unwrapPrimitiveConstraint(cObject: unknown): unknown {
  if (
    cObject instanceof openehr_am.C_PRIMITIVE_OBJECT &&
    !(cObject instanceof openehr_am.C_TERMINOLOGY_CODE)
  ) {
    return cObject.item ?? cObject;
  }
  return cObject;
}

function isBooleanCarrier(rmType: string | undefined): boolean {
  if (!rmType) return false;
  const base = rmType.replace(/<.*$/, "").toUpperCase();
  return base === "DV_BOOLEAN" || base === "BOOLEAN";
}

function booleanLiteralTokens(constraint: unknown): string[] | undefined {
  if (!(constraint instanceof openehr_am.C_STRING)) return undefined;
  const pattern = constraint.pattern;
  const list = (constraint as { list?: string[] }).list;
  const raw = [
    ...(list ?? []),
    ...(pattern ? pattern.split(/[|,]/) : []),
  ].map((s) => s.trim()).filter(Boolean);
  if (!raw.length) return undefined;
  const tokens = raw.map((s) => s.toLowerCase());
  if (!tokens.every((t) => t === "true" || t === "false")) return undefined;
  return tokens;
}

function isBooleanLiteralConstraint(constraint: unknown): boolean {
  return constraint instanceof openehr_am.C_BOOLEAN ||
    booleanLiteralTokens(constraint) !== undefined;
}

function extractPrimitiveValue(rmValue: unknown): unknown {
  if (rmValue && typeof rmValue === "object" && "value" in rmValue) {
    return (rmValue as { value?: unknown }).value;
  }
  return rmValue;
}

function matchConstraintChild(
  children: openehr_am.C_OBJECT[],
  rmItem: unknown,
): openehr_am.C_OBJECT | undefined {
  if (children.length === 1) return children[0];
  // Siblings of the same RM type (several ELEMENTs under ITEM_TREE.items)
  // are told apart by node id: archetype_node_id is the archetype id for
  // archetype roots and the node id otherwise.
  const nodeId = rmItem && typeof rmItem === "object"
    ? (rmItem as { archetype_node_id?: unknown }).archetype_node_id
    : undefined;
  if (typeof nodeId === "string" && nodeId) {
    const byId = children.filter((child) =>
      child instanceof openehr_am.C_ARCHETYPE_ROOT
        ? child.archetype_ref === nodeId
        : child.node_id === nodeId
    );
    // Siblings with the same node id (same archetype used twice, or a node
    // cloned with another name) are told apart by their name constraint.
    if (byId.length > 1) {
      const name = (rmItem as { name?: unknown }).name;
      const byName = byId.find((child) => nameConstraintAccepts(child, name));
      if (byName) return byName;
    }
    if (byId.length) return byId[0];
  }
  const actual = TypeRegistry.getTypeNameFromInstance(rmItem);
  if (!actual) return children[0];
  return children.find((child) => {
    const expected = child.rm_type_name;
    if (!expected) return false;
    return actual === expected || isSubtypeOf(actual, expected);
  });
}

/**
 * True when `child` has no name constraint or its name constraint accepts the
 * RM `name` (a DV_TEXT value list, or DV_CODED_TEXT codes).
 */
function nameConstraintAccepts(child: openehr_am.C_OBJECT, name: unknown): boolean {
  const nameAttr = (child as openehr_am.C_COMPLEX_OBJECT).attributes?.find((a) =>
    a.rm_attribute_name === "name"
  );
  const nameObj = nameAttr?.children?.[0] as openehr_am.C_COMPLEX_OBJECT | undefined;
  if (!nameObj?.attributes?.length) return true;
  const rec = (name ?? {}) as { value?: unknown; defining_code?: { code_string?: unknown } };
  for (const attr of nameObj.attributes) {
    const c = unwrapPrimitiveConstraint(attr.children?.[0]) as {
      list?: string[];
      code_list?: string[];
      constraint?: string;
    } | undefined;
    if (attr.rm_attribute_name === "value" && c?.list?.length) {
      return c.list.includes(String(rec.value ?? ""));
    }
    if (attr.rm_attribute_name === "defining_code") {
      const codes = c?.code_list?.length ? c.code_list : (c?.constraint ? [c.constraint] : []);
      if (codes.length) return codes.includes(String(rec.defining_code?.code_string ?? ""));
    }
  }
  return true;
}

function terminologyIdOf(code: unknown): string | undefined {
  if (!code || typeof code !== "object") return undefined;
  const rec = code as { terminology_id?: { value?: string } | string };
  if (typeof rec.terminology_id === "string") return rec.terminology_id;
  return rec.terminology_id?.value;
}

function compositionLanguage(
  instance: unknown,
  template: openehr_am.OPERATIONAL_TEMPLATE | openehr_am.ARCHETYPE,
): string {
  const fromInstance = languageCodeOf(instanceLanguage(instance));
  if (fromInstance) return fromInstance;
  const original = (template as { original_language?: unknown }).original_language;
  const fromTemplate = languageCodeOf(original);
  if (fromTemplate) return fromTemplate;
  const ontologyLang = (template as {
    ontology?: { original_language?: unknown };
  }).ontology?.original_language;
  return languageCodeOf(ontologyLang) ?? "en";
}

function instanceLanguage(instance: unknown): unknown {
  if (!instance || typeof instance !== "object") return undefined;
  return (instance as { language?: unknown }).language;
}

function languageCodeOf(value: unknown): string | undefined {
  if (typeof value === "string") {
    const terse = value.match(/^[^:]+::([^|]+)/);
    const code = (terse?.[1] ?? value).trim();
    return code || undefined;
  }
  if (!value || typeof value !== "object") return undefined;
  const rec = value as { code_string?: unknown; value?: unknown };
  if (typeof rec.code_string === "string" && rec.code_string.trim()) {
    return rec.code_string.trim();
  }
  if (typeof rec.value === "string") return languageCodeOf(rec.value);
  return undefined;
}

/**
 * Rubric text for `code` in `language`, from the template ontology and any
 * per-archetype term tables. Other languages are used only when this language
 * has no term tables at all.
 */
function lookupTemplateRubric(
  template: openehr_am.OPERATIONAL_TEMPLATE | openehr_am.ARCHETYPE,
  code: string,
  language: string,
  archetypeStack: readonly string[] = [],
): string | undefined {
  const tables = termTablesForRubricLookup(template, archetypeStack);
  const preferred = rubricInTables(tables, code, language);
  if (preferred) return preferred;
  if (tables.some((table) => tableHasLanguage(table, language))) return undefined;
  for (const table of tables) {
    if (!table) continue;
    for (const lang of Object.keys(table)) {
      const text = entryText(table[lang]?.[code]);
      if (text) return text;
    }
  }
  return undefined;
}

/**
 * Code in `terminology` that `localCode` is bound to by the template's
 * `term_bindings`, innermost archetype scope first, or undefined.
 */
function lookupTemplateBoundCode(
  template: openehr_am.OPERATIONAL_TEMPLATE | openehr_am.ARCHETYPE,
  terminology: string,
  localCode: string,
  archetypeStack: readonly string[],
): string | undefined {
  type Bindings = Record<string, Record<string, string>>;
  const scoped = template as {
    archetype_term_bindings?: Record<string, Bindings | undefined>;
    ontology?: { term_bindings?: Bindings };
  };
  const tables: Array<Bindings | undefined> = [];
  for (let i = archetypeStack.length - 1; i >= 0; i--) {
    tables.push(scoped.archetype_term_bindings?.[archetypeStack[i]]);
  }
  tables.push(scoped.ontology?.term_bindings);
  for (const table of tables) {
    const target = table?.[terminology]?.[localCode];
    if (typeof target !== "string") continue;
    const bound = parseTermBinding(terminology, target).binding;
    if (bound?.terminology === terminology) return bound.code;
  }
  return undefined;
}

/** Term tables consulted for rubric lookup (innermost archetype scope first). */
function termTablesForRubricLookup(
  template: openehr_am.OPERATIONAL_TEMPLATE | openehr_am.ARCHETYPE,
  archetypeStack: readonly string[],
): Array<Record<string, Record<string, unknown>> | undefined> {
  const tables: Array<Record<string, Record<string, unknown>> | undefined> = [];
  const scopedTemplate = template as {
    archetype_term_definitions?: Record<
      string,
      Record<string, Record<string, unknown>> | undefined
    >;
    occurrence_term_definitions?: Record<
      string,
      Record<string, Record<string, unknown>> | undefined
    >;
    ontology?: { term_definitions?: Record<string, Record<string, unknown>> };
  };
  for (let i = archetypeStack.length - 1; i >= 0; i--) {
    const key = archetypeStack[i];
    const bag = scopedTemplate.archetype_term_definitions?.[key] ??
      scopedTemplate.occurrence_term_definitions?.[key];
    if (bag) tables.push(bag);
  }
  tables.push(scopedTemplate.ontology?.term_definitions);
  return tables;
}

function rubricInTables(
  tables: Array<Record<string, Record<string, unknown>> | undefined>,
  code: string,
  language: string,
): string | undefined {
  for (const table of tables) {
    const text = entryText(table?.[language]?.[code]);
    if (text) return text;
  }
  return undefined;
}

function tableHasLanguage(
  table: Record<string, Record<string, unknown>> | undefined,
  language: string,
): boolean {
  const bag = table?.[language];
  return !!bag && Object.keys(bag).length > 0;
}

function entryText(entry: unknown): string | undefined {
  if (typeof entry === "string" && entry.length > 0) return entry;
  if (!entry || typeof entry !== "object") return undefined;
  const text = (entry as { text?: unknown }).text;
  return typeof text === "string" && text.length > 0 ? text : undefined;
}

function looksLikeArchetypeId(id: string): boolean {
  return /openEHR-/i.test(id) || id.includes("::") ||
    /-(EHR|DEMOGRAPHIC|EHR_EXTRACT)-/.test(id);
}

function codeStringOf(code: unknown): string | undefined {
  if (!code || typeof code !== "object") return undefined;
  const rec = code as { code_string?: string };
  return rec.code_string;
}

function validateQuantityConstraint(
  rmValue: any,
  cObject: openehr_am.C_QUANTITY,
  path: string,
): ValidationMessage[] {
  const messages: ValidationMessage[] = [];
  const list = (cObject as {
    list?: Array<{ units?: string; magnitude?: RangeLike; precision?: RangeLike }>;
  }).list ?? [];
  const units = rmValue?.units;
  if (list.length && units) {
    const match = list.find((item) => item.units === units);
    if (!match) {
      messages.push({
        path,
        message: `units "${units}" is not in C_DV_QUANTITY.list`,
        severity: "error",
        constraintType: "quantity_units",
      });
    } else {
      if (
        match.magnitude &&
        rmValue.magnitude !== undefined &&
        !inOrderedRange(rmValue.magnitude, match.magnitude)
      ) {
        messages.push({
          path,
          message: `magnitude ${rmValue.magnitude} is outside the units interval for ${units}`,
          severity: "error",
          constraintType: "quantity_magnitude",
        });
      }
      if (
        match.precision &&
        rmValue.precision !== undefined &&
        !inOrderedRange(rmValue.precision, match.precision)
      ) {
        messages.push({
          path,
          message: `precision ${rmValue.precision} is outside the allowed interval for ${units}`,
          severity: "error",
          constraintType: "quantity_precision",
        });
      }
    }
  }
  return messages;
}

function validateOrdinalConstraint(
  rmValue: any,
  cObject: openehr_am.C_ORDINAL,
  path: string,
): ValidationMessage[] {
  const messages: ValidationMessage[] = [];
  const list = (cObject as {
    list?: Array<{ value?: number; symbol?: { code_string?: string } }>;
  }).list ?? [];
  if (!list.length) return messages;
  const value = rmValue?.value;
  const symbol = codeStringOf(rmValue?.symbol) ??
    codeStringOf(rmValue?.symbol?.defining_code);
  const match = list.find((item) => {
    const itemCode = codeStringOf(item.symbol) ??
      (item.symbol as { code_string?: string } | undefined)?.code_string;
    if (value !== undefined && item.value !== undefined) {
      return item.value === value;
    }
    return itemCode !== undefined && itemCode === symbol;
  });
  if (!match) {
    messages.push({
      path,
      message: "DV_ORDINAL is not a member of C_DV_ORDINAL.list",
      severity: "error",
      constraintType: "ordinal_list",
    });
  }
  return messages;
}
