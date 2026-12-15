/**
 * ADL2 Parser
 * 
 * Main parser for ADL2 archetype files.
 * Parses complete archetype/template files into AOM (Archetype Object Model) instances.
 */

import { Token, TokenType } from "./adl2_tokenizer.ts";
import { OdinParser, OdinObject, OdinValue } from "./odin_parser.ts";
import {
  applyTerminologyOdin,
  mapDescription,
  mapOriginalLanguage,
  mapTermDefinitions,
} from "./odin_aom_mapper.ts";
import {
  applyOperationalTemplateTermScopes,
  type OperationalTemplateWithTermScopes,
} from "../generation/term_scope.ts";
import { CadlParser } from "./cadl_parser.ts";
import { restoreSyntheticNodeIds } from "./synthetic_node_annotations.ts";
import { RulesParser } from "./rules_parser.ts";
import {
  applyAnnotationsOdin,
  applyRmOverlayOdin,
} from "./aom_odin_sections.ts";
import * as openehr_am from "../am/openehr_am.ts";
import {
  adl2CodingVersionWarning,
  type CodedArtefact,
} from "./legacy/adl2_coding_system.ts";
import * as openehr_base from "../base/openehr_base.ts";

/**
 * ADL2 Parser result
 */
export interface ADL2ParseResult {
  kind: "archetype" | "template" | "operational_template";
  archetype?: openehr_am.ARCHETYPE;
  template?: openehr_am.TEMPLATE;
  /**
   * The template's `template_overlay` sections, in file order. Also set as
   * `template.overlays`. Each overlay is a specialised archetype local to the
   * template, referenced from it (or another overlay) by `use_archetype`.
   */
  overlays?: openehr_am.TEMPLATE_OVERLAY[];
  operationalTemplate?: openehr_am.OPERATIONAL_TEMPLATE;
  /**
   * Fatal parse problems (e.g. cADL definition failure). Non-empty means the
   * result must not be treated as a successful parse; prefer checking this
   * or catching the thrown error from {@link ADL2Parser.parse}.
   */
  errors: string[];
  warnings: string[];
}

/**
 * ADL2 Parser
 */
export class ADL2Parser {
  private tokens: Token[];
  private position: number = 0;
  private errors: string[] = [];
  private warnings: string[] = [];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  /** Warn (not fail) on an at-coded artefact with an ADL 2.0–2.3 header. */
  private warnCodingVersion(artefact: CodedArtefact): void {
    const warning = adl2CodingVersionWarning(artefact);
    if (warning) this.warnings.push(warning);
  }

  /**
   * Parse ADL2 text from tokens
   */
  parse(): ADL2ParseResult {
    if (this.isAtEnd()) {
      throw this.error("Empty ADL2 input");
    }

    const keyword = this.peek().type;
    if (keyword === TokenType.TEMPLATE) {
      const template = this.parseTemplate();
      this.warnCodingVersion(template);
      const overlays: openehr_am.TEMPLATE_OVERLAY[] = [];
      while (this.check(TokenType.TEMPLATE_OVERLAY)) {
        this.advance();
        const overlay = this.parseAuthoredArchetype(
          new openehr_am.TEMPLATE_OVERLAY(),
        );
        // An overlay has no header metadata of its own.
        overlay.adl_version ??= template.adl_version;
        overlay.rm_release ??= template.rm_release;
        overlays.push(overlay);
      }
      if (!this.isAtEnd()) {
        throw this.error(`Unexpected '${this.peek().value}' after template`);
      }
      if (overlays.length) template.overlays = overlays;
      return {
        kind: "template",
        template,
        ...(overlays.length ? { overlays } : {}),
        errors: this.errors,
        warnings: this.warnings,
      };
    }
    if (keyword === TokenType.OPERATIONAL_TEMPLATE) {
      const operationalTemplate = this.parseOperationalTemplate();
      this.warnCodingVersion(operationalTemplate);
      // Nodes take their terms from the nearest archetype root's
      // component_terminologies entry, as after OPT 1.4 parsing.
      applyOperationalTemplateTermScopes(
        operationalTemplate as OperationalTemplateWithTermScopes,
      );
      restoreSyntheticNodeIds(operationalTemplate);
      const otherDetails = (operationalTemplate.description as { other_details?: unknown } | undefined)
        ?.other_details as Record<string, unknown> | undefined;
      if (typeof otherDetails?.template_id === "string") {
        (operationalTemplate as { template_id?: string }).template_id = otherDetails.template_id;
      }
      return {
        kind: "operational_template",
        operationalTemplate,
        errors: this.errors,
        warnings: this.warnings,
      };
    }
    if (keyword === TokenType.TEMPLATE_OVERLAY) {
      // A file holding a single overlay on its own. Returned as an archetype
      // (TEMPLATE_OVERLAY specialises ARCHETYPE) so it can be added to an
      // archetype repository like any other.
      this.advance();
      const archetype = this.parseAuthoredArchetype(
        new openehr_am.TEMPLATE_OVERLAY(),
      );
      this.warnCodingVersion(archetype);
      return { kind: "archetype", archetype, errors: this.errors, warnings: this.warnings };
    }
    if (keyword === TokenType.ARCHETYPE) {
      const archetype = this.parseArchetype();
      this.warnCodingVersion(archetype);
      return { kind: "archetype", archetype, errors: this.errors, warnings: this.warnings };
    }

    throw this.error(
      `Expected 'archetype', 'template', 'template_overlay', or 'operational_template', got ${this.peek().value}`
    );
  }

  private parseTemplate(): openehr_am.TEMPLATE {
    this.consumeKeyword(TokenType.TEMPLATE, "Expected 'template' keyword");
    return this.parseAuthoredArchetype(new openehr_am.TEMPLATE());
  }

  private parseOperationalTemplate(): openehr_am.OPERATIONAL_TEMPLATE {
    this.consumeKeyword(
      TokenType.OPERATIONAL_TEMPLATE,
      "Expected 'operational_template' keyword"
    );
    return this.parseAuthoredArchetype(new openehr_am.OPERATIONAL_TEMPLATE());
  }

  private parseArchetype(): openehr_am.ARCHETYPE {
    this.consumeKeyword(TokenType.ARCHETYPE, "Expected 'archetype' keyword");
    return this.parseAuthoredArchetype(new openehr_am.ARCHETYPE());
  }

  private parseAuthoredArchetype<T extends openehr_am.ARCHETYPE>(archetype: T): T {

    // Parse metadata (in parentheses)
    const metadata = this.parseMetadata();

    // Parse archetype ID
    const archetypeId = this.parseArchetypeId();

    // Check for specialization
    let parentId: string | undefined;
    if (this.check(TokenType.SPECIALIZE)) {
      this.advance();
      parentId = this.parseArchetypeId();
    }

    // Set basic properties
    archetype.archetype_id = new openehr_base.ARCHETYPE_ID();
    archetype.archetype_id.value = archetypeId;

    if (metadata.adl_version) {
      archetype.adl_version = metadata.adl_version;
    }

    if (metadata.rm_release) {
      archetype.rm_release = metadata.rm_release;
    }

    if (parentId) {
      archetype.parent_archetype_id = new openehr_base.ARCHETYPE_ID();
      archetype.parent_archetype_id.value = parentId;
    }

    // Parse sections
    while (!this.isAtEnd()) {
      if (this.check(TokenType.LANGUAGE)) {
        this.parseLanguageSection(archetype);
      } else if (this.check(TokenType.DESCRIPTION)) {
        this.parseDescriptionSection(archetype);
      } else if (this.check(TokenType.DEFINITION)) {
        this.parseDefinitionSection(archetype);
      } else if (this.check(TokenType.RULES)) {
        this.parseRulesSection(archetype);
      } else if (this.check(TokenType.TERMINOLOGY) || this.check(TokenType.ONTOLOGY)) {
        this.parseTerminologySection(archetype);
      } else if (this.check(TokenType.ANNOTATIONS)) {
        this.parseAnnotationsSection(archetype);
      } else if (this.check(TokenType.RM_OVERLAY)) {
        this.parseRmOverlaySection(archetype);
      } else if (this.check(TokenType.COMPONENT_TERMINOLOGIES)) {
        if (archetype instanceof openehr_am.OPERATIONAL_TEMPLATE) {
          this.parseComponentTerminologiesSection(archetype);
        } else {
          this.skipToNextSection();
        }
      } else {
        // Unknown section or end of file
        break;
      }
    }

    return archetype;
  }

  private parseMetadata(): { [key: string]: string } {
    const metadata: { [key: string]: string } = {};

    if (!this.check(TokenType.LPAREN)) {
      return metadata;
    }

    this.consume(TokenType.LPAREN, "Expected '(' for metadata");

    while (!this.check(TokenType.RPAREN) && !this.isAtEnd()) {
      // Parse key = value pairs
      const key = this.consume(TokenType.IDENTIFIER, "Expected metadata key");

      let value: string;
      if (this.check(TokenType.EQUALS)) {
        this.advance();
        value = this.parseMetadataValue();
      } else {
        value = "true";
      }

      metadata[key.value] = value;

      // Optional semicolon or comma
      if (this.check(TokenType.SEMICOLON) || this.check(TokenType.COMMA)) {
        this.advance();
      }
    }

    this.consume(TokenType.RPAREN, "Expected ')' to close metadata");

    return metadata;
  }

  /**
   * Header metadata value. Quoted strings keep their decoded STRING token.
   * Any other value is the concatenation of tokens up to the next `;`, `,`
   * or `)`, so GUIDs such as `uid=ac331b21-...` are accepted even when the
   * lexer emits an at/ac/id code plus the rest of the identifier (#328).
   */
  private parseMetadataValue(): string {
    if (this.check(TokenType.STRING)) {
      return this.advance().value;
    }
    if (
      this.isAtEnd() ||
      this.check(TokenType.SEMICOLON) ||
      this.check(TokenType.COMMA) ||
      this.check(TokenType.RPAREN)
    ) {
      throw this.error("Expected metadata value");
    }
    let value = "";
    while (
      !this.isAtEnd() &&
      !this.check(TokenType.SEMICOLON) &&
      !this.check(TokenType.COMMA) &&
      !this.check(TokenType.RPAREN)
    ) {
      value += this.advance().value;
    }
    return value;
  }

  private parseArchetypeId(): string {
    // Archetype ID format: openEHR-EHR-OBSERVATION.blood_pressure.v1.0.0
    // Can be one identifier with hyphens and dots, or multiple parts

    let id = "";

    // Collect all parts of the archetype ID
    while (!this.isAtEnd()) {
      if (this.check(TokenType.IDENTIFIER)) {
        id += this.advance().value;
      } else if (this.check(TokenType.DOT)) {
        id += this.advance().value;
      } else if (this.check(TokenType.REAL)) {
        // Version number like v1.0.0
        id += this.advance().value;
      } else if (this.check(TokenType.INTEGER) && id.endsWith(".")) {
        // Lifecycle issue number: v1.0.0-rc.2
        id += this.advance().value;
      } else {
        break;
      }
    }

    if (!id) {
      throw this.error("Expected archetype ID");
    }

    return id;
  }

  private parseLanguageSection(archetype: openehr_am.ARCHETYPE): void {
    this.consumeKeyword(TokenType.LANGUAGE, "Expected 'language' keyword");

    // Parse ODIN content
    const odinTokens = this.collectOdinTokens();
    const odinParser = new OdinParser(odinTokens);
    const languageData = odinParser.parse() as OdinObject;

    const lang = mapOriginalLanguage(languageData);
    if (lang) archetype.original_language = lang;
    // Preserve translations bag for round-trip / ADL 1.4 down-convert (#115).
    if (languageData.translations !== undefined) {
      (archetype as { translations?: unknown }).translations =
        languageData.translations;
    }
  }

  private parseDescriptionSection(archetype: openehr_am.ARCHETYPE): void {
    this.consumeKeyword(TokenType.DESCRIPTION, "Expected 'description' keyword");

    // Parse ODIN content
    const odinTokens = this.collectOdinTokens();
    const odinParser = new OdinParser(odinTokens);
    const descriptionData = odinParser.parse() as OdinObject;

    if (Object.keys(descriptionData).length > 0) {
      archetype.description = mapDescription(descriptionData);
    }
  }

  private parseDefinitionSection(archetype: openehr_am.ARCHETYPE): void {
    this.consumeKeyword(TokenType.DEFINITION, "Expected 'definition' keyword");

    // Collect tokens for the definition section (until next section keyword)
    const defTokens = this.collectDefinitionTokens();
    
    // Parse using cADL parser
    const cadlParser = new CadlParser(defTokens);
    try {
      const definition = cadlParser.parseComplexObject();
      archetype.definition = definition;
    } catch (e) {
      // Fatal: an empty/fallback definition would serialize as
      // `definition undefined[undefined]` (see issue #113).
      const message = e instanceof Error ? e.message : String(e);
      const fatal =
        `Definition section parsing error: ${message}`;
      this.errors.push(fatal);
      throw this.error(
        `Failed to parse definition section (fatal cADL error): ${message}`,
      );
    }
  }

  private collectDefinitionTokens(): Token[] {
    const defTokens: Token[] = [];
    let depth = 0;

    // Collect tokens until we reach the next section keyword or EOF
    while (!this.isAtEnd()) {
      const token = this.peek();

      // Track depth of braces
      if (token.type === TokenType.LBRACE) {
        depth++;
      } else if (token.type === TokenType.RBRACE) {
        depth--;
      }

      // If we're at depth 0 and hit a section keyword, stop
      if (
        depth === 0 &&
        (token.type === TokenType.LANGUAGE ||
          token.type === TokenType.DESCRIPTION ||
          token.type === TokenType.RULES ||
          token.type === TokenType.TERMINOLOGY ||
          token.type === TokenType.ONTOLOGY ||
          token.type === TokenType.ANNOTATIONS ||
          token.type === TokenType.RM_OVERLAY ||
          token.type === TokenType.TEMPLATE_OVERLAY)
      ) {
        break;
      }

      defTokens.push(this.advance());
    }

    // Add EOF token
    defTokens.push({
      type: TokenType.EOF,
      value: "",
      line: this.peek().line,
      column: this.peek().column,
    });

    return defTokens;
  }

  private parseRulesSection(archetype: openehr_am.ARCHETYPE): void {
    this.consumeKeyword(TokenType.RULES, "Expected 'rules' keyword");

    const rulesTokens = this.collectRulesTokens();
    const { assertions, warnings } = new RulesParser(rulesTokens).parse();
    archetype.invariants = assertions.length > 0 ? assertions : undefined;
    this.warnings.push(...warnings);
  }

  private collectRulesTokens(): Token[] {
    const out: Token[] = [];
    while (!this.isAtEnd()) {
      const token = this.peek();
      if (
        token.type === TokenType.TERMINOLOGY ||
        token.type === TokenType.ANNOTATIONS ||
        token.type === TokenType.RM_OVERLAY ||
        token.type === TokenType.COMPONENT_TERMINOLOGIES ||
        token.type === TokenType.TEMPLATE_OVERLAY
      ) {
        break;
      }
      out.push(this.advance());
    }
    out.push({
      type: TokenType.EOF,
      value: "",
      line: this.peek().line,
      column: this.peek().column,
    });
    return out;
  }

  private parseComponentTerminologiesSection(
    opt: openehr_am.OPERATIONAL_TEMPLATE,
  ): void {
    this.consumeKeyword(
      TokenType.COMPONENT_TERMINOLOGIES,
      "Expected 'component_terminologies' keyword",
    );
    const odinTokens = this.collectOdinTokens();
    try {
      const odinParser = new OdinParser(odinTokens);
      const data = odinParser.parse() as OdinObject;
      const scoped = opt as OperationalTemplateWithTermScopes;
      const index: Record<string, ReturnType<typeof mapTermDefinitions>> = {
        ...(scoped.archetype_term_definitions ?? {}),
      };
      for (const [archId, bag] of Object.entries(data)) {
        if (!bag || typeof bag !== "object" || Array.isArray(bag)) continue;
        const rawBindings = (bag as OdinObject).term_bindings;
        if (rawBindings && typeof rawBindings === "object" && !Array.isArray(rawBindings)) {
          const meta = opt as { archetype_term_bindings?: Record<string, unknown> };
          (meta.archetype_term_bindings ??= {})[archId] = rawBindings;
        }
        const termDefs = (bag as OdinObject).term_definitions;
        if (termDefs === undefined) continue;
        const table = mapTermDefinitions(termDefs);
        index[archId] = { ...(index[archId] ?? {}), ...table };
      }
      scoped.archetype_term_definitions = index;
    } catch (e) {
      this.warnings.push(
        `component_terminologies section parse error: ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    }
  }

  private parseTerminologySection(archetype: openehr_am.ARCHETYPE): void {
    if (this.check(TokenType.ONTOLOGY)) {
      this.advance();
    } else {
      this.consumeKeyword(
        TokenType.TERMINOLOGY,
        "Expected 'terminology' keyword",
      );
    }

    // Parse ODIN content
    const odinTokens = this.collectOdinTokens();
    try {
      const odinParser = new OdinParser(odinTokens);
      const terminologyData = odinParser.parse() as OdinObject;
      applyTerminologyOdin(archetype, terminologyData);
    } catch (e) {
      this.warnings.push(
        `Terminology section parse error: ${e instanceof Error ? e.message : String(e)}`,
      );
      archetype.ontology = archetype.ontology ?? new openehr_am.ARCHETYPE_ONTOLOGY();
    }
  }

  private parseAnnotationsSection(archetype: openehr_am.ARCHETYPE): void {
    this.consumeKeyword(
      TokenType.ANNOTATIONS,
      "Expected 'annotations' keyword"
    );

    const odinTokens = this.collectOdinTokens();
    try {
      const odinParser = new OdinParser(odinTokens);
      const data = odinParser.parse() as OdinObject;
      applyAnnotationsOdin(archetype, data);
    } catch (e) {
      this.warnings.push(
        `Annotations section parse error: ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    }
  }

  private parseRmOverlaySection(archetype: openehr_am.ARCHETYPE): void {
    this.consumeKeyword(
      TokenType.RM_OVERLAY,
      "Expected 'rm_overlay' keyword",
    );

    const odinTokens = this.collectOdinTokens();
    try {
      const odinParser = new OdinParser(odinTokens);
      const data = odinParser.parse() as OdinObject;
      applyRmOverlayOdin(archetype, data);
    } catch (e) {
      this.warnings.push(
        `rm_overlay section parse error: ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    }
  }

  private collectOdinTokens(): Token[] {
    const odinTokens: Token[] = [];
    let depth = 0;
    let hasContent = false;

    // Collect tokens until we reach the next section keyword or EOF
    while (!this.isAtEnd()) {
      const token = this.peek();

      // Track depth of angle brackets
      if (token.type === TokenType.LANGLE) {
        depth++;
        hasContent = true;
      } else if (token.type === TokenType.RANGLE) {
        depth--;
      }

      // If we're at depth 0 and hit a section keyword (and we've collected content), stop
      if (
        depth === 0 &&
        hasContent &&
        (token.type === TokenType.LANGUAGE ||
          token.type === TokenType.DESCRIPTION ||
          token.type === TokenType.DEFINITION ||
          token.type === TokenType.RULES ||
          token.type === TokenType.TERMINOLOGY ||
          token.type === TokenType.ONTOLOGY ||
          token.type === TokenType.ANNOTATIONS ||
          token.type === TokenType.RM_OVERLAY ||
          token.type === TokenType.COMPONENT_TERMINOLOGIES ||
          token.type === TokenType.TEMPLATE_OVERLAY)
      ) {
        break;
      }

      odinTokens.push(this.advance());
    }

    // Add EOF token
    odinTokens.push({
      type: TokenType.EOF,
      value: "",
      line: this.peek().line,
      column: this.peek().column,
    });

    return odinTokens;
  }

  private skipToNextSection(): void {
    let depth = 0;
    
    while (!this.isAtEnd()) {
      const token = this.peek();

      // Track depth
      if (token.type === TokenType.LBRACE) {
        depth++;
      } else if (token.type === TokenType.RBRACE) {
        depth--;
      }

      // If we're at depth 0 and hit a section keyword, stop
      if (
        depth === 0 &&
        (token.type === TokenType.LANGUAGE ||
          token.type === TokenType.DESCRIPTION ||
          token.type === TokenType.DEFINITION ||
          token.type === TokenType.RULES ||
          token.type === TokenType.TERMINOLOGY ||
          token.type === TokenType.ANNOTATIONS ||
          token.type === TokenType.COMPONENT_TERMINOLOGIES ||
          token.type === TokenType.RM_OVERLAY ||
          token.type === TokenType.TEMPLATE_OVERLAY)
      ) {
        break;
      }

      this.advance();
    }
  }

  // Token navigation helpers

  private check(type: TokenType): boolean {
    if (this.isAtEnd()) return false;
    return this.peek().type === type;
  }

  private advance(): Token {
    if (!this.isAtEnd()) this.position++;
    return this.previous();
  }

  private consume(type: TokenType, message: string): Token {
    if (this.check(type)) return this.advance();
    throw this.error(message);
  }

  private consumeKeyword(type: TokenType, message: string): Token {
    if (this.check(type)) return this.advance();
    throw this.error(message);
  }

  private peek(): Token {
    return this.tokens[this.position];
  }

  private previous(): Token {
    return this.tokens[this.position - 1];
  }

  private isAtEnd(): boolean {
    return (
      this.position >= this.tokens.length ||
      this.peek().type === TokenType.EOF
    );
  }

  private error(message: string): Error {
    const token = this.peek();
    return new Error(
      `Parse error at line ${token.line}, column ${token.column}: ${message}`
    );
  }
}
