// <define:__BUILD_INFO__>
var define_BUILD_INFO_default = { timestamp: "2026-12-16T20:49:03.213Z", buildId: "IOSAU03H", version: "0.3.1" };

// examples/shared/recommended_version.ts
var VERSIONS_MANIFEST_FILENAME = "versions.json";
var PAGES_VERSIONS_URL = "https://eriksundvall.github.io/ehrtslib/versions.json";
var RECOMMENDED_POPUP_DISMISS_PREFIX = "ehrtslib-dismiss-recommended-";
var APP_DIR_RE = /^(demo|taaat)(?:-v\d+(?:\.\d+){0,2})?$/;
var APP_LABEL = {
  demo: "format converter",
  taaat: "TAAAT"
};
function dismissStorageKey(app) {
  return `${RECOMMENDED_POPUP_DISMISS_PREFIX}${app}`;
}
function isGithubPagesHost(hostname) {
  return /\.github\.io$/i.test(hostname);
}
function detectAppDeployment(pathname) {
  const segments = pathname.split("/").filter(Boolean);
  if (!segments.length)
    return null;
  let index = segments.length - 1;
  if (segments[index] === "index.html") {
    if (segments.length < 2)
      return null;
    index -= 1;
  }
  const dir = segments[index];
  const match = APP_DIR_RE.exec(dir);
  if (!match)
    return null;
  const app = match[1];
  return {
    app,
    tag: dir === app ? null : dir,
    segmentIndex: index
  };
}
function resolveVersionsManifestUrl(href, deployment) {
  const url = new URL(href);
  const segments = url.pathname.split("/").filter(Boolean);
  const parent = segments.slice(0, deployment.segmentIndex);
  url.pathname = `/${[...parent, VERSIONS_MANIFEST_FILENAME].join("/")}`;
  url.search = "";
  url.hash = "";
  return url.href;
}
function bleedingEdgeUrlFromManifestUrl(manifestUrl, app) {
  return new URL(`${app}/`, manifestUrl).href;
}
function recommendedUrlFromManifestUrl(manifestUrl, recommendedTag) {
  return new URL(`${recommendedTag}/`, manifestUrl).href;
}
function versionWarningPreview(search, app) {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(raw);
  if (params.get("version-warning") !== "preview")
    return null;
  const fallback = app === "demo" ? "demo-v0.1" : "taaat-v0.1";
  const recommended = params.get("recommended")?.trim() || fallback;
  const currentRaw = params.get("current");
  const currentTag = currentRaw === null || currentRaw === "" ? null : currentRaw;
  return { recommended, currentTag };
}
function shouldShowRecommendedPopup(input) {
  if (!input.recommended)
    return false;
  if (input.forcePreview)
    return true;
  if (!input.isGithubPages || !input.app)
    return false;
  if (input.currentTag === input.recommended)
    return false;
  if (input.dismissedFor && input.dismissedFor === input.recommended) {
    return false;
  }
  return true;
}
function recommendedPopupMessage(app, currentTag, recommendedTag) {
  const label = APP_LABEL[app];
  return currentTag ? `You are using the ${label} ${currentTag}, which is not the recommended version (${recommendedTag}).` : `You are using the bleeding-edge ${label} (updated on every change to main), not the recommended stable version (${recommendedTag}).`;
}
function formatBuildLabel(appLabel, info, deployment) {
  const date = new Date(info.timestamp);
  const when = Number.isNaN(date.getTime()) ? info.timestamp : `${date.toLocaleDateString()} ${date.toLocaleTimeString()}`;
  const where = deployment?.tag ?? (deployment ? "bleeding edge" : `v${info.version}`);
  const versionBit = deployment ? `v${info.version} \xB7 ${where}` : where;
  return `${appLabel} ${versionBit} \xB7 Build ${info.buildId} (${when})`;
}
function fillNotice(els, opts, notice, storage) {
  const recommendedHref = recommendedUrlFromManifestUrl(
    notice.manifestUrl,
    notice.recommended
  );
  const bleedingHref = bleedingEdgeUrlFromManifestUrl(
    notice.manifestUrl,
    opts.app
  );
  const onRecommended = notice.currentTag === notice.recommended;
  if (els.footerLink) {
    if (onRecommended) {
      els.footerLink.hidden = true;
    } else {
      els.footerLink.hidden = false;
      els.footerLink.href = recommendedHref;
      els.footerLink.textContent = `Switch to recommended ${notice.recommended}`;
    }
  }
  const dismissedFor = storage?.getItem(dismissStorageKey(opts.app)) ?? null;
  if (!shouldShowRecommendedPopup({
    isGithubPages: true,
    app: opts.app,
    currentTag: notice.currentTag,
    recommended: notice.recommended,
    dismissedFor,
    forcePreview: notice.preview
  })) {
    return;
  }
  els.message.textContent = recommendedPopupMessage(
    opts.app,
    notice.currentTag,
    notice.recommended
  );
  els.recommendedLink.href = recommendedHref;
  els.recommendedLink.textContent = `Open recommended ${notice.recommended}`;
  els.bleedingEdgeLink.href = bleedingHref;
  els.tutorialLink.href = opts.tutorialUrl;
  els.readmeLink.href = opts.readmeUrl;
  const recommendedTag = notice.recommended;
  els.dismissButton.addEventListener("click", () => {
    if (storage && els.dontShowAgainCheckbox?.checked && !notice.preview) {
      storage.setItem(dismissStorageKey(opts.app), recommendedTag);
    }
  }, { once: true });
  if (!els.dialog.open)
    els.dialog.showModal();
}
async function installRecommendedVersionNotice(els, opts) {
  const loc = opts.location ?? globalThis.location;
  if (!loc)
    return;
  const preview = versionWarningPreview(loc.search ?? "", opts.app);
  const onPages = isGithubPagesHost(loc.hostname);
  if (!preview && !onPages)
    return;
  const deployment = detectAppDeployment(loc.pathname);
  if (!preview && (!deployment || deployment.app !== opts.app))
    return;
  const storage = opts.storage ?? (typeof localStorage === "undefined" ? void 0 : localStorage);
  if (preview) {
    fillNotice(els, opts, {
      currentTag: preview.currentTag,
      recommended: preview.recommended,
      manifestUrl: PAGES_VERSIONS_URL,
      preview: true
    }, storage);
    return;
  }
  const manifestUrl = resolveVersionsManifestUrl(loc.href, deployment);
  let manifest;
  try {
    const res = await (opts.fetchImpl ?? fetch)(manifestUrl, {
      cache: "no-store"
    });
    if (!res.ok)
      return;
    manifest = await res.json();
  } catch {
    return;
  }
  const recommended = manifest[opts.app]?.recommended;
  if (!recommended)
    return;
  fillNotice(els, opts, {
    currentTag: deployment.tag,
    recommended,
    manifestUrl,
    preview: false
  }, storage);
}
function required(doc, id, ctor) {
  const el = doc.getElementById(id);
  return el instanceof ctor ? el : void 0;
}
function bindRecommendedVersionNotice(doc, opts) {
  const dialog = required(doc, "dialog-recommended-version", HTMLDialogElement);
  const message = required(doc, "recommended-version-message", HTMLElement);
  const recommendedLink = required(
    doc,
    "recommended-version-link",
    HTMLAnchorElement
  );
  const bleedingEdgeLink = required(
    doc,
    "recommended-version-bleeding-edge-link",
    HTMLAnchorElement
  );
  const tutorialLink = required(
    doc,
    "recommended-version-tutorial-link",
    HTMLAnchorElement
  );
  const readmeLink = required(
    doc,
    "recommended-version-readme-link",
    HTMLAnchorElement
  );
  const dismissButton = required(
    doc,
    "recommended-version-dismiss",
    HTMLButtonElement
  );
  if (!dialog || !message || !recommendedLink || !bleedingEdgeLink || !tutorialLink || !readmeLink || !dismissButton) {
    return Promise.resolve();
  }
  const dontShow = doc.getElementById("recommended-version-dont-show-again");
  const footer = doc.getElementById("recommended-version-footer-link");
  return installRecommendedVersionNotice({
    dialog,
    message,
    recommendedLink,
    bleedingEdgeLink,
    tutorialLink,
    readmeLink,
    dismissButton,
    dontShowAgainCheckbox: dontShow instanceof HTMLInputElement ? dontShow : null,
    footerLink: footer instanceof HTMLAnchorElement ? footer : null
  }, opts);
}

// base/_shared.ts
var TYPE_REGISTRY = /* @__PURE__ */ new Map();

// base/rm_init_late.ts
var rmInitLate = { ctorModules: [] };

// base/type_name.ts
function ownOpenEhrTypeName(ctor) {
  if (typeof ctor !== "function")
    return void 0;
  if (!Object.hasOwn(ctor, "_typeName"))
    return void 0;
  const tag = ctor._typeName;
  return typeof tag === "string" && tag.length > 0 ? tag : void 0;
}
function openEhrTypeNameOfCtor(ctor) {
  const own = ownOpenEhrTypeName(ctor);
  if (own)
    return own;
  if (typeof ctor !== "function")
    return void 0;
  const name = ctor.name;
  return typeof name === "string" && name.length > 0 ? name : void 0;
}
function openEhrTypeName(obj) {
  if (obj === null || typeof obj !== "object")
    return void 0;
  const ctor = obj.constructor;
  if (typeof ctor !== "function" || ctor === Object || ctor === Array) {
    return void 0;
  }
  return openEhrTypeNameOfCtor(ctor);
}

// base/foundation_types/foundation_types.ts
var Any = class {
  static _typeName = "Any";
  /**
   * Optional init is applied only when an argument is passed.
   * `undefined` is a no-op so primitive wrappers can keep calling `super()`.
   * `applyRmInit` is late-bound (`rm_init_late.ts`), so this file does not
   * import `rm/` or `meta/` while it is still evaluating.
   */
  constructor(init) {
    if (init === void 0 || init === null)
      return;
    const applyRmInit2 = rmInitLate.applyRmInit;
    if (!applyRmInit2) {
      throw new Error("ehrtslib apply_rm_init.ts is not loaded; import base/mod.ts or openehr_base.ts");
    }
    applyRmInit2(this, init);
  }
  /**
   * Reference equality for reference types, value equality for value types.
   * @param other - Parameter
   * @returns Result value
   */
  equal(other) {
    return new Boolean2(this === other);
  }
  /**
   * Create new instance of a type.
   * Uses the type registry to look up constructors by name.
   * Types must be registered using registerType() before they can be instantiated.
   * 
   * **Security Note:** This method creates instances dynamically based on type name.
   * Do not use with untrusted input as it could instantiate arbitrary registered types.
   * Only use with type names from trusted sources (e.g., parsed from validated openEHR data).
   * 
   * @param a_type - The type name as a String
   * @returns A new instance of the specified type
   * @throws Error if the type is not registered
   */
  instance_of(a_type) {
    const typeName = a_type?.value?.toUpperCase() || "";
    const constructor = TYPE_REGISTRY.get(typeName);
    if (!constructor) {
      throw new Error(`Unknown type: ${a_type?.value}. Type must be registered using registerType() first.`);
    }
    return new constructor();
  }
  /**
   * Type name of an object as a string. May include generic parameters, as in \`"Interval<Time>"\`.
   * @param an_object - Parameter
   * @returns Result value
   */
  type_of(an_object) {
    const typeName = openEhrTypeName(an_object) ?? an_object.constructor.name;
    return String2.from(typeName);
  }
  /**
   * True if current object not equal to \`_other_\`. Returns not \`_equal_()\`.
   * @param other - Parameter
   * @returns Result value
   */
  not_equal(other) {
    return new Boolean2(!this.equal(other).value);
  }
};

// base/foundation_types/structure.ts
var Container = class extends Any {
  static _typeName = "Container";
};
var List = class _List extends Container {
  static _typeName = "List";
  _items = [];
  /**
   * Test for membership of a value.
   */
  has(v) {
    for (const item of this._items) {
      if (item.is_equal(v).value === true) {
        return new Boolean2(true);
      }
    }
    return new Boolean2(false);
  }
  /**
   * Return the number of items in the list.
   */
  count() {
    const int = new Integer();
    int.value = this._items.length;
    return int;
  }
  /**
   * Check if the list is empty.
   */
  is_empty() {
    return new Boolean2(this._items.length === 0);
  }
  /**
   * Test if all items satisfy a condition.
   */
  for_all(test) {
    for (const item of this._items) {
      if (!test(item).value) {
        return new Boolean2(false);
      }
    }
    return new Boolean2(true);
  }
  /**
   * Test if any item satisfies a condition.
   */
  there_exists(test) {
    for (const item of this._items) {
      if (test(item).value) {
        return new Boolean2(true);
      }
    }
    return new Boolean2(false);
  }
  /**
   * Get the item at index i (0-based).
   */
  item(i) {
    const idx = i.value;
    if (idx === void 0 || idx < 0 || idx >= this._items.length) {
      throw new Error(`Index out of bounds: ${idx}`);
    }
    return this._items[idx];
  }
  /**
   * Return first element.
   * @returns Result value
   */
  first() {
    if (this._items.length === 0) {
      throw new Error("Cannot get first item of empty list");
    }
    return this._items[0];
  }
  /**
   * Return last element.
   * @returns Result value
   */
  last() {
    if (this._items.length === 0) {
      throw new Error("Cannot get last item of empty list");
    }
    return this._items[this._items.length - 1];
  }
  /**
   * Add an item to the end of the list.
   */
  append(v) {
    this._items.push(v);
  }
  /**
   * Add an item to the beginning of the list.
   */
  prepend(v) {
    this._items.unshift(v);
  }
  /**
   * Append all items from another list.
   */
  extend(other) {
    const otherCount = other.count().value;
    if (otherCount !== void 0) {
      for (let i = 0; i < otherCount; i++) {
        const idx = new Integer();
        idx.value = i;
        this._items.push(other.item(idx));
      }
    }
  }
  /**
   * Remove the item at index i.
   */
  remove(i) {
    const idx = i.value;
    if (idx === void 0 || idx < 0 || idx >= this._items.length) {
      throw new Error(`Index out of bounds: ${idx}`);
    }
    this._items.splice(idx, 1);
  }
  /**
   * Find the index of the first occurrence of a value.
   * Returns -1 if not found.
   */
  index_of(v) {
    for (let i = 0; i < this._items.length; i++) {
      if (this._items[i].is_equal(v).value === true) {
        const idx2 = new Integer();
        idx2.value = i;
        return idx2;
      }
    }
    const idx = new Integer();
    idx.value = -1;
    return idx;
  }
  /**
   * Check value equality with another object.
   */
  is_equal(other) {
    if (!(other instanceof _List)) {
      return new Boolean2(false);
    }
    if (this._items.length !== other._items.length) {
      return new Boolean2(false);
    }
    for (let i = 0; i < this._items.length; i++) {
      if (!this._items[i].is_equal(other._items[i]).value) {
        return new Boolean2(false);
      }
    }
    return new Boolean2(true);
  }
  /**
   * Return a List of all items matching the predicate function.
   * @param test - Predicate function with signature (v: T) => Boolean
   * @returns List of matching items, empty list if no matches
   */
  matching(test) {
    const results = new _List();
    for (const item of this._items) {
      const testResult = test(item);
      if (testResult?.value === true) {
        results.append(item);
      }
    }
    return results;
  }
  /**
   * Return first item matching the predicate function, or undefined if no match.
   * @param test - Predicate function with signature (v: T) => Boolean
   * @returns First matching item or undefined
   */
  select(test) {
    for (const item of this._items) {
      const testResult = test(item);
      if (testResult?.value === true) {
        return item;
      }
    }
    return void 0;
  }
};

// base/foundation_types/primitive_types.ts
var Ordered = class extends Any {
  static _typeName = "Ordered";
  /**
   * True if current object less than or equal to \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  less_than_or_equal(other) {
    return new Boolean2(
      this.less_than(other).value || this.is_equal(other).value
    );
  }
  /**
   * True if current object greater than \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  greater_than(other) {
    return new Boolean2(
      !this.less_than(other).value && !this.is_equal(other).value
    );
  }
  /**
   * True if current object greater than or equal to \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  greater_than_or_equal(other) {
    return new Boolean2(!this.less_than(other).value);
  }
};
var String2 = class _String extends Ordered {
  static _typeName = "String";
  static {
    TYPE_REGISTRY.set("STRING", _String);
  }
  /**
   * The underlying primitive value.
   */
  value;
  /**
   * Creates a new String instance.
   * @param val - The primitive value to wrap
   */
  constructor(val) {
    super();
    this.value = val;
  }
  /**
   * Creates a String instance from a primitive value.
   * @param val - The primitive value to wrap
   * @returns A new String instance
   */
  static from(val) {
    return new _String(val);
  }
  /**
   * Compares this String with another for value equality.
   * @param other - The object to compare with
   * @returns true if the values are equal
   */
  is_equal(other) {
    if (other instanceof _String) {
      return new Boolean2(this.value === other.value);
    }
    return new Boolean2(false);
  }
  /**
   * True if string is empty, i.e. equal to "".
   * @returns Result value
   */
  is_empty() {
    return new Boolean2((this.value || "").length === 0);
  }
  /**
   * Number of characters in string.
   * @returns Result value
   */
  count() {
    const int = new Integer();
    int.value = (this.value || "").length;
    return int;
  }
  /**
   * True if string can be parsed as an integer.
   * @returns Result value
   */
  is_integer() {
    const val = this.value || "";
    const num = Number(val);
    return new Boolean2(
      !isNaN(num) && Number.isInteger(num) && val.trim() !== ""
    );
  }
  /**
   * Return the integer corresponding to the integer value represented in this string.
   * @returns Result value
   */
  as_integer() {
    const num = parseInt(this.value || "", 10);
    if (isNaN(num)) {
      throw new Error(`Cannot parse "${this.value}" as integer`);
    }
    return Integer.from(num);
  }
  /**
   * Concatenation operator - causes \`_other_\` to be appended to this string.
   * @param other - Parameter
   * @returns Result value
   */
  append(other) {
    return _String.from((this.value || "") + (other.value || ""));
  }
  /**
   * Convert string to lowercase.
   * @returns Result value
   */
  as_lower() {
    return _String.from((this.value || "").toLowerCase());
  }
  /**
   * Convert string to uppercase.
   * @returns Result value
   */
  as_upper() {
    return _String.from((this.value || "").toUpperCase());
  }
  /**
   * Lexical comparison of string content based on ordering in relevant character set.
   * @param other - Parameter
   * @returns Result value
   */
  less_than(other) {
    if (!(other instanceof _String)) {
      throw new Error("Cannot compare String with non-String");
    }
    return new Boolean2((this.value || "") < (other.value || ""));
  }
  /**
   * Return True if this String contains \`_other_\` (case-sensitive).
   * @param other - Parameter
   * @returns Result value
   */
  contains(other) {
    return new Boolean2((this.value || "").includes(other.value || ""));
  }
  /**
   * Extract a substring (1-based indexing in openEHR).
   * @param start - Start index (1-based)
   * @param end - End index (1-based)
   * @returns Result value
   */
  substring(start, end) {
    const startIdx = (start.value || 1) - 1;
    const endIdx = end.value || (this.value || "").length;
    return _String.from((this.value || "").substring(startIdx, endIdx));
  }
  /**
   * Find the index of a substring (1-based indexing in openEHR).
   * @param pattern - Pattern to find
   * @param from - Start index (1-based)
   * @returns Result value (1-based index or -1 if not found)
   */
  index_of(pattern, from) {
    const startIdx = (from.value || 1) - 1;
    const foundIdx = (this.value || "").indexOf(pattern.value || "", startIdx);
    const result = new Integer();
    result.value = foundIdx === -1 ? -1 : foundIdx + 1;
    return result;
  }
  /**
   * Split string by delimiter.
   * @param delimiter - Delimiter to split by
   * @returns Result value
   */
  split(delimiter) {
    const parts = (this.value || "").split(delimiter.value || "");
    const list = new List();
    for (const part of parts) {
      list.append(_String.from(part));
    }
    return list;
  }
};
var Ordered_Numeric = class extends Ordered {
  static _typeName = "Ordered_Numeric";
};
var Integer = class _Integer extends Ordered_Numeric {
  static _typeName = "Integer";
  static {
    TYPE_REGISTRY.set("INTEGER", _Integer);
  }
  /**
   * The underlying primitive value.
   */
  value;
  /**
   * Creates a new Integer instance.
   * @param val - The primitive value to wrap
   */
  constructor(val) {
    super();
    if (val !== void 0 && val !== null && !Number.isInteger(val)) {
      throw new Error(`Integer value must be an integer, got: ${val}`);
    }
    this.value = val;
  }
  /**
   * Creates a Integer instance from a primitive value.
   * @param val - The primitive value to wrap
   * @returns A new Integer instance
   */
  static from(val) {
    return new _Integer(val);
  }
  /**
   * Compares this Integer with another for value equality.
   * @param other - The object to compare with
   * @returns true if the values are equal
   */
  is_equal(other) {
    if (other instanceof _Integer) {
      return new Boolean2(this.value === other.value);
    }
    return new Boolean2(false);
  }
  /**
   * Lexical comparison for integers.
   * @param other - Parameter
   * @returns Result value
   */
  less_than(other) {
    if (!(other instanceof _Integer)) {
      throw new Error("Cannot compare Integer with non-Integer");
    }
    const thisVal = this.value || 0;
    const otherVal = other.value || 0;
    return new Boolean2(thisVal < otherVal);
  }
  /**
   * Integer addition.
   * @param other - Parameter
   * @returns Result value
   */
  add(other) {
    const thisVal = this.value || 0;
    const otherVal = other.value || 0;
    return _Integer.from(thisVal + otherVal);
  }
  /**
   * Integer subtraction.
   * @param other - Parameter
   * @returns Result value
   */
  subtract(other) {
    const thisVal = this.value || 0;
    const otherVal = other.value || 0;
    return _Integer.from(thisVal - otherVal);
  }
  /**
   * Integer multiplication.
   * @param other - Parameter
   * @returns Result value
   */
  multiply(other) {
    const thisVal = this.value || 0;
    const otherVal = other.value || 0;
    return _Integer.from(thisVal * otherVal);
  }
  /**
   * Integer division.
   * @param other - Parameter
   * @returns Result value
   */
  divide(other) {
    const thisVal = this.value || 0;
    const otherVal = other.value || 1;
    if (otherVal === 0) {
      throw new Error("Division by zero");
    }
    return thisVal / otherVal;
  }
  /**
   * Integer modulo.
   * @param other - Parameter
   * @returns Result value
   */
  modulo(other) {
    const thisVal = this.value || 0;
    const otherVal = other.value || 1;
    if (otherVal === 0) {
      throw new Error("Modulo by zero");
    }
    return _Integer.from(thisVal % otherVal);
  }
  /**
   * Generate negative of current value.
   * @returns Result value
   */
  negative() {
    return _Integer.from(-(this.value || 0));
  }
  /**
   * Integer exponentiation.
   * @param other - Parameter
   * @returns Result value
   */
  exponent(other) {
    const thisVal = this.value || 0;
    return Math.pow(thisVal, other);
  }
  // modulo, less_than, negative, and is_equal are implemented above
  /**
   * Reference equality for reference types, value equality for value types.
   * @param other - Parameter
   * @returns Result value
   */
  equal(other) {
    return new Boolean2(this === other);
  }
};
var Double = class _Double extends Ordered_Numeric {
  static _typeName = "Double";
  static {
    TYPE_REGISTRY.set("DOUBLE", _Double);
  }
  /**
   * The underlying primitive value.
   */
  value;
  /**
   * Creates a new Double instance.
   * @param val - The primitive value to wrap
   */
  constructor(val) {
    super();
    this.value = val;
  }
  /**
   * Creates a Double instance from a primitive value.
   * @param val - The primitive value to wrap
   * @returns A new Double instance
   */
  static from(val) {
    return new _Double(val);
  }
  /**
   * Return the greatest integer no greater than the value of this object.
   * @returns Result value
   */
  floor() {
    const thisVal = this.value || 0;
    return Integer.from(Math.floor(thisVal));
  }
  /**
   * Double-precision real number addition.
   * @param other - Parameter
   * @returns Result value
   */
  add(other) {
    const thisVal = this.value || 0;
    return thisVal + other;
  }
  /**
   * Double-precision real number subtraction.
   * @param other - Parameter
   * @returns Result value
   */
  subtract(other) {
    const thisVal = this.value || 0;
    return thisVal - other;
  }
  /**
   * Double-precision real number multiplication.
   * @param other - Parameter
   * @returns Result value
   */
  multiply(other) {
    const thisVal = this.value || 0;
    return thisVal * other;
  }
  /**
   * Double-precision real number division.
   * @param other - Parameter
   * @returns Result value
   */
  divide(other) {
    const thisVal = this.value || 0;
    if (other === 0) {
      throw new Error("Division by zero");
    }
    return thisVal / other;
  }
  /**
   * Double-precision real number exponentiation.
   * @param other - Parameter
   * @returns Result value
   */
  exponent(other) {
    const thisVal = this.value || 0;
    return Math.pow(thisVal, other);
  }
  /**
   * Returns True if current Double is less than \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  less_than(other) {
    if (other instanceof _Double) {
      const thisVal = this.value || 0;
      const otherVal = other.value || 0;
      return new Boolean2(thisVal < otherVal);
    }
    return new Boolean2(false);
  }
  /**
   * Generate negative of current Double value.
   * @returns Result value
   */
  negative() {
    const thisVal = this.value || 0;
    return -thisVal;
  }
  /**
   * Value equality: return True if \`this\` and \`_other_\` are attached to objects considered to be equal in value.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (other instanceof _Double) {
      const thisVal = this.value || 0;
      const otherVal = other.value || 0;
      return new Boolean2(thisVal === otherVal);
    }
    return new Boolean2(false);
  }
};
var Octet = class _Octet extends Ordered {
  static _typeName = "Octet";
  static {
    TYPE_REGISTRY.set("OCTET", _Octet);
  }
  /**
   * The underlying primitive value.
   */
  value;
  /**
   * Creates a new Octet instance.
   * @param val - The primitive value to wrap (0-255)
   */
  constructor(val) {
    super();
    if (val !== void 0 && val !== null && (!Number.isInteger(val) || val < 0 || val > 255)) {
      throw new Error(`Octet value must be an integer between 0 and 255, got: ${val}`);
    }
    this.value = val;
  }
  /**
   * Creates an Octet instance from a primitive value.
   * @param val - The primitive value to wrap
   * @returns A new Octet instance
   */
  static from(val) {
    return new _Octet(val);
  }
  /**
   * Returns True if current Octet is less than other.
   * @param other - Parameter
   * @returns Result value
   */
  less_than(other) {
    if (other instanceof _Octet) {
      const thisVal = this.value || 0;
      const otherVal = other.value || 0;
      return new Boolean2(thisVal < otherVal);
    }
    return new Boolean2(false);
  }
  /**
   * Value equality: return True if this and other are equal in value.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (other instanceof _Octet) {
      const thisVal = this.value || 0;
      const otherVal = other.value || 0;
      return new Boolean2(thisVal === otherVal);
    }
    return new Boolean2(false);
  }
};
var Character = class _Character extends Ordered {
  static _typeName = "Character";
  static {
    TYPE_REGISTRY.set("CHARACTER", _Character);
  }
  /**
   * The underlying primitive value.
   */
  value;
  /**
   * Creates a new Character instance.
   * @param val - The primitive value to wrap (single character)
   */
  constructor(val) {
    super();
    if (val !== void 0 && val !== null && val.length !== 1) {
      throw new Error(`Character value must be a single character, got: ${val}`);
    }
    this.value = val;
  }
  /**
   * Creates a Character instance from a primitive value.
   * @param val - The primitive value to wrap
   * @returns A new Character instance
   */
  static from(val) {
    return new _Character(val);
  }
  /**
   * Returns True if current Character is less than other.
   * @param other - Parameter
   * @returns Result value
   */
  less_than(other) {
    if (other instanceof _Character) {
      const thisVal = this.value || "";
      const otherVal = other.value || "";
      return new Boolean2(thisVal < otherVal);
    }
    return new Boolean2(false);
  }
  /**
   * Value equality: return True if this and other are equal in value.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (other instanceof _Character) {
      const thisVal = this.value || "";
      const otherVal = other.value || "";
      return new Boolean2(thisVal === otherVal);
    }
    return new Boolean2(false);
  }
};
var Boolean2 = class _Boolean extends Any {
  static _typeName = "Boolean";
  static {
    TYPE_REGISTRY.set("BOOLEAN", _Boolean);
  }
  /**
   * The underlying primitive value.
   */
  value;
  /**
   * Creates a new Boolean instance.
   * @param val - The primitive value to wrap
   */
  constructor(val) {
    super();
    this.value = val;
  }
  /**
   * Creates a Boolean instance from a primitive value.
   * @param val - The primitive value to wrap
   * @returns A new Boolean instance
   */
  static from(val) {
    return new _Boolean(val);
  }
  /**
   * Compares this Boolean with another for value equality.
   * @param other - The object to compare with
   * @returns true if the values are equal
   */
  is_equal(other) {
    if (other instanceof _Boolean) {
      return new _Boolean(this.value === other.value);
    }
    return new _Boolean(false);
  }
  /**
   * Logical conjunction of this with \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  conjunction(other) {
    return new _Boolean(this.value === true && other.value === true);
  }
  /**
   * Boolean semi-strict conjunction with \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  semistrict_conjunction(other) {
    if (this.value !== true) {
      return new _Boolean(false);
    }
    return new _Boolean(other.value === true);
  }
  /**
   * Boolean disjunction with \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  disjunction(other) {
    return new _Boolean(this.value === true || other.value === true);
  }
  /**
   * Boolean semi-strict disjunction with \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  semistrict_disjunction(other) {
    if (this.value === true) {
      return new _Boolean(true);
    }
    return new _Boolean(other.value === true);
  }
  /**
   * Boolean exclusive or with \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  exclusive_disjunction(other) {
    return new _Boolean(this.value === true !== (other.value === true));
  }
  /**
   * Boolean implication of \`_other_\` (semi-strict)
   * @param other - Parameter
   * @returns Result value
   */
  implication(other) {
    if (this.value !== true) {
      return new _Boolean(true);
    }
    return new _Boolean(other.value === true);
  }
  /**
   * Boolean negation of the current value.
   * @returns Result value
   */
  negation() {
    return new _Boolean(this.value !== true);
  }
};
var Real = class _Real extends Ordered_Numeric {
  static _typeName = "Real";
  static {
    TYPE_REGISTRY.set("REAL", _Real);
  }
  /**
   * The underlying primitive value.
   */
  value;
  /**
   * Creates a new Real instance.
   * @param val - The primitive value to wrap
   */
  constructor(val) {
    super();
    this.value = val;
  }
  /**
   * Creates a Real instance from a primitive value.
   * @param val - The primitive value to wrap
   * @returns A new Real instance
   */
  static from(val) {
    return new _Real(val);
  }
  /**
   * Return the greatest integer no greater than the value of this object.
   * @returns Result value
   */
  floor() {
    const thisVal = this.value || 0;
    return Integer.from(Math.floor(thisVal));
  }
  /**
   * Real number addition.
   * @param other - Parameter
   * @returns Result value
   */
  add(other) {
    const thisVal = this.value || 0;
    return thisVal + other;
  }
  /**
   * Real number subtraction.
   * @param other - Parameter
   * @returns Result value
   */
  subtract(other) {
    const thisVal = this.value || 0;
    return thisVal - other;
  }
  /**
   * Real number multiplication.
   * @param other - Parameter
   * @returns Result value
   */
  multiply(other) {
    const thisVal = this.value || 0;
    return thisVal * other;
  }
  /**
   * Real number division.
   * @param other - Parameter
   * @returns Result value
   */
  divide(other) {
    const thisVal = this.value || 0;
    if (other === 0) {
      throw new Error("Division by zero");
    }
    return thisVal / other;
  }
  /**
   * Real number exponentiation.
   * @param other - Parameter
   * @returns Result value
   */
  exponent(other) {
    const thisVal = this.value || 0;
    return Math.pow(thisVal, other);
  }
  /**
   * Returns True if current Real is less than \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  less_than(other) {
    if (other instanceof _Real) {
      const thisVal = this.value || 0;
      const otherVal = other.value || 0;
      return new Boolean2(thisVal < otherVal);
    }
    return new Boolean2(false);
  }
  /**
   * Generate negative of current Real value.
   * @returns Result value
   */
  negative() {
    const thisVal = this.value || 0;
    return -thisVal;
  }
  /**
   * Value equality: return True if \`this\` and \`_other_\` are attached to objects considered to be equal in value.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (other instanceof _Real) {
      const thisVal = this.value || 0;
      const otherVal = other.value || 0;
      return new Boolean2(thisVal === otherVal);
    }
    return new Boolean2(false);
  }
};
var Integer64 = class _Integer64 extends Ordered_Numeric {
  static _typeName = "Integer64";
  static {
    TYPE_REGISTRY.set("INTEGER64", _Integer64);
  }
  /**
   * The underlying primitive value.
   */
  value;
  /**
   * Creates a new Integer64 instance.
   * @param val - The primitive value to wrap
   */
  constructor(val) {
    super();
    if (val !== void 0 && val !== null && !Number.isInteger(val)) {
      throw new Error(`Integer64 value must be an integer, got: ${val}`);
    }
    this.value = val;
  }
  /**
   * Creates a Integer64 instance from a primitive value.
   * @param val - The primitive value to wrap
   * @returns A new Integer64 instance
   */
  static from(val) {
    return new _Integer64(val);
  }
  /**
   * Compares this Integer64 with another for value equality.
   * @param other - The object to compare with
   * @returns true if the values are equal
   */
  is_equal(other) {
    if (other instanceof _Integer64) {
      return new Boolean2(this.value === other.value);
    }
    return new Boolean2(false);
  }
  /**
   * Lexical comparison for large integers.
   * @param other - Parameter
   * @returns Result value
   */
  less_than(other) {
    if (!(other instanceof _Integer64)) {
      throw new Error("Cannot compare Integer64 with non-Integer64");
    }
    const thisVal = this.value || 0;
    const otherVal = other.value || 0;
    return new Boolean2(thisVal < otherVal);
  }
  /**
   * Large integer addition.
   * @param other - Parameter
   * @returns Result value
   */
  add(other) {
    const thisVal = this.value || 0;
    const otherVal = other.value || 0;
    return _Integer64.from(thisVal + otherVal);
  }
  /**
   * Large integer subtraction.
   * @param other - Parameter
   * @returns Result value
   */
  subtract(other) {
    const thisVal = this.value || 0;
    const otherVal = other.value || 0;
    return _Integer64.from(thisVal - otherVal);
  }
  /**
   * Large integer multiplication.
   * @param other - Parameter
   * @returns Result value
   */
  multiply(other) {
    const thisVal = this.value || 0;
    const otherVal = other.value || 0;
    return _Integer64.from(thisVal * otherVal);
  }
  /**
   * Large integer division.
   * @param other - Parameter
   * @returns Result value
   */
  divide(other) {
    const thisVal = this.value || 0;
    const otherVal = other.value || 1;
    if (otherVal === 0) {
      throw new Error("Division by zero");
    }
    return thisVal / otherVal;
  }
  /**
   * Large integer exponentiation.
   * @param other - Parameter
   * @returns Result value
   */
  exponent(other) {
    const thisVal = this.value || 0;
    return Math.pow(thisVal, other);
  }
  /**
   * Large integer modulus.
   * @param mod - Parameter
   * @returns Result value
   */
  modulo(mod) {
    const thisVal = this.value || 0;
    const modVal = mod.value || 1;
    if (modVal === 0) {
      throw new Error("Modulo by zero");
    }
    return _Integer64.from(thisVal % modVal);
  }
  /**
   * Generate negative of current Integer value.
   * @returns Result value
   */
  negative() {
    return _Integer64.from(-(this.value || 0));
  }
  /**
   * Reference equality for reference types, value equality for value types.
   * @param other - Parameter
   * @returns Result value
   */
  equal(other) {
    return new Boolean2(this === other);
  }
};

// base/foundation_types/interval.ts
var Interval = class _Interval extends Any {
  static _typeName = "Interval";
  /**
   * Lower bound.
   */
  lower;
  /**
   * Upper bound.
   */
  upper;
  /**
   * Internal storage for lower_unbounded
   * @protected
   */
  _lower_unbounded;
  /**
   * True if \`_lower_\` boundary open (i.e. = \`-infinity\`).
   */
  get lower_unbounded() {
    return this._lower_unbounded?.value;
  }
  /**
   * Gets the Boolean wrapper object for lower_unbounded.
   * Use this to access Boolean methods.
   */
  get $lower_unbounded() {
    return this._lower_unbounded;
  }
  /**
   * Sets lower_unbounded from either a primitive value or Boolean wrapper.
   */
  set lower_unbounded(val) {
    if (val === void 0 || val === null) {
      this._lower_unbounded = void 0;
    } else if (typeof val === "boolean") {
      this._lower_unbounded = Boolean2.from(val);
    } else {
      this._lower_unbounded = val;
    }
  }
  /**
   * Internal storage for upper_unbounded
   * @protected
   */
  _upper_unbounded;
  /**
   * True if \`_upper_\` boundary open (i.e. = \`+infinity\`).
   */
  get upper_unbounded() {
    return this._upper_unbounded?.value;
  }
  /**
   * Gets the Boolean wrapper object for upper_unbounded.
   * Use this to access Boolean methods.
   */
  get $upper_unbounded() {
    return this._upper_unbounded;
  }
  /**
   * Sets upper_unbounded from either a primitive value or Boolean wrapper.
   */
  set upper_unbounded(val) {
    if (val === void 0 || val === null) {
      this._upper_unbounded = void 0;
    } else if (typeof val === "boolean") {
      this._upper_unbounded = Boolean2.from(val);
    } else {
      this._upper_unbounded = val;
    }
  }
  /**
   * Internal storage for lower_included
   * @protected
   */
  _lower_included;
  /**
   * True if \`_lower_\` boundary value included in range, if \`not _lower_unbounded_\`.
   */
  get lower_included() {
    return this._lower_included?.value;
  }
  /**
   * Gets the Boolean wrapper object for lower_included.
   * Use this to access Boolean methods.
   */
  get $lower_included() {
    return this._lower_included;
  }
  /**
   * Sets lower_included from either a primitive value or Boolean wrapper.
   */
  set lower_included(val) {
    if (val === void 0 || val === null) {
      this._lower_included = void 0;
    } else if (typeof val === "boolean") {
      this._lower_included = Boolean2.from(val);
    } else {
      this._lower_included = val;
    }
  }
  /**
   * Internal storage for upper_included
   * @protected
   */
  _upper_included;
  /**
   * True if \`_upper_\` boundary value included in range if \`not _upper_unbounded_\`.
   */
  get upper_included() {
    return this._upper_included?.value;
  }
  /**
   * Gets the Boolean wrapper object for upper_included.
   * Use this to access Boolean methods.
   */
  get $upper_included() {
    return this._upper_included;
  }
  /**
   * Sets upper_included from either a primitive value or Boolean wrapper.
   */
  set upper_included(val) {
    if (val === void 0 || val === null) {
      this._upper_included = void 0;
    } else if (typeof val === "boolean") {
      this._upper_included = Boolean2.from(val);
    } else {
      this._upper_included = val;
    }
  }
  /**
   * True if current object's interval is semantically same as \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (!(other instanceof _Interval)) {
      return new Boolean2(false);
    }
    const otherInterval = other;
    if (this.lower_unbounded !== otherInterval.lower_unbounded) {
      return new Boolean2(false);
    }
    if (!this.lower_unbounded) {
      if (this.lower === void 0 || otherInterval.lower === void 0) {
        return new Boolean2(false);
      }
      if (!this.lower.is_equal(otherInterval.lower).value) {
        return new Boolean2(false);
      }
      if (this.lower_included !== otherInterval.lower_included) {
        return new Boolean2(false);
      }
    }
    if (this.upper_unbounded !== otherInterval.upper_unbounded) {
      return new Boolean2(false);
    }
    if (!this.upper_unbounded) {
      if (this.upper === void 0 || otherInterval.upper === void 0) {
        return new Boolean2(false);
      }
      if (!this.upper.is_equal(otherInterval.upper).value) {
        return new Boolean2(false);
      }
      if (this.upper_included !== otherInterval.upper_included) {
        return new Boolean2(false);
      }
    }
    return new Boolean2(true);
  }
};
var Proper_interval = class extends Interval {
  static _typeName = "Proper_interval";
  /**
   * True if the value \`e\` is properly contained in this Interval.
   * @param e - Parameter
   * @returns Result value
   */
  has(e) {
    if (!this.lower_unbounded && this.lower !== void 0) {
      const cmp = e.less_than(this.lower);
      if (cmp.value === true)
        return new Boolean2(false);
      if (!this.lower_included) {
        const eq = e.is_equal(this.lower);
        if (eq.value === true)
          return new Boolean2(false);
      }
    }
    if (!this.upper_unbounded && this.upper !== void 0) {
      const cmp = this.upper.less_than(e);
      if (cmp.value === true)
        return new Boolean2(false);
      if (!this.upper_included) {
        const eq = e.is_equal(this.upper);
        if (eq.value === true)
          return new Boolean2(false);
      }
    }
    return new Boolean2(true);
  }
  /**
   * True if there is any overlap between intervals represented by Current and \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  intersects(other) {
    if (!this.upper_unbounded && this.upper !== void 0 && !other.lower_unbounded && other.lower !== void 0) {
      if (this.upper.less_than(other.lower).value) {
        return new Boolean2(false);
      }
      if (this.upper.is_equal(other.lower).value && (!this.upper_included || !other.lower_included)) {
        return new Boolean2(false);
      }
    }
    if (!other.upper_unbounded && other.upper !== void 0 && !this.lower_unbounded && this.lower !== void 0) {
      if (other.upper.less_than(this.lower).value) {
        return new Boolean2(false);
      }
      if (other.upper.is_equal(this.lower).value && (!other.upper_included || !this.lower_included)) {
        return new Boolean2(false);
      }
    }
    return new Boolean2(true);
  }
  /**
   * True if current interval properly contains \`_other_\`.
   * @param other - Parameter
   * @returns Result value
   */
  contains(other) {
    if (!other.lower_unbounded && other.lower !== void 0) {
      if (this.lower_unbounded) {
      } else if (this.lower === void 0) {
        return new Boolean2(false);
      } else {
        if (this.lower.less_than(other.lower).value) {
        } else if (this.lower.is_equal(other.lower).value) {
          if (!this.lower_included && other.lower_included) {
            return new Boolean2(false);
          }
        } else {
          return new Boolean2(false);
        }
      }
    }
    if (!other.upper_unbounded && other.upper !== void 0) {
      if (this.upper_unbounded) {
      } else if (this.upper === void 0) {
        return new Boolean2(false);
      } else {
        if (other.upper.less_than(this.upper).value) {
        } else if (this.upper.is_equal(other.upper).value) {
          if (!this.upper_included && other.upper_included) {
            return new Boolean2(false);
          }
        } else {
          return new Boolean2(false);
        }
      }
    }
    return new Boolean2(true);
  }
};
var Multiplicity_interval = class _Multiplicity_interval extends Proper_interval {
  static _typeName = "Multiplicity_interval";
  static {
    TYPE_REGISTRY.set("MULTIPLICITY_INTERVAL", _Multiplicity_interval);
  }
  /**
   * True if this interval imposes no constraints, i.e. is set to `0..*`.
   * @returns Result value
   */
  is_open() {
    const lowerVal = this.lower?.value || 0;
    return new Boolean2(
      lowerVal === 0 && this.upper_unbounded === true
    );
  }
  /**
   * True if this interval expresses optionality, i.e. \`0..1\`.
   * @returns Result value
   */
  is_optional() {
    const lowerVal = this.lower?.value || 0;
    const upperVal = this.upper?.value || 0;
    return new Boolean2(
      lowerVal === 0 && upperVal === 1
    );
  }
  /**
   * True if this interval expresses mandation, i.e. \`1..1\`.
   * @returns Result value
   */
  is_mandatory() {
    const lowerVal = this.lower?.value || 0;
    const upperVal = this.upper?.value || 0;
    return new Boolean2(
      lowerVal === 1 && upperVal === 1
    );
  }
  /**
   * True if this interval is set to \`0..0\`.
   * @returns Result value
   */
  is_prohibited() {
    const lowerVal = this.lower?.value || 0;
    const upperVal = this.upper?.value || 0;
    return new Boolean2(
      lowerVal === 0 && upperVal === 0
    );
  }
};

// meta/rm_attribute_meta.generated.ts
var RM_CLASSES = {
  "Any": {
    "isAbstract": true,
    "ancestors": []
  },
  "Hash": {
    "isAbstract": false,
    "ancestors": [
      "Container"
    ]
  },
  "Container": {
    "isAbstract": true,
    "ancestors": [
      "Any"
    ]
  },
  "List": {
    "isAbstract": false,
    "ancestors": [
      "Container"
    ]
  },
  "Set": {
    "isAbstract": false,
    "ancestors": [
      "Container"
    ]
  },
  "Array": {
    "isAbstract": false,
    "ancestors": [
      "Container"
    ]
  },
  "Uri": {
    "isAbstract": false,
    "ancestors": [
      "String"
    ]
  },
  "Ordered_Numeric": {
    "isAbstract": true,
    "ancestors": [
      "Ordered",
      "Numeric"
    ]
  },
  "Integer": {
    "isAbstract": false,
    "ancestors": [
      "Ordered_Numeric"
    ]
  },
  "Double": {
    "isAbstract": false,
    "ancestors": [
      "Ordered_Numeric"
    ]
  },
  "Numeric": {
    "isAbstract": true,
    "ancestors": [
      "Any"
    ]
  },
  "Octet": {
    "isAbstract": false,
    "ancestors": [
      "Ordered"
    ]
  },
  "Character": {
    "isAbstract": false,
    "ancestors": [
      "Ordered"
    ]
  },
  "Boolean": {
    "isAbstract": false,
    "ancestors": [
      "Any"
    ]
  },
  "String": {
    "isAbstract": false,
    "ancestors": [
      "Ordered"
    ]
  },
  "Real": {
    "isAbstract": false,
    "ancestors": [
      "Ordered_Numeric"
    ]
  },
  "Integer64": {
    "isAbstract": false,
    "ancestors": [
      "Ordered_Numeric"
    ]
  },
  "Ordered": {
    "isAbstract": true,
    "ancestors": [
      "Any"
    ]
  },
  "Iso8601_date_time": {
    "isAbstract": false,
    "ancestors": [
      "Iso8601_type"
    ]
  },
  "Iso8601_duration": {
    "isAbstract": false,
    "ancestors": [
      "Iso8601_type"
    ]
  },
  "Iso8601_time": {
    "isAbstract": false,
    "ancestors": [
      "Iso8601_type"
    ]
  },
  "Iso8601_type": {
    "isAbstract": true,
    "ancestors": [
      "Temporal",
      "Time_Definitions"
    ]
  },
  "Iso8601_date": {
    "isAbstract": false,
    "ancestors": [
      "Iso8601_type"
    ]
  },
  "Temporal": {
    "isAbstract": true,
    "ancestors": [
      "Ordered"
    ]
  },
  "Multiplicity_interval": {
    "isAbstract": false,
    "ancestors": [
      "Proper_interval"
    ]
  },
  "Interval": {
    "isAbstract": true,
    "ancestors": [
      "Any"
    ]
  },
  "Cardinality": {
    "isAbstract": false,
    "ancestors": []
  },
  "Terminology_code": {
    "isAbstract": false,
    "ancestors": [
      "Any"
    ]
  },
  "Terminology_term": {
    "isAbstract": false,
    "ancestors": [
      "Any"
    ]
  },
  "ARCHETYPE_ID": {
    "isAbstract": false,
    "ancestors": [
      "OBJECT_ID"
    ]
  },
  "GENERIC_ID": {
    "isAbstract": false,
    "ancestors": [
      "OBJECT_ID"
    ]
  },
  "HIER_OBJECT_ID": {
    "isAbstract": false,
    "ancestors": [
      "UID_BASED_ID"
    ]
  },
  "LOCATABLE_REF": {
    "isAbstract": false,
    "ancestors": [
      "OBJECT_REF"
    ]
  },
  "OBJECT_ID": {
    "isAbstract": true,
    "ancestors": []
  },
  "OBJECT_REF": {
    "isAbstract": false,
    "ancestors": []
  },
  "OBJECT_VERSION_ID": {
    "isAbstract": false,
    "ancestors": [
      "UID_BASED_ID"
    ]
  },
  "PARTY_REF": {
    "isAbstract": false,
    "ancestors": [
      "OBJECT_REF"
    ]
  },
  "TERMINOLOGY_ID": {
    "isAbstract": false,
    "ancestors": [
      "OBJECT_ID"
    ]
  },
  "VERSION_TREE_ID": {
    "isAbstract": false,
    "ancestors": []
  },
  "UID_BASED_ID": {
    "isAbstract": true,
    "ancestors": [
      "OBJECT_ID"
    ]
  },
  "UUID": {
    "isAbstract": false,
    "ancestors": [
      "UID"
    ]
  },
  "INTERNET_ID": {
    "isAbstract": false,
    "ancestors": [
      "UID"
    ]
  },
  "UID": {
    "isAbstract": true,
    "ancestors": []
  },
  "ISO_OID": {
    "isAbstract": false,
    "ancestors": [
      "UID"
    ]
  },
  "TEMPLATE_ID": {
    "isAbstract": false,
    "ancestors": [
      "OBJECT_ID"
    ]
  },
  "ACCESS_GROUP_REF": {
    "isAbstract": false,
    "ancestors": [
      "OBJECT_REF"
    ]
  },
  "OPENEHR_DEFINITIONS": {
    "isAbstract": false,
    "ancestors": [
      "BASIC_DEFINITIONS"
    ]
  },
  "BASIC_DEFINITIONS": {
    "isAbstract": false,
    "ancestors": []
  },
  "VALIDITY_KIND": {
    "isAbstract": false,
    "ancestors": [
      "String"
    ]
  },
  "VERSION_STATUS": {
    "isAbstract": false,
    "ancestors": [
      "String"
    ]
  },
  "Env": {
    "isAbstract": false,
    "ancestors": []
  },
  "Statistical_evaluator": {
    "isAbstract": false,
    "ancestors": []
  },
  "Locale": {
    "isAbstract": false,
    "ancestors": []
  },
  "Math": {
    "isAbstract": false,
    "ancestors": []
  },
  "Quantity_converter": {
    "isAbstract": false,
    "ancestors": []
  },
  "Comparable": {
    "isAbstract": true,
    "ancestors": []
  },
  "TUPLE": {
    "isAbstract": false,
    "ancestors": []
  },
  "FUNCTION": {
    "isAbstract": false,
    "ancestors": [
      "ROUTINE"
    ]
  },
  "TUPLE1": {
    "isAbstract": false,
    "ancestors": [
      "TUPLE"
    ]
  },
  "TUPLE2": {
    "isAbstract": false,
    "ancestors": [
      "TUPLE"
    ]
  },
  "ROUTINE": {
    "isAbstract": false,
    "ancestors": []
  },
  "PROCEDURE": {
    "isAbstract": false,
    "ancestors": [
      "ROUTINE"
    ]
  },
  "Iso8601_timezone": {
    "isAbstract": false,
    "ancestors": [
      "Iso8601_type"
    ]
  },
  "Time_Definitions": {
    "isAbstract": false,
    "ancestors": []
  },
  "Proper_interval": {
    "isAbstract": false,
    "ancestors": [
      "Interval"
    ]
  },
  "Point_interval": {
    "isAbstract": false,
    "ancestors": [
      "Interval"
    ]
  },
  "CODE_PHRASE": {
    "isAbstract": false,
    "ancestors": []
  },
  "AUTHORED_RESOURCE": {
    "isAbstract": true,
    "ancestors": []
  },
  "RESOURCE_DESCRIPTION": {
    "isAbstract": false,
    "ancestors": []
  },
  "TRANSLATION_DETAILS": {
    "isAbstract": false,
    "ancestors": []
  },
  "RESOURCE_DESCRIPTION_ITEM": {
    "isAbstract": false,
    "ancestors": []
  },
  "RESOURCE_ANNOTATIONS": {
    "isAbstract": false,
    "ancestors": []
  },
  "PATHABLE": {
    "isAbstract": true,
    "ancestors": [
      "Any"
    ]
  },
  "LINK": {
    "isAbstract": false,
    "ancestors": []
  },
  "LOCATABLE": {
    "isAbstract": true,
    "ancestors": [
      "PATHABLE"
    ]
  },
  "ARCHETYPED": {
    "isAbstract": false,
    "ancestors": []
  },
  "FEEDER_AUDIT": {
    "isAbstract": false,
    "ancestors": []
  },
  "FEEDER_AUDIT_DETAILS": {
    "isAbstract": false,
    "ancestors": []
  },
  "VERSIONED_OBJECT": {
    "isAbstract": false,
    "ancestors": []
  },
  "CONTRIBUTION": {
    "isAbstract": false,
    "ancestors": []
  },
  "VERSION": {
    "isAbstract": true,
    "ancestors": []
  },
  "IMPORTED_VERSION": {
    "isAbstract": false,
    "ancestors": [
      "VERSION"
    ]
  },
  "ORIGINAL_VERSION": {
    "isAbstract": false,
    "ancestors": [
      "VERSION"
    ]
  },
  "REVISION_HISTORY_ITEM": {
    "isAbstract": false,
    "ancestors": []
  },
  "AUDIT_DETAILS": {
    "isAbstract": false,
    "ancestors": []
  },
  "ATTESTATION": {
    "isAbstract": false,
    "ancestors": [
      "AUDIT_DETAILS"
    ]
  },
  "PARTICIPATION": {
    "isAbstract": false,
    "ancestors": []
  },
  "PARTY_PROXY": {
    "isAbstract": true,
    "ancestors": []
  },
  "PARTY_IDENTIFIED": {
    "isAbstract": false,
    "ancestors": [
      "PARTY_PROXY"
    ]
  },
  "PARTY_SELF": {
    "isAbstract": false,
    "ancestors": [
      "PARTY_PROXY"
    ]
  },
  "PARTY_RELATED": {
    "isAbstract": false,
    "ancestors": [
      "PARTY_IDENTIFIED"
    ]
  },
  "REVISION_HISTORY": {
    "isAbstract": false,
    "ancestors": []
  },
  "VERSIONED_FOLDER": {
    "isAbstract": false,
    "ancestors": [
      "VERSIONED_OBJECT"
    ]
  },
  "FOLDER": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "ITEM_TAG": {
    "isAbstract": false,
    "ancestors": []
  },
  "DATA_STRUCTURE": {
    "isAbstract": true,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "ITEM_STRUCTURE": {
    "isAbstract": true,
    "ancestors": [
      "DATA_STRUCTURE"
    ]
  },
  "ITEM_TREE": {
    "isAbstract": false,
    "ancestors": [
      "ITEM_STRUCTURE"
    ]
  },
  "ITEM_SINGLE": {
    "isAbstract": false,
    "ancestors": [
      "ITEM_STRUCTURE"
    ]
  },
  "ITEM_TABLE": {
    "isAbstract": false,
    "ancestors": [
      "ITEM_STRUCTURE"
    ]
  },
  "ITEM_LIST": {
    "isAbstract": false,
    "ancestors": [
      "ITEM_STRUCTURE"
    ]
  },
  "EVENT": {
    "isAbstract": true,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "POINT_EVENT": {
    "isAbstract": false,
    "ancestors": [
      "EVENT"
    ]
  },
  "INTERVAL_EVENT": {
    "isAbstract": false,
    "ancestors": [
      "EVENT"
    ]
  },
  "HISTORY": {
    "isAbstract": false,
    "ancestors": [
      "DATA_STRUCTURE"
    ]
  },
  "ITEM": {
    "isAbstract": true,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "CLUSTER": {
    "isAbstract": false,
    "ancestors": [
      "ITEM"
    ]
  },
  "ELEMENT": {
    "isAbstract": false,
    "ancestors": [
      "ITEM"
    ]
  },
  "DATA_VALUE": {
    "isAbstract": true,
    "ancestors": [
      "OPENEHR_DEFINITIONS"
    ]
  },
  "DV_BOOLEAN": {
    "isAbstract": false,
    "ancestors": [
      "DATA_VALUE"
    ]
  },
  "DV_STATE": {
    "isAbstract": false,
    "ancestors": [
      "DATA_VALUE"
    ]
  },
  "DV_IDENTIFIER": {
    "isAbstract": false,
    "ancestors": [
      "DATA_VALUE"
    ]
  },
  "DV_ENCAPSULATED": {
    "isAbstract": true,
    "ancestors": [
      "DATA_VALUE"
    ]
  },
  "DV_MULTIMEDIA": {
    "isAbstract": false,
    "ancestors": [
      "DV_ENCAPSULATED"
    ]
  },
  "DV_PARSABLE": {
    "isAbstract": false,
    "ancestors": [
      "DV_ENCAPSULATED"
    ]
  },
  "DV_PARAGRAPH": {
    "isAbstract": false,
    "ancestors": [
      "DATA_VALUE"
    ]
  },
  "DV_TEXT": {
    "isAbstract": false,
    "ancestors": [
      "DATA_VALUE"
    ]
  },
  "DV_CODED_TEXT": {
    "isAbstract": false,
    "ancestors": [
      "DV_TEXT"
    ]
  },
  "TERM_MAPPING": {
    "isAbstract": false,
    "ancestors": []
  },
  "DV_ORDERED": {
    "isAbstract": true,
    "ancestors": [
      "DATA_VALUE",
      "Ordered"
    ]
  },
  "DV_INTERVAL": {
    "isAbstract": false,
    "ancestors": [
      "DATA_VALUE",
      "Interval"
    ]
  },
  "REFERENCE_RANGE": {
    "isAbstract": false,
    "ancestors": []
  },
  "DV_QUANTIFIED": {
    "isAbstract": true,
    "ancestors": [
      "DV_ORDERED"
    ]
  },
  "DV_PROPORTION": {
    "isAbstract": false,
    "ancestors": [
      "PROPORTION_KIND",
      "DV_AMOUNT"
    ]
  },
  "PROPORTION_KIND": {
    "isAbstract": false,
    "ancestors": [
      "Integer"
    ]
  },
  "DV_AMOUNT": {
    "isAbstract": true,
    "ancestors": [
      "DV_QUANTIFIED"
    ]
  },
  "DV_QUANTITY": {
    "isAbstract": false,
    "ancestors": [
      "DV_AMOUNT"
    ]
  },
  "DV_COUNT": {
    "isAbstract": false,
    "ancestors": [
      "DV_AMOUNT"
    ]
  },
  "DV_ABSOLUTE_QUANTITY": {
    "isAbstract": true,
    "ancestors": [
      "DV_QUANTIFIED"
    ]
  },
  "DV_ORDINAL": {
    "isAbstract": false,
    "ancestors": [
      "DV_ORDERED"
    ]
  },
  "DV_SCALE": {
    "isAbstract": false,
    "ancestors": [
      "DV_ORDERED"
    ]
  },
  "DV_DURATION": {
    "isAbstract": false,
    "ancestors": [
      "DV_AMOUNT",
      "Iso8601_duration"
    ]
  },
  "DV_TEMPORAL": {
    "isAbstract": true,
    "ancestors": [
      "DV_ABSOLUTE_QUANTITY"
    ]
  },
  "DV_DATE": {
    "isAbstract": false,
    "ancestors": [
      "DV_TEMPORAL",
      "Iso8601_date"
    ]
  },
  "DV_TIME": {
    "isAbstract": false,
    "ancestors": [
      "DV_TEMPORAL",
      "Iso8601_time"
    ]
  },
  "DV_DATE_TIME": {
    "isAbstract": false,
    "ancestors": [
      "DV_TEMPORAL",
      "Iso8601_date_time"
    ]
  },
  "DV_TIME_SPECIFICATION": {
    "isAbstract": true,
    "ancestors": [
      "DATA_VALUE"
    ]
  },
  "DV_PERIODIC_TIME_SPECIFICATION": {
    "isAbstract": false,
    "ancestors": [
      "DV_TIME_SPECIFICATION"
    ]
  },
  "DV_GENERAL_TIME_SPECIFICATION": {
    "isAbstract": false,
    "ancestors": [
      "DV_TIME_SPECIFICATION"
    ]
  },
  "DV_URI": {
    "isAbstract": false,
    "ancestors": [
      "DATA_VALUE"
    ]
  },
  "DV_EHR_URI": {
    "isAbstract": false,
    "ancestors": [
      "DV_URI"
    ]
  },
  "EXTERNAL_ENVIRONMENT_ACCESS": {
    "isAbstract": true,
    "ancestors": [
      "TERMINOLOGY_SERVICE",
      "MEASUREMENT_SERVICE"
    ]
  },
  "MEASUREMENT_SERVICE": {
    "isAbstract": false,
    "ancestors": []
  },
  "OPENEHR_TERMINOLOGY_GROUP_IDENTIFIERS": {
    "isAbstract": false,
    "ancestors": []
  },
  "OPENEHR_CODE_SET_IDENTIFIERS": {
    "isAbstract": false,
    "ancestors": []
  },
  "TERMINOLOGY_SERVICE": {
    "isAbstract": false,
    "ancestors": [
      "OPENEHR_TERMINOLOGY_GROUP_IDENTIFIERS",
      "OPENEHR_CODE_SET_IDENTIFIERS"
    ]
  },
  "CODE_SET_ACCESS": {
    "isAbstract": false,
    "ancestors": []
  },
  "TERMINOLOGY_ACCESS": {
    "isAbstract": false,
    "ancestors": []
  },
  "EHR": {
    "isAbstract": false,
    "ancestors": []
  },
  "VERSIONED_EHR_ACCESS": {
    "isAbstract": false,
    "ancestors": [
      "VERSIONED_OBJECT"
    ]
  },
  "VERSIONED_EHR_STATUS": {
    "isAbstract": false,
    "ancestors": [
      "VERSIONED_OBJECT"
    ]
  },
  "VERSIONED_COMPOSITION": {
    "isAbstract": false,
    "ancestors": [
      "VERSIONED_OBJECT"
    ]
  },
  "EHR_ACCESS": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "EHR_STATUS": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "ACCESS_CONTROL_SETTINGS": {
    "isAbstract": true,
    "ancestors": []
  },
  "EXTRACT": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "EXTRACT_ACTION_REQUEST": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "EXTRACT_CHAPTER": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "EXTRACT_CONTENT_ITEM": {
    "isAbstract": true,
    "ancestors": [
      "EXTRACT_ITEM"
    ]
  },
  "EXTRACT_ENTITY_CHAPTER": {
    "isAbstract": false,
    "ancestors": [
      "EXTRACT_CHAPTER"
    ]
  },
  "EXTRACT_ENTITY_MANIFEST": {
    "isAbstract": false,
    "ancestors": []
  },
  "EXTRACT_ERROR": {
    "isAbstract": false,
    "ancestors": []
  },
  "EXTRACT_FOLDER": {
    "isAbstract": false,
    "ancestors": [
      "EXTRACT_ITEM"
    ]
  },
  "EXTRACT_ITEM": {
    "isAbstract": true,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "EXTRACT_MANIFEST": {
    "isAbstract": false,
    "ancestors": []
  },
  "EXTRACT_PARTICIPATION": {
    "isAbstract": false,
    "ancestors": []
  },
  "EXTRACT_REQUEST": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "EXTRACT_SPEC": {
    "isAbstract": false,
    "ancestors": []
  },
  "EXTRACT_UPDATE_SPEC": {
    "isAbstract": false,
    "ancestors": []
  },
  "EXTRACT_VERSION_SPEC": {
    "isAbstract": false,
    "ancestors": []
  },
  "OPENEHR_CONTENT_ITEM": {
    "isAbstract": false,
    "ancestors": [
      "EXTRACT_CONTENT_ITEM"
    ]
  },
  "X_VERSIONED_OBJECT": {
    "isAbstract": false,
    "ancestors": []
  },
  "X_VERSIONED_EHR_ACCESS": {
    "isAbstract": false,
    "ancestors": [
      "X_VERSIONED_OBJECT"
    ]
  },
  "X_VERSIONED_EHR_STATUS": {
    "isAbstract": false,
    "ancestors": [
      "X_VERSIONED_OBJECT"
    ]
  },
  "X_VERSIONED_COMPOSITION": {
    "isAbstract": false,
    "ancestors": [
      "X_VERSIONED_OBJECT"
    ]
  },
  "X_VERSIONED_FOLDER": {
    "isAbstract": false,
    "ancestors": [
      "X_VERSIONED_OBJECT"
    ]
  },
  "X_VERSIONED_PARTY": {
    "isAbstract": false,
    "ancestors": [
      "X_VERSIONED_OBJECT"
    ]
  },
  "GENERIC_CONTENT_ITEM": {
    "isAbstract": false,
    "ancestors": [
      "EXTRACT_CONTENT_ITEM"
    ]
  },
  "SYNC_EXTRACT_REQUEST": {
    "isAbstract": false,
    "ancestors": [
      "MESSAGE_CONTENT"
    ]
  },
  "SYNC_EXTRACT": {
    "isAbstract": false,
    "ancestors": [
      "MESSAGE_CONTENT"
    ]
  },
  "X_CONTRIBUTION": {
    "isAbstract": false,
    "ancestors": []
  },
  "SYNC_EXTRACT_SPEC": {
    "isAbstract": false,
    "ancestors": []
  },
  "MESSAGE": {
    "isAbstract": false,
    "ancestors": []
  },
  "ADDRESSED_MESSAGE": {
    "isAbstract": false,
    "ancestors": []
  },
  "MESSAGE_CONTENT": {
    "isAbstract": true,
    "ancestors": []
  },
  "PARTY": {
    "isAbstract": true,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "CONTACT": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "ADDRESS": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "PARTY_IDENTITY": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "ROLE": {
    "isAbstract": false,
    "ancestors": [
      "PARTY"
    ]
  },
  "ACTOR": {
    "isAbstract": true,
    "ancestors": [
      "PARTY"
    ]
  },
  "CAPABILITY": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "AGENT": {
    "isAbstract": false,
    "ancestors": [
      "ACTOR"
    ]
  },
  "ORGANISATION": {
    "isAbstract": false,
    "ancestors": [
      "ACTOR"
    ]
  },
  "GROUP": {
    "isAbstract": false,
    "ancestors": [
      "ACTOR"
    ]
  },
  "PERSON": {
    "isAbstract": false,
    "ancestors": [
      "ACTOR"
    ]
  },
  "PARTY_RELATIONSHIP": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "VERSIONED_PARTY": {
    "isAbstract": false,
    "ancestors": [
      "VERSIONED_OBJECT"
    ]
  },
  "GENERIC_ENTRY": {
    "isAbstract": false,
    "ancestors": [
      "CONTENT_ITEM"
    ]
  },
  "COMPOSITION": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "EVENT_CONTEXT": {
    "isAbstract": false,
    "ancestors": [
      "PATHABLE"
    ]
  },
  "CONTENT_ITEM": {
    "isAbstract": true,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "SECTION": {
    "isAbstract": false,
    "ancestors": [
      "CONTENT_ITEM"
    ]
  },
  "ADMIN_ENTRY": {
    "isAbstract": false,
    "ancestors": [
      "ENTRY"
    ]
  },
  "CARE_ENTRY": {
    "isAbstract": true,
    "ancestors": [
      "ENTRY"
    ]
  },
  "OBSERVATION": {
    "isAbstract": false,
    "ancestors": [
      "CARE_ENTRY"
    ]
  },
  "EVALUATION": {
    "isAbstract": false,
    "ancestors": [
      "CARE_ENTRY"
    ]
  },
  "ACTION": {
    "isAbstract": false,
    "ancestors": [
      "CARE_ENTRY"
    ]
  },
  "ACTIVITY": {
    "isAbstract": false,
    "ancestors": [
      "LOCATABLE"
    ]
  },
  "ISM_TRANSITION": {
    "isAbstract": false,
    "ancestors": [
      "PATHABLE"
    ]
  },
  "INSTRUCTION_DETAILS": {
    "isAbstract": false,
    "ancestors": [
      "PATHABLE"
    ]
  },
  "ENTRY": {
    "isAbstract": true,
    "ancestors": [
      "CONTENT_ITEM"
    ]
  },
  "INSTRUCTION": {
    "isAbstract": false,
    "ancestors": [
      "CARE_ENTRY"
    ]
  }
};
var RM_OWN_ATTRIBUTES = {
  "Iso8601_type": [
    {
      "name": "value",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Representation of all descendants is a single String."
    }
  ],
  "Interval": [
    {
      "name": "lower",
      "typeName": "T",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Lower bound."
    },
    {
      "name": "lower_included",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if `_lower_` boundary value included in range, if `not _lower_unbounded_`."
    },
    {
      "name": "lower_unbounded",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if `_lower_` boundary open (i.e. = `-infinity`)."
    },
    {
      "name": "upper",
      "typeName": "T",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Upper bound."
    },
    {
      "name": "upper_included",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if `_upper_` boundary value included in range if `not _upper_unbounded_`."
    },
    {
      "name": "upper_unbounded",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if `_upper_` boundary open (i.e. = `+infinity`)."
    }
  ],
  "Cardinality": [
    {
      "name": "interval",
      "typeName": "Multiplicity_interval",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The interval of this cardinality. "
    },
    {
      "name": "is_ordered",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if the members of the container attribute to which this cardinality refers are ordered. "
    },
    {
      "name": "is_unique",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if the members of the container attribute to which this cardinality refers are unique."
    }
  ],
  "Terminology_code": [
    {
      "name": "code_string",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "A terminology code or post-coordinated code expression, if supported by the terminology. The code may refer to a single term, a value set consisting of multiple terms, or some other entity representable within the terminology."
    },
    {
      "name": "terminology_id",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": 'The archetype environment namespace identifier used to identify a terminology. Typically a value like `"snomed_ct"` that is mapped elsewhere to the full URI identifying the terminology.'
    },
    {
      "name": "terminology_version",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional string value representing terminology version, typically a date or dotted numeric."
    },
    {
      "name": "uri",
      "typeName": "Uri",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The URI reference that may be used as a concrete key into a notional terminology service for queries that can obtain the term text, definition, and other associated elements."
    }
  ],
  "Terminology_term": [
    {
      "name": "concept",
      "typeName": "Terminology_code",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Reference to the terminology concept formally representing this term."
    },
    {
      "name": "text",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Text of term."
    }
  ],
  "GENERIC_ID": [
    {
      "name": "scheme",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Name of the scheme to which this identifier conforms. Ideally this name will be recognisable globally but realistically it may be a local ad hoc scheme whose name is not controlled or standardised in any way. "
    }
  ],
  "LOCATABLE_REF": [
    {
      "name": "id",
      "typeName": "UID_BASED_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Globally unique id of an object, regardless of where it is stored."
    },
    {
      "name": "path",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The path to an instance, as an absolute path with respect to the object found at `VERSION._data_`. An empty path means that the object referred to by `_id_` is being specified. "
    }
  ],
  "OBJECT_ID": [
    {
      "name": "value",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The value of the id in the form defined below. "
    }
  ],
  "OBJECT_REF": [
    {
      "name": "id",
      "typeName": "OBJECT_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Globally unique id of an object, regardless of where it is stored."
    },
    {
      "name": "namespace",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": 'Namespace to which this identifier belongs in the local system context (and possibly in any other openEHR compliant environment) e.g.  terminology ,  demographic . These names are not yet standardised. Legal values for `_namespace_` are:\n\n* `"local"`\n* `"unknown"`\n* a string matching the standard regex `[a-zA-Z][a-zA-Z0-9_.:\\/&?=+-]*`.\n\nNote that the first two are just special values of the regex, and will be matched by it.'
    },
    {
      "name": "type",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Name of the  class (concrete or abstract) of object to which this identifier type refers, e.g. `PARTY`, `PERSON`,  `GUIDELINE`  etc. These class names are from the relevant reference model. The type name `ANY` can be used to indicate that any type is accepted (e.g. if the type is unknown). "
    }
  ],
  "VERSION_TREE_ID": [
    {
      "name": "value",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "String form of this identifier."
    }
  ],
  "UID": [
    {
      "name": "value",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The value of the id."
    }
  ],
  "Point_interval": [
    {
      "name": "lower_included",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Lower boundary value included in range if not `_lower_unbounded_`."
    },
    {
      "name": "lower_unbounded",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Lower boundary open (i.e. = -infinity)."
    },
    {
      "name": "upper_included",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Upper boundary value included in range if not `_upper_unbounded_`."
    },
    {
      "name": "upper_unbounded",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Upper boundary open (i.e. = +infinity)."
    }
  ],
  "CODE_PHRASE": [
    {
      "name": "code_string",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The key used by the terminology service to identify a concept or coordination of concepts. This string is most likely parsable inside the terminology service, but nothing can be assumed about its syntax outside that context. "
    },
    {
      "name": "preferred_term",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional attribute to carry preferred term corresponding to the code or expression in `_code_string_`. Typical use in integration situations which create mappings, and representing data for which both a (non-preferred) actual term and a preferred term are both required."
    },
    {
      "name": "terminology_id",
      "typeName": "TERMINOLOGY_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Identifier of the distinct terminology from which the code_string (or its elements) was extracted."
    }
  ],
  "AUTHORED_RESOURCE": [
    {
      "name": "description",
      "typeName": "RESOURCE_DESCRIPTION",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Description and lifecycle information of the resource."
    },
    {
      "name": "is_controlled",
      "typeName": "Boolean",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "True if this resource is under any kind of change control (even file copying), in which case revision history is created. "
    },
    {
      "name": "original_language",
      "typeName": "CODE_PHRASE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Language in which this resource was initially authored. Although there is no language primacy of resources overall, the language of original authoring is required to ensure natural language translations can preserve quality. Language is relevant in both the description and ontology sections. "
    },
    {
      "name": "revision_history",
      "typeName": "REVISION_HISTORY",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The revision history of the resource. Only required if `_is_controlled_ = True` (avoids large revision histories for informal or private editing situations). "
    },
    {
      "name": "translations",
      "typeName": "Hash<String, TRANSLATION_DETAILS>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "List of details for each natural-language translation made of this resource, keyed by language. For each translation listed here, there must be corresponding sections in all language-dependent parts of the resource. The `_original_language_` does not appear in this list."
    }
  ],
  "RESOURCE_DESCRIPTION": [
    {
      "name": "details",
      "typeName": "Hash<String, RESOURCE_DESCRIPTION_ITEM>",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Details of all parts of resource description that are natural language-dependent, keyed by language code. "
    },
    {
      "name": "lifecycle_state",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Lifecycle state of the resource, typically including states such as: `initial | submitted | experimental | awaiting_approval | approved | superseded | obsolete`."
    },
    {
      "name": "original_author",
      "typeName": "Hash<String, String>",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Original author of this resource, with all relevant details, including organisation."
    },
    {
      "name": "other_contributors",
      "typeName": "List<String>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Other contributors to the resource, probably listed in  `'name <email>'`  form. "
    },
    {
      "name": "other_details",
      "typeName": "Hash<String, String>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Additional non language-sensitive resource meta-data, as a list of name/value pairs. "
    },
    {
      "name": "parent_resource",
      "typeName": "AUTHORED_RESOURCE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Reference to owning resource. "
    },
    {
      "name": "resource_package_uri",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "URI of package to which this resource belongs."
    }
  ],
  "TRANSLATION_DETAILS": [
    {
      "name": "accreditaton",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Accreditation of translator, usually a national translator's registration or association membership id."
    },
    {
      "name": "author",
      "typeName": "Hash<String, String>",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Translator name and other demographic details."
    },
    {
      "name": "language",
      "typeName": "CODE_PHRASE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Language of the translation."
    },
    {
      "name": "other_details",
      "typeName": "Hash<String, String>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Any other meta-data."
    }
  ],
  "RESOURCE_DESCRIPTION_ITEM": [
    {
      "name": "copyright",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional copyright statement for the resource as a knowledge resource. \n"
    },
    {
      "name": "keywords",
      "typeName": "List<String>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Keywords which characterise this resource, used e.g. for indexing and searching. "
    },
    {
      "name": "language",
      "typeName": "CODE_PHRASE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The localised language in which the items in this description item are written. Coded from openEHR code set `languages`."
    },
    {
      "name": "misuse",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Description of any misuses of the resource, i.e. contexts in which it should not be used."
    },
    {
      "name": "original_resource_uri",
      "typeName": "Hash<String, String>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "URIs of original clinical document(s) or description of which resource is a formalisation, in the language of this description item; keyed by meaning. "
    },
    {
      "name": "other_details",
      "typeName": "Hash<String, String>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Additional language-sensitive resource metadata, as a list of name/value pairs. "
    },
    {
      "name": "purpose",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Purpose of the resource."
    },
    {
      "name": "use",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Description of the uses of the resource, i.e. contexts in which it could be used. \n"
    }
  ],
  "RESOURCE_ANNOTATIONS": [
    {
      "name": "documentation",
      "typeName": "Hash",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Documentary annotations in a multi-level keyed structure."
    }
  ],
  "LINK": [
    {
      "name": "meaning",
      "typeName": "DV_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Used to describe the relationship, usually in clinical terms, such as  in response to  (the relationship between test results and an order),  follow-up to  and so on. Such relationships can represent any clinically meaningful connection between pieces of information. Values for meaning include those described in Annex C, ENV 13606 pt 2 under the categories of  generic ,  documenting and reporting ,  organisational ,  clinical ,  circumstancial , and  view management ."
    },
    {
      "name": "target",
      "typeName": "DV_EHR_URI",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The logical  to  object in the link relation, as per the linguistic sense of the meaning attribute."
    },
    {
      "name": "type",
      "typeName": "DV_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The type attribute is used to indicate a clinical or domain-level meaning for the kind of link, for example  problem  or  issue . If type values are designed appropriately, they can be used by the requestor of EHR extracts to categorise links which must be followed and which can be broken when the extract is created. \n"
    }
  ],
  "LOCATABLE": [
    {
      "name": "archetype_details",
      "typeName": "ARCHETYPED",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Details of archetyping used on this node."
    },
    {
      "name": "archetype_node_id",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Design-time archetype identifier of this node taken from its generating archetype; used to build archetype paths. Always in the form of an at-code, e.g.  `at0005`. This value enables a 'standardised' name for this node to be generated, by referring to the generating archetype local terminology. \n\nAt an archetype root point, the value of this attribute is always the stringified form of the `_archetype_id_` found in the `_archetype_details_` object. \n"
    },
    {
      "name": "feeder_audit",
      "typeName": "FEEDER_AUDIT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Audit trail from non-openEHR system of original commit of information forming the content of this node, or from a conversion gateway which has synthesised this node. "
    },
    {
      "name": "links",
      "typeName": "List<LINK>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Links to other archetyped structures (data whose root object inherits from `ARCHETYPED`, such as `ENTRY`, `SECTION` and so on). Links may be to structures in other compositions. "
    },
    {
      "name": "name",
      "typeName": "DV_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Runtime name of this fragment, used to build runtime paths. This is the term provided via a clinical application or batch process to name this EHR construct: its retention in the EHR faithfully preserves the original label by which this entry was known to end users. \n"
    },
    {
      "name": "uid",
      "typeName": "UID_BASED_ID",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Optional globally unique object identifier for root points of archetyped structures. "
    }
  ],
  "ARCHETYPED": [
    {
      "name": "archetype_id",
      "typeName": "ARCHETYPE_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Globally unique archetype identifier. "
    },
    {
      "name": "rm_version",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Version of the openEHR reference model used to create this object. Expressed in terms of the release version string, e.g.  1.0 ,  1.2.4 ."
    },
    {
      "name": "template_id",
      "typeName": "TEMPLATE_ID",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Globally unique template identifier, if a template was active at this point in the structure. Normally, a template would only be used at the top of a top-level structure, but the possibility exists for templates at lower levels. "
    }
  ],
  "FEEDER_AUDIT": [
    {
      "name": "feeder_system_audit",
      "typeName": "FEEDER_AUDIT_DETAILS",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Any audit information for the information item from the feeder system, if different from the originating system."
    },
    {
      "name": "feeder_system_item_ids",
      "typeName": "List<DV_IDENTIFIER>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Identifiers used for the item in the feeder system, where the feeder system is distinct from the originating system. "
    },
    {
      "name": "original_content",
      "typeName": "DV_ENCAPSULATED",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Optional inline inclusion of or reference to original content corresponding to the openEHR content at this node. Typically a URI reference to a document or message in a persistent store associated with the EHR. "
    },
    {
      "name": "originating_system_audit",
      "typeName": "FEEDER_AUDIT_DETAILS",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Any audit information for the information item from the originating system. "
    },
    {
      "name": "originating_system_item_ids",
      "typeName": "List<DV_IDENTIFIER>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Identifiers used for the item in the originating system, e.g. filler and placer ids. "
    }
  ],
  "FEEDER_AUDIT_DETAILS": [
    {
      "name": "location",
      "typeName": "PARTY_IDENTIFIED",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Identifier of the particular site/facility within an organisation which handled the item. For computability, this identifier needs to be e.g. a PKI identifier which can be included in the identifier list of the `PARTY_IDENTIFIED` object. "
    },
    {
      "name": "other_details",
      "typeName": "ITEM_STRUCTURE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Optional attribute to carry any custom meta-data. May be archetyped."
    },
    {
      "name": "provider",
      "typeName": "PARTY_IDENTIFIED",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional provider(s) who created, committed, forwarded or otherwise handled the item. "
    },
    {
      "name": "subject",
      "typeName": "PARTY_PROXY",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Identifiers for subject of the received information item. "
    },
    {
      "name": "system_id",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Identifier of the system which handled the information item. This is the IT system owned by the organisation legally responsible for handling the data, and at which the data were previously created or passed by an earlier system.\n"
    },
    {
      "name": "time",
      "typeName": "DV_DATE_TIME",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Time of handling the item. For an originating system, this will be time of creation, for an intermediate feeder system, this will be a time of accession or other time of handling, where available."
    },
    {
      "name": "version_id",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": 'Any identifier used in the system such as  "interim" ,  "final" , or numeric versions if available. '
    }
  ],
  "VERSIONED_OBJECT": [
    {
      "name": "owner_id",
      "typeName": "OBJECT_REF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Reference to object to which this version container belongs, e.g. the id of the containing EHR or other relevant owning entity. "
    },
    {
      "name": "time_created",
      "typeName": "DV_DATE_TIME",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Time of initial creation of this versioned object. "
    },
    {
      "name": "uid",
      "typeName": "HIER_OBJECT_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Unique identifier of this version container in the form of a UID with no extension. This id will be the same in all instances of the same container in a distributed environment, meaning that it can be understood as the uid of the  virtual version tree. "
    }
  ],
  "CONTRIBUTION": [
    {
      "name": "audit",
      "typeName": "AUDIT_DETAILS",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Audit trail corresponding to the committal of this Contribution. "
    },
    {
      "name": "uid",
      "typeName": "HIER_OBJECT_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Unique identifier for this Contribution. "
    },
    {
      "name": "versions",
      "typeName": "List<OBJECT_REF>",
      "min": 1,
      "max": null,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Set of references to Versions causing changes to this EHR. Each contribution contains a list of versions, which may include paths pointing to any number of versionable items, i.e. items of types such as `COMPOSITION` and `FOLDER`. "
    }
  ],
  "VERSION": [
    {
      "name": "commit_audit",
      "typeName": "AUDIT_DETAILS",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Audit trail corresponding to the committal of this version to the `VERSIONED_OBJECT`."
    },
    {
      "name": "contribution",
      "typeName": "OBJECT_REF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Contribution in which this version was added. "
    },
    {
      "name": "signature",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "OpenPGP digital signature or digest of content committed in this Version. "
    }
  ],
  "IMPORTED_VERSION": [
    {
      "name": "item",
      "typeName": "ORIGINAL_VERSION",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The `ORIGINAL_VERSION` object that was imported. "
    }
  ],
  "ORIGINAL_VERSION": [
    {
      "name": "attestations",
      "typeName": "List<ATTESTATION>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Set of attestations relating to this version. "
    },
    {
      "name": "data",
      "typeName": "T",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Data content of this Version."
    },
    {
      "name": "lifecycle_state",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Lifecycle state of the content item in this version; coded by openEHR vocabulary `version lifecycle state`."
    },
    {
      "name": "other_input_version_uids",
      "typeName": "List<OBJECT_VERSION_ID>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Identifiers of other versions whose content was merged into this version, if any. "
    },
    {
      "name": "preceding_version_uid",
      "typeName": "OBJECT_VERSION_ID",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Stored version of inheritance precursor. "
    },
    {
      "name": "uid",
      "typeName": "OBJECT_VERSION_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Stored version of inheritance precursor. "
    }
  ],
  "REVISION_HISTORY_ITEM": [
    {
      "name": "audits",
      "typeName": "List<AUDIT_DETAILS>",
      "min": 1,
      "max": null,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The audits for this revision; there will always be at least one commit audit (which may itself be an `ATTESTATION`), there may also be further attestations. "
    },
    {
      "name": "version_id",
      "typeName": "OBJECT_VERSION_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Version identifier for this revision. "
    }
  ],
  "AUDIT_DETAILS": [
    {
      "name": "change_type",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Type of change. Coded using the openEHR Terminology  audit change type  group."
    },
    {
      "name": "committer",
      "typeName": "PARTY_PROXY",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Identity and optional reference into identity management service, of user who committed the item. "
    },
    {
      "name": "description",
      "typeName": "DV_TEXT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Reason for committal. This may be used to qualify the value in the `_change_type_` field. For example, if the change affects only the EHR directory, this field might be used to indicate 'Folder \"episode 2018-02-16\" added' or similar."
    },
    {
      "name": "system_id",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Identifier of the logical EHR system where the change was committed. This is almost always owned by the organisation legally responsible for the EHR, and is distinct from any application, or any hosting infrastructure."
    },
    {
      "name": "time_committed",
      "typeName": "DV_DATE_TIME",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Time of committal of the item. "
    }
  ],
  "ATTESTATION": [
    {
      "name": "attested_view",
      "typeName": "DV_MULTIMEDIA",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional visual representation of content attested e.g. screen image. "
    },
    {
      "name": "is_pending",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if this attestation is outstanding; False means it has been completed."
    },
    {
      "name": "items",
      "typeName": "List<DV_EHR_URI>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Items attested, expressed as fully qualified runtime paths to the items in question. Although not recommended, these may include fine-grained items which have been attested in some other system. Otherwise it is assumed to be for the entire VERSION with which it is associated. "
    },
    {
      "name": "proof",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Proof of attestation. "
    },
    {
      "name": "reason",
      "typeName": "DV_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Reason of this attestation. Optionally coded by the openEHR Terminology group  attestation reason ; includes values like  authorisation ,  witness  etc. "
    }
  ],
  "PARTICIPATION": [
    {
      "name": "function",
      "typeName": "DV_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The function of the Party in this participation (note that a given party might participate in more than one way in a particular activity). This attribute should be coded, but cannot be limited to the HL7v3:ParticipationFunction vocabulary, since it is too limited and hospital-oriented. "
    },
    {
      "name": "mode",
      "typeName": "DV_CODED_TEXT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional field for recording the 'mode' of the performer / activity interaction, e.g. present, by telephone, by email etc. "
    },
    {
      "name": "performer",
      "typeName": "PARTY_PROXY",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "The id and possibly demographic system link of the party participating in the activity. "
    },
    {
      "name": "time",
      "typeName": "DV_INTERVAL<DV_DATE_TIME>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The time interval during which the participation took place, if it is used in an observational context (i.e. recording facts about the past); or the intended time interval of the participation when used in future contexts, such as EHR Instructions. "
    }
  ],
  "PARTY_PROXY": [
    {
      "name": "external_ref",
      "typeName": "PARTY_REF",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional reference to more detailed demographic or identification information for this party, in an external system. "
    }
  ],
  "PARTY_IDENTIFIED": [
    {
      "name": "identifiers",
      "typeName": "List<DV_IDENTIFIER>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "One or more formal identifiers (possibly computable). \n"
    },
    {
      "name": "name",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional human-readable name (in String form)."
    }
  ],
  "PARTY_RELATED": [
    {
      "name": "relationship",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Relationship of subject of this ENTRY to the subject of the record. May be coded. If it is the patient, coded as  self. "
    }
  ],
  "REVISION_HISTORY": [
    {
      "name": "items",
      "typeName": "List<REVISION_HISTORY_ITEM>",
      "min": 1,
      "max": null,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The items in this history in most-recent-last order. "
    }
  ],
  "FOLDER": [
    {
      "name": "details",
      "typeName": "ITEM_STRUCTURE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Archetypable meta-data for `FOLDER`."
    },
    {
      "name": "folders",
      "typeName": "List<FOLDER>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Sub-folders of this `FOLDER`. "
    },
    {
      "name": "items",
      "typeName": "List<OBJECT_REF>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The list of references to other (usually) versioned objects logically in this folder. "
    }
  ],
  "ITEM_TAG": [
    {
      "name": "key",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The tag key. May not be empty or contain leading or trailing whitespace."
    },
    {
      "name": "owner_id",
      "typeName": "OBJECT_REF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Identifier of owner object, such as EHR."
    },
    {
      "name": "target",
      "typeName": "UID_BASED_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Identifier of target, which may be a `VERSIONED_OBJECT<T>` or a `VERSION<T>`."
    },
    {
      "name": "target_path",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional archetype (i.e. AQL) or RM path within `_target_`, used to tag a fine-grained element."
    },
    {
      "name": "value",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The value. If set, may not be empty."
    }
  ],
  "ITEM_TREE": [
    {
      "name": "items",
      "typeName": "List<ITEM>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "The items comprising the `ITEM_TREE`. Can include 0 or more `CLUSTERs` and/or 0 or more individual `ELEMENTs`."
    }
  ],
  "ITEM_SINGLE": [
    {
      "name": "item",
      "typeName": "ELEMENT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false
    }
  ],
  "ITEM_TABLE": [
    {
      "name": "rows",
      "typeName": "List<CLUSTER>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Physical representation of the table as a list of `CLUSTERs`, each containing the data of one row of the table. "
    }
  ],
  "ITEM_LIST": [
    {
      "name": "items",
      "typeName": "List<ELEMENT>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Physical representation of the list. "
    }
  ],
  "EVENT": [
    {
      "name": "data",
      "typeName": "T",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The data of this event."
    },
    {
      "name": "state",
      "typeName": "ITEM_STRUCTURE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Optional state data for this event."
    },
    {
      "name": "time",
      "typeName": "DV_DATE_TIME",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Time of this event. If the width is non-zero, it is the time point of the trailing edge of the event. "
    }
  ],
  "INTERVAL_EVENT": [
    {
      "name": "math_function",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Mathematical function of the data of this event, e.g.  maximum, mean etc. Coded using https://github.com/openEHR/terminology/blob/master/openEHR_RM/en/openehr_terminology.xml[openEHR vocabulary `event math function`]. Default value `640|actual|`, meaning 'actual value'."
    },
    {
      "name": "sample_count",
      "typeName": "Integer",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional count of original samples to which this event corresponds."
    },
    {
      "name": "width",
      "typeName": "DV_DURATION",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Duration of the time interval during which the values recorded under `data` are true and, if set, the values recorded under `state` are true. Void if an instantaneous event."
    }
  ],
  "HISTORY": [
    {
      "name": "duration",
      "typeName": "DV_DURATION",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Duration of the entire History; either corresponds to the duration of all the events, and/or the duration represented by the summary, if it exists. "
    },
    {
      "name": "events",
      "typeName": "List<EVENT<T>>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "The events in the series. This attribute is of a generic type whose parameter must be a descendant of `ITEM_SUTRUCTURE`."
    },
    {
      "name": "origin",
      "typeName": "DV_DATE_TIME",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Time origin of this event history. The first event is not necessarily at the origin point. "
    },
    {
      "name": "period",
      "typeName": "DV_DURATION",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Period between samples in this segment if periodic."
    },
    {
      "name": "summary",
      "typeName": "ITEM_STRUCTURE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Optional summary data that aggregates, organizes, reduces and transforms the event series. This may be a text or image that presents a graphical presentation, or some data that assists with the interpretation of the data."
    }
  ],
  "CLUSTER": [
    {
      "name": "items",
      "typeName": "List<ITEM>",
      "min": 1,
      "max": null,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Ordered list of items - `CLUSTER` or `ELEMENT` objects - under this `CLUSTER`. "
    }
  ],
  "ELEMENT": [
    {
      "name": "null_flavour",
      "typeName": "DV_CODED_TEXT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Flavour of null value, e.g. `253|unknown|`, `271|no information|`, `272|masked|`, and `273|not applicable|`."
    },
    {
      "name": "null_reason",
      "typeName": "DV_TEXT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional specific reason for null value; if set, `_null_flavour_` must be set. Null reason may apply only to a minority of clinical data, commonly needed in reporting contexts."
    },
    {
      "name": "value",
      "typeName": "DATA_VALUE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Property representing leaf value object of `ELEMENT`. In real data, any concrete subtype of `DATA_VALUE` can be used."
    }
  ],
  "DV_BOOLEAN": [
    {
      "name": "value",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Boolean value of this item. Actual values may be language or implementation dependent."
    }
  ],
  "DV_STATE": [
    {
      "name": "is_terminal",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": 'Indicates whether this state is a terminal state, such as  "aborted",  "completed" etc. from which no further transitions are possible.'
    },
    {
      "name": "value",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The state name. State names are determined by a state/event table defined in archetypes, and coded using openEHR Terminology or local archetype terms, as specified by the archetype. "
    }
  ],
  "DV_IDENTIFIER": [
    {
      "name": "assigner",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional organisation that assigned the id to the item being identified."
    },
    {
      "name": "id",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The identifier value. Often structured, according to the definition of the issuing authority's rules. "
    },
    {
      "name": "issuer",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional authority which issues the kind of id used in the id field of this object. "
    },
    {
      "name": "type",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional identifier type, such as  prescription , or  Social Security Number . One day a controlled vocabulary might be possible for this."
    }
  ],
  "DV_ENCAPSULATED": [
    {
      "name": "charset",
      "typeName": "CODE_PHRASE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Name of character encoding scheme in which this value is encoded. Coded from openEHR Code Set  character sets . Unicode is the default assumption in openEHR, with UTF-8 being the assumed encoding. This attribute allows for variations from these assumptions. "
    },
    {
      "name": "language",
      "typeName": "CODE_PHRASE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional indicator of the localised language in which the data is written, if relevant. Coded from openEHR Code Set `languages`."
    }
  ],
  "DV_MULTIMEDIA": [
    {
      "name": "alternate_text",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Text to display in lieu of multimedia display/replay."
    },
    {
      "name": "compression_algorithm",
      "typeName": "CODE_PHRASE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Compression type, a coded value from the openEHR Integrity check code set. Void means no compression. "
    },
    {
      "name": "data",
      "typeName": "Array<Octet>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The actual data found at `_uri_`, if supplied inline."
    },
    {
      "name": "integrity_check",
      "typeName": "Array<Octet>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Binary cryptographic integrity checksum."
    },
    {
      "name": "integrity_check_algorithm",
      "typeName": "CODE_PHRASE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Type of integrity check, a coded value from the openEHR `Integrity check` code set. "
    },
    {
      "name": "media_type",
      "typeName": "CODE_PHRASE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Data media type coded from openEHR code set  media types  (interface for the IANA MIME types code set). \n"
    },
    {
      "name": "size",
      "typeName": "Integer",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Original size in bytes of unencoded encapsulated data. I.e. encodings such as base64, hexadecimal etc do not change the value of this attribute."
    },
    {
      "name": "thumbnail",
      "typeName": "DV_MULTIMEDIA",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The thumbnail for this item, if one exists; mainly for graphics formats."
    },
    {
      "name": "uri",
      "typeName": "DV_URI",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "URI reference to electronic information stored outside the record as a file, database entry etc, if supplied as a reference. \n"
    }
  ],
  "DV_PARSABLE": [
    {
      "name": "formalism",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Name of the formalism, e.g.  GLIF 1.0 ,  Proforma  etc."
    },
    {
      "name": "value",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The string, which may validly be empty in some syntaxes."
    }
  ],
  "DV_PARAGRAPH": [
    {
      "name": "items",
      "typeName": "List<DV_TEXT>",
      "min": 1,
      "max": null,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Items making up the paragraph, each of which is a text item (which may have its own formatting, and/or have hyperlinks). "
    }
  ],
  "DV_TEXT": [
    {
      "name": "encoding",
      "typeName": "CODE_PHRASE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Name of character encoding scheme in which this value is encoded. Coded from openEHR Code Set  character sets . Unicode is the default assumption in openEHR, with UTF-8 being the assumed encoding. This attribute allows for variations from these assumptions. \n"
    },
    {
      "name": "formatting",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": 'If set, contains one of the following values:\n\n* `"plain"`: use for plain text, possibly containing newlines, but otherwise unformatted (same as Void);\n* `"plain_no_newlines"`: use for text containing no newlines or other formatting;\n* `"markdown"`: use for markdown formatted text, strongly recommended in the format of the CommonMark specification.\n\nDEPRECATED usage: contains a string of the form `"name:value; name:value..."` , e.g. `"font-weight : bold; font-family : Arial; font-size : 12pt;"`. Values taken from W3C CSS2 properties lists for background and font . '
    },
    {
      "name": "hyperlink",
      "typeName": "DV_URI",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": 'DEPRECATED: this field is deprecated; use markdown link/text in the `_value_` attribute, and `"markdown"` as the value of the `_formatting_` field.\n\nOriginal usage, prior to RM Release 1.0.4: Optional link sitting behind a section of plain text or coded term item.'
    },
    {
      "name": "language",
      "typeName": "CODE_PHRASE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional indicator of the localised language in which the value is written. Coded from openEHR Code Set  languages . Only used when either the text object is in a different language from the enclosing `ENTRY`, or else the text object is being used outside of an `ENTRY` or other enclosing structure which indicates the language. "
    },
    {
      "name": "mappings",
      "typeName": "List<TERM_MAPPING>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Terms from other terminologies most closely matching this term, typically used where the originator (e.g. pathology lab) of information uses a local terminology but also supplies one or more equivalents from well known terminologies (e.g. LOINC). \n"
    },
    {
      "name": "value",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Displayable rendition of the item, regardless of its underlying structure. For `DV_CODED_TEXT`, this is the rubric of the complete term as provided by the terminology service.\n"
    }
  ],
  "DV_CODED_TEXT": [
    {
      "name": "defining_code",
      "typeName": "CODE_PHRASE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The term of which the  `_value_` attribute is the textual rendition (i.e. rubric). \n"
    }
  ],
  "TERM_MAPPING": [
    {
      "name": "match",
      "typeName": "Character",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The relative match of the target term with respect to the mapped text item. Result meanings: \n\n* `'>'`: the mapping is to a broader term e.g. orginal text =  arbovirus infection , target =  viral infection  \n* `'='`: the mapping is to a (supposedly) equivalent to the original item \n* `'<'`: the mapping is to a narrower term. e.g. original text =  diabetes , mapping =  diabetes mellitus . \n* `'?'`: the kind of mapping is unknown. \n\nThe first three values are taken from the ISO standards 2788 ( Guide to Establishment and development of monolingual thesauri) and 5964 (Guide to Establishment and development of multilingual thesauri). \n"
    },
    {
      "name": "purpose",
      "typeName": "DV_CODED_TEXT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Purpose of the mapping e.g. 'automated data mining', 'billing', 'interoperability'."
    },
    {
      "name": "target",
      "typeName": "CODE_PHRASE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The target term of the mapping. "
    }
  ],
  "DV_ORDERED": [
    {
      "name": "normal_range",
      "typeName": "DV_INTERVAL",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional normal range. "
    },
    {
      "name": "normal_status",
      "typeName": "CODE_PHRASE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional normal status indicator of value with respect to normal range for this value. Often included by lab, even if the normal range itself is not included. Coded by ordinals in series HHH, HH, H, (nothing), L, LL, LLL; see openEHR terminology group  `normal_status`. "
    },
    {
      "name": "other_reference_ranges",
      "typeName": "List<REFERENCE_RANGE<DV_ORDERED>>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional tagged other reference ranges for this value in its particular measurement context."
    }
  ],
  "REFERENCE_RANGE": [
    {
      "name": "meaning",
      "typeName": "DV_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Term whose value indicates the meaning of this range, e.g.  normal,  critical,  therapeutic  etc."
    },
    {
      "name": "range",
      "typeName": "DV_INTERVAL",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The data range for this meaning, e.g. critical  etc."
    }
  ],
  "DV_QUANTIFIED": [
    {
      "name": "accuracy",
      "typeName": "Any",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Accuracy of measurement. Exact form of expression determined in descendants."
    },
    {
      "name": "magnitude_status",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": 'Optional status of magnitude with values: \n\n* `"="`   :   magnitude is a point value \n* `"<"`   :   value is < magnitude \n* `">"`   :   value is > magnitude \n* `"<="` : value is <= magnitude \n* `">="` : value is >= magnitude \n* `"~"`   :   value is approximately magnitude \n\nIf not present, assumed meaning is  `"="` . \n'
    }
  ],
  "DV_PROPORTION": [
    {
      "name": "denominator",
      "typeName": "Real",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Denominator of ratio."
    },
    {
      "name": "normal_range",
      "typeName": "DV_INTERVAL<DV_PROPORTION>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional normal range. "
    },
    {
      "name": "numerator",
      "typeName": "Real",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Numerator of ratio"
    },
    {
      "name": "other_reference_ranges",
      "typeName": "List<REFERENCE_RANGE<DV_PROPORTION>>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional tagged other reference ranges for this value in its particular measurement context."
    },
    {
      "name": "precision",
      "typeName": "Integer",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Precision  to  which  the  `_numerator_` and `_denominator_` values of  the  proportion are expressed, in terms of number  of decimal places. The value 0 implies an integral quantity. The value -1 implies no limit, i.e. any number of decimal places. "
    },
    {
      "name": "type",
      "typeName": "Integer",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Indicates semantic type of proportion, including percent, unitary etc."
    }
  ],
  "DV_AMOUNT": [
    {
      "name": "accuracy",
      "typeName": "Real",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Accuracy of measurement, expressed either as a half-range percent value (`_accuracy_is_percent_` = `True`) or a half-range quantity. A value of `0` means that accuracy is 100%, i.e. no error.\n\nA value of `_unknown_accuracy_value_` means that accuracy was not recorded."
    },
    {
      "name": "accuracy_is_percent",
      "typeName": "Boolean",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "If `True`, indicates that when this object was created, `_accuracy_` was recorded as a percent value; if `False`, as an absolute quantity value."
    }
  ],
  "DV_QUANTITY": [
    {
      "name": "magnitude",
      "typeName": "Real",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Numeric magnitude of the quantity."
    },
    {
      "name": "normal_range",
      "typeName": "DV_INTERVAL<DV_QUANTITY>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional normal range. "
    },
    {
      "name": "other_reference_ranges",
      "typeName": "List<REFERENCE_RANGE<DV_QUANTITY>>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional tagged other reference ranges for this value in its particular measurement context."
    },
    {
      "name": "precision",
      "typeName": "Integer",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Precision to which the value of the quantity is expressed, in terms of number of decimal places. The value 0 implies an integral quantity.\nThe value -1 implies no limit, i.e. any number of decimal places."
    },
    {
      "name": "units",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": 'Quantity units, expressed as a code or syntax string from either UCUM (the default) or the units system specified in `_units_system_`, when set.\n\nIn either case, the value is the code or syntax - normally formed of standard ASCII - which is in principal not the same as the display string, although in simple cases such as \'m\' (for meters) it will be.\n\nIf the `_units_display_name_` field is set, this may be used for display. If not, the implementations must effect the resolution of the `_units_` value to a display form locally, e.g. by lookup of reference tables, request to a terminology service etc.\n\nExample values from UCUM: "kg/m^2", \u201Cmm[Hg]", "ms-1", "km/h".'
    },
    {
      "name": "units_display_name",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional field containing the displayable form of the `_units_` field, e.g. `'\xB0C'`.\n\nIf not set, the application environment needs to determine the displayable form.\n\nNOTE: The display name may be language-dependent for various older and non-systematic units. For this reason, it is not recommended to add unit display names to archetypes, only to templates (for localisation purposes)."
    },
    {
      "name": "units_system",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional field used to specify a units system from which codes in `_units_` are defined. Value is a URI identifying a terminology containing units concepts from the  (https://www.hl7.org/fhir/terminologies-systems.html[HL7 FHIR terminologies list]).\n\nIf not set, the UCUM standard (case-sensitive codes) is assumed as the units system."
    }
  ],
  "DV_COUNT": [
    {
      "name": "magnitude",
      "typeName": "Integer64",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false
    },
    {
      "name": "normal_range",
      "typeName": "DV_INTERVAL<DV_COUNT>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional normal range. "
    },
    {
      "name": "other_reference_ranges",
      "typeName": "List<REFERENCE_RANGE<DV_COUNT>>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional tagged other reference ranges for this value in its particular measurement context."
    }
  ],
  "DV_ABSOLUTE_QUANTITY": [
    {
      "name": "accuracy",
      "typeName": "DV_AMOUNT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true
    }
  ],
  "DV_ORDINAL": [
    {
      "name": "symbol",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Coded textual representation of this value in the enumeration, which may be strings made from  +  symbols, or other enumerations of terms such as  `mild`, `moderate`, `severe`, or even the same number series as the values, e.g. 1, 2, 3."
    },
    {
      "name": "value",
      "typeName": "Integer",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Value in ordered enumeration of values. Any integer value can be used. \n"
    }
  ],
  "DV_SCALE": [
    {
      "name": "symbol",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Coded textual representation of this value in the scale range, which may be strings made from symbols or other enumerations of terms such as  `no breathlessness`, `very very slight`, `slight breathlessness`. Codes come from archetypes.\n\nIn some cases, a scale may include values that have no code/symbol. In this case, the symbol will be a `DV-CODED_TEXT` including the `_terminology_id_` and a blank String value for `_code_string_`."
    },
    {
      "name": "value",
      "typeName": "Real",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Real number value of Scale item.\n"
    }
  ],
  "DV_DURATION": [
    {
      "name": "value",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "ISO8601 duration string, including described deviations to support negative values and weeks."
    }
  ],
  "DV_TEMPORAL": [
    {
      "name": "accuracy",
      "typeName": "DV_DURATION",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Time accuracy, expressed as a duration."
    }
  ],
  "DV_DATE": [
    {
      "name": "value",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "ISO8601 date string."
    }
  ],
  "DV_TIME": [
    {
      "name": "value",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "ISO8601 time string"
    }
  ],
  "DV_DATE_TIME": [
    {
      "name": "value",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "ISO8601 date/time string."
    }
  ],
  "DV_TIME_SPECIFICATION": [
    {
      "name": "value",
      "typeName": "DV_PARSABLE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The specification, in the HL7v3 syntax for `PIVL` or `EIVL` types."
    }
  ],
  "DV_URI": [
    {
      "name": "value",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Value of URI as a String. 'Plain-text' URIs are allowed, enabling better readability, but must be RFC-3986 encoded in use."
    }
  ],
  "EHR": [
    {
      "name": "compositions",
      "typeName": "List<OBJECT_REF>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Master list of all Versioned Composition references in this EHR."
    },
    {
      "name": "contributions",
      "typeName": "List<OBJECT_REF>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "List of contributions causing changes to this EHR. Each contribution contains a list of versions, which may include references to any number of `VERSION` instances, i.e. items of type `VERSIONED_COMPOSITION` and `VERSIONED_FOLDER`. "
    },
    {
      "name": "directory",
      "typeName": "OBJECT_REF",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional directory structure for this EHR. If present, this is a reference to the first member of `_folders_`."
    },
    {
      "name": "ehr_access",
      "typeName": "OBJECT_REF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Reference to `EHR_ACCESS` object for this EHR."
    },
    {
      "name": "ehr_id",
      "typeName": "HIER_OBJECT_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The unique identifier of this EHR.\n\nNOTE: is is strongly recommended that a UUID always be used for this field."
    },
    {
      "name": "ehr_status",
      "typeName": "OBJECT_REF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Reference to `EHR_STATUS` object for this EHR."
    },
    {
      "name": "folders",
      "typeName": "List<OBJECT_REF>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional additional Folder structures for this EHR. If set, the `_directory_` attribute refers to the first member."
    },
    {
      "name": "system_id",
      "typeName": "HIER_OBJECT_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The identifier of the logical EHR management system in which this EHR was created. \n"
    },
    {
      "name": "tags",
      "typeName": "List<OBJECT_REF>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional list of tags associated with this EHR. Tag `_target_` values can only be within the same EHR."
    },
    {
      "name": "time_created",
      "typeName": "DV_DATE_TIME",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Time of creation of the EHR."
    }
  ],
  "EHR_ACCESS": [
    {
      "name": "settings",
      "typeName": "ACCESS_CONTROL_SETTINGS",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Access control settings for the EHR. Instance is a subtype of the type `ACCESS_CONTROL_SETTINGS`, allowing for the use of different access control schemes. "
    }
  ],
  "EHR_STATUS": [
    {
      "name": "is_modifiable",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if the EHR, other than the `EHR_STATUS` object, is allowed to be written to. The `EHR_STATUS` object itself can always be written to."
    },
    {
      "name": "is_queryable",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if this EHR should be included in population queries, i.e. if this EHR is considered active in the population."
    },
    {
      "name": "other_details",
      "typeName": "ITEM_STRUCTURE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Any other details of the EHR summary object, in the form of an archetyped `ITEM_STRUCTURE`."
    },
    {
      "name": "subject",
      "typeName": "PARTY_SELF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The subject of this EHR. The `_external_ref_` attribute can be used to contain a direct reference to the subject in a demographic or identity service. Alternatively, the association between patients and their records may be done elsewhere for security reasons. "
    }
  ],
  "EXTRACT": [
    {
      "name": "chapters",
      "typeName": "List<EXTRACT_CHAPTER>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The content extracted and serialised from the source repository for this Extract."
    },
    {
      "name": "participations",
      "typeName": "List<EXTRACT_PARTICIPATION>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Participations relevant to the creation of this Extract."
    },
    {
      "name": "request_id",
      "typeName": "HIER_OBJECT_ID",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Reference to causing Request, if any."
    },
    {
      "name": "sequence_nr",
      "typeName": "Integer",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Number of this Extract response in sequence of responses to Extract request identified by `_request_id_`. If this is the sole response, or there was no request, value is 1."
    },
    {
      "name": "specification",
      "typeName": "EXTRACT_SPEC",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The specification that this Extract actually conforms to; might not be identical with the specification of the corresponding request."
    },
    {
      "name": "system_id",
      "typeName": "HIER_OBJECT_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Identifier of creating system."
    },
    {
      "name": "time_created",
      "typeName": "DV_DATE_TIME",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Creation time of this Extract"
    }
  ],
  "EXTRACT_ACTION_REQUEST": [
    {
      "name": "action",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Requested action: `cancel | resend | send new`. Coded by openEHR Terminology group `'extract action type'`."
    },
    {
      "name": "request_id",
      "typeName": "OBJECT_REF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Identifier of previous `EXTRACT_REQUEST`."
    },
    {
      "name": "uid",
      "typeName": "HIER_OBJECT_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false
    }
  ],
  "EXTRACT_CHAPTER": [
    {
      "name": "items",
      "typeName": "List<EXTRACT_ITEM>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "The information content of this chapter."
    }
  ],
  "EXTRACT_CONTENT_ITEM": [
    {
      "name": "is_changed",
      "typeName": "Boolean",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "True if the content item carried in this container is any kind of change since last send, in repeat sending situations."
    },
    {
      "name": "is_masked",
      "typeName": "Boolean",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "True if the content of this item has not been included due to insufficient access rights of requestor."
    },
    {
      "name": "is_primary",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if the content item carried in this container was part of the primary set for the Extract, i.e. not added due to link-following."
    },
    {
      "name": "item",
      "typeName": "Any",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Content object."
    }
  ],
  "EXTRACT_ENTITY_CHAPTER": [
    {
      "name": "extract_id_key",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Reference to entity, usually a demographic entity such as a patient that the content of this chapter relates to."
    }
  ],
  "EXTRACT_ENTITY_MANIFEST": [
    {
      "name": "ehr_id",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "EHR / EMR identifier for the entity at the target system."
    },
    {
      "name": "extract_id_key",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Identifier by which this entity is known in the Extract. May be one of the other identifiers, e.g. ehr_id or subject_id, or it may be something else, including a simple integer."
    },
    {
      "name": "item_list",
      "typeName": "List<OBJECT_REF>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "List of Uids of items to be included in the Extract, in cases where individual items are being requested by id. More typically, this attribute is not used, and the `EXTRACT_SPEC._criteria query_` defines the Extract contents. If set, for openEHR data, these are Uids identifying the version containers."
    },
    {
      "name": "other_ids",
      "typeName": "List<String>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Other identifiers that may be used to find the entity at the target system, keyed by type. May include medicare numbers, drivers license number, tax number etc."
    },
    {
      "name": "subject_id",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Subject (i.e. patient or similar) identifier for the entity at the target system."
    }
  ],
  "EXTRACT_ERROR": [
    {
      "name": "reason",
      "typeName": "DV_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false
    },
    {
      "name": "request_id",
      "typeName": "OBJECT_REF",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false
    }
  ],
  "EXTRACT_FOLDER": [
    {
      "name": "items",
      "typeName": "List<EXTRACT_ITEM>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "List of Folders and content items in this Folder."
    }
  ],
  "EXTRACT_MANIFEST": [
    {
      "name": "entities",
      "typeName": "List<EXTRACT_ENTITY_MANIFEST>",
      "min": 1,
      "max": null,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "List of entity manifests uids of items included in the Extract; for openEHR data, these are uids identifying the version containers."
    }
  ],
  "EXTRACT_PARTICIPATION": [
    {
      "name": "function",
      "typeName": "DV_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The function of the Party in this participation (note that a given party might participate in more than one way in a particular activity). This attribute should be coded, but cannot be limited to the HL7v3:ParticipationFunction vocabulary, since it is too limited and hospital-oriented. "
    },
    {
      "name": "mode",
      "typeName": "DV_CODED_TEXT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The mode of the performer / activity interaction, e.g. present, by telephone, by email etc. "
    },
    {
      "name": "performer",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Uid of demographic entity within Extract who performed this participation."
    },
    {
      "name": "time",
      "typeName": "DV_INTERVAL<DV_DATE_TIME>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The time interval during which the participation took place, if it is used in an observational context (i.e. recording facts about the past); or the intended time interval of the participation when used in future contexts, such as EHR Instructions. "
    }
  ],
  "EXTRACT_REQUEST": [
    {
      "name": "extract_spec",
      "typeName": "EXTRACT_SPEC",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Specification details of the request."
    },
    {
      "name": "uid",
      "typeName": "HIER_OBJECT_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Identifier of this Request, generated by requestor."
    },
    {
      "name": "update_spec",
      "typeName": "EXTRACT_UPDATE_SPEC",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Update details of the request."
    }
  ],
  "EXTRACT_SPEC": [
    {
      "name": "criteria",
      "typeName": "List<DV_PARSABLE>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Queries specifying the contents of this Extract."
    },
    {
      "name": "extract_type",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Coded term indicating the type of content required, e.g.\n\n* `|openehr-ehr|`\n* `|openehr-demographic|`\n* `|generic-emr|`\n* `|other|`\n\nCoded by openEHR Terminology group `'extract content type'`."
    },
    {
      "name": "include_multimedia",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Indicates whether in-line instances of `DV_MULTIMEDIA` in the source data are included or not."
    },
    {
      "name": "link_depth",
      "typeName": "Integer",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Degree of links to follow emanating from content items specified for inclusion. The kind of links to follow is dependent on the type of Extract.\n\nAll items at the target end of followed links at the given depth are also included in the extract; `EXTRACT_CONTENT_ITEM._is_primary_` is used to differentiate.\n\n* 0 = don't follow;\n* 1 = follow first degree links;\n* 2 = follow 2nd degree links;\n* ....\n* n = follow nth degree links\n"
    },
    {
      "name": "manifest",
      "typeName": "EXTRACT_MANIFEST",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Specification of entities (e.g. records) to include in the Extract."
    },
    {
      "name": "other_details",
      "typeName": "ITEM_STRUCTURE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Other specification items. Archetypable."
    },
    {
      "name": "priority",
      "typeName": "Integer",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Requested priority of this request to be handled by server. Priority schemes are likely to be local, and use values agreed by both ends.\n\nTBD: alternative is standard coded terms"
    },
    {
      "name": "version_spec",
      "typeName": "EXTRACT_VERSION_SPEC",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Specification of which versions of information items to include in the Extract. If Void, the default is latest versions only (which is reasonable for non-versioning systems as well)."
    }
  ],
  "EXTRACT_UPDATE_SPEC": [
    {
      "name": "persist_in_server",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "If True, this Request is persisted in the server until further notice."
    },
    {
      "name": "repeat_period",
      "typeName": "DV_DURATION",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Period for resending update Extracts in response to original Request."
    },
    {
      "name": "trigger_events",
      "typeName": "List<DV_CODED_TEXT>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Set of Event names that will cause sending of update Extracts. Event types include:   \n\n* `|any_change|` - any change in content items matched by content specification, e.g. new versions of persistent compositions. If the content list allows matching of any, or a wide range of archetypes, this event type will match any additions to the record.\n* `|correction|` - match error corrections only, including deletions.\n* `|update|` - match updates (i.e. new versions) of included content items.\n\nCoded by openEHR Terminology group 'extract update trigger event type'."
    },
    {
      "name": "update_method",
      "typeName": "CODE_PHRASE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Indicate mode of update. Can be: send only items that are changed (including logical deletions) or new since last send. For `_persist_in_server_` Requests only."
    }
  ],
  "EXTRACT_VERSION_SPEC": [
    {
      "name": "commit_time_interval",
      "typeName": "DV_INTERVAL<DV_DATE_TIME>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Specifies commit time interval of items to source repository to include in Extract. By default, only latest versions whose commit times fall in the range are included. If include_all_versions is True, then the range includes all versions committed within the interval."
    },
    {
      "name": "include_all_versions",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if all versions of each item in the Extract are included."
    },
    {
      "name": "include_data",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "`True` if the data of items matched by the content spec should be included. This is the default. If `False`, only revision history is included in serialised versions. Turning this option on in openEHR systems causes `X_VERSIONED_OBJECTs` to have `_revision_history_` set, but versions Void. Useful for interrogating a server without having to look at any content data. In other systems it may or may not have a sensible meaning."
    },
    {
      "name": "include_revision_history",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if revision histories of the items in the Extract are included. If included, it is always the full revision history."
    }
  ],
  "OPENEHR_CONTENT_ITEM": [
    {
      "name": "item",
      "typeName": "X_VERSIONED_OBJECT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Content object."
    }
  ],
  "X_VERSIONED_OBJECT": [
    {
      "name": "extract_version_count",
      "typeName": "Integer",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The number of Versions in this extract for this Versioned object, i.e. the count of items in the versions attribute. May be 0 if only revision history is requested."
    },
    {
      "name": "owner_id",
      "typeName": "OBJECT_REF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Owner_id from original `VERSIONED_OBJECT`, which identifies source EHR."
    },
    {
      "name": "revision_history",
      "typeName": "REVISION_HISTORY",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional revision history of the original `VERSIONED_OBJECT`. If included, it is the complete revision history."
    },
    {
      "name": "time_created",
      "typeName": "DV_DATE_TIME",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Creation time of original `VERSIONED_OBJECT`."
    },
    {
      "name": "total_version_count",
      "typeName": "Integer",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Total number of versions in original `VERSIONED_OBJECT` at time of creation of this `X_VERSIONED_OBJECT`."
    },
    {
      "name": "uid",
      "typeName": "HIER_OBJECT_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Uid of original `VERSIONED_OBJECT`."
    },
    {
      "name": "versions",
      "typeName": "List<ORIGINAL_VERSION<T>>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "0 or more Versions from the original `VERSIONED_OBJECT`, according to the Extract specification."
    }
  ],
  "GENERIC_CONTENT_ITEM": [
    {
      "name": "author",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Reference to a demographic entity elsewhere in this Extract representing the author of the item version. The reference should be a UID corresponding to the UID of a `GENERIC_CONTENT_ITEM` containing the demographic information."
    },
    {
      "name": "authorisation_time",
      "typeName": "Iso8601_date_time",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Time of authorisation of this item version on the original system where relevant."
    },
    {
      "name": "authoriser",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Reference to a demographic entity elsewhere in this Extract representing an authoriser of the item version, if relevant. The reference should be a UID corresponding to the UID of a `GENERIC_CONTENT_ITEM` containing the demographic information."
    },
    {
      "name": "creation_time",
      "typeName": "Iso8601_date_time",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Time of creation of this item version on the original system. This may be an earlier commit time, or it may be the time at which the item was created during the Extract generation process."
    },
    {
      "name": "item",
      "typeName": "LOCATABLE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Content object."
    },
    {
      "name": "item_status",
      "typeName": "DV_CODED_TEXT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Coded lifecycle status of the item."
    },
    {
      "name": "item_type",
      "typeName": "DV_CODED_TEXT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Identifier of model or schema used to create the content."
    },
    {
      "name": "item_type_version",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Version of model or schema used to create the content item."
    },
    {
      "name": "other_details",
      "typeName": "Hash<String, String>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Other details about the content item."
    },
    {
      "name": "system_id",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Identifier of EMR or other system from which the item was created / extracted. Typically in the form of a domain name."
    },
    {
      "name": "version_id",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Version id of this item in original system."
    },
    {
      "name": "version_set_id",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Version set id of this item in original system, where applicable."
    }
  ],
  "SYNC_EXTRACT_REQUEST": [
    {
      "name": "specification",
      "typeName": "SYNC_EXTRACT_SPEC",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Details of specification of synchronisation request."
    }
  ],
  "SYNC_EXTRACT": [
    {
      "name": "items",
      "typeName": "List<X_CONTRIBUTION>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Content, in the form of a serialised Contributions."
    },
    {
      "name": "specification",
      "typeName": "SYNC_EXTRACT_SPEC",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Details of specification of this Extract."
    }
  ],
  "X_CONTRIBUTION": [
    {
      "name": "audit",
      "typeName": "AUDIT_DETAILS",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Audit of Contribution in source system."
    },
    {
      "name": "uid",
      "typeName": "HIER_OBJECT_ID",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Uid of Contribution in source system."
    },
    {
      "name": "versions",
      "typeName": "List<VERSION<X_CONTRIBUTION>>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Serialised Versions from Contribution in source system."
    }
  ],
  "SYNC_EXTRACT_SPEC": [
    {
      "name": "all_contributions",
      "typeName": "Boolean",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "True if all Contributions in the record are included."
    },
    {
      "name": "contribution_list",
      "typeName": "List<HIER_OBJECT_ID>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "List of Contributions to include / that are included in the Extract."
    },
    {
      "name": "contributions_since",
      "typeName": "DV_DATE_TIME",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Specify Contributions included in Extract by threshold date."
    },
    {
      "name": "includes_versions",
      "typeName": "Boolean",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "True if the Versions from the Contribution are included; False if just the Contribution and its Audit are included."
    }
  ],
  "MESSAGE": [
    {
      "name": "audit",
      "typeName": "AUDIT_DETAILS",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Details of who actually created the message and when. This is the person who entered the data or otherwise caused the message to be created, or might be a piece of software."
    },
    {
      "name": "author",
      "typeName": "PARTY_PROXY",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Party responsible for the message content, who may or may not be technically responsible for its creation (e.g. by data entry etc)."
    },
    {
      "name": "content",
      "typeName": "MESSAGE_CONTENT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Content of the message."
    },
    {
      "name": "signature",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional signature by the author of message content in openPGP format. The signature is created as a Hash and optional signing of the serialisation of this message object with this signature field Void."
    }
  ],
  "ADDRESSED_MESSAGE": [
    {
      "name": "addressees",
      "typeName": "List<String>",
      "min": 1,
      "max": null,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Intended recipients, in the form of internet addresses."
    },
    {
      "name": "message",
      "typeName": "MESSAGE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The content of the message."
    },
    {
      "name": "sender",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Party sending the message."
    },
    {
      "name": "sender_reference",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Identification of message used by sender. This will be the same no matter how many times this message is sent to these recipients."
    },
    {
      "name": "urgency",
      "typeName": "Integer",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Urgency with which destination should deal with message:\n\n* -1 - low\n* 0 - normal\n* 1 - high"
    }
  ],
  "PARTY": [
    {
      "name": "contacts",
      "typeName": "List<CONTACT>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Contacts for this party."
    },
    {
      "name": "details",
      "typeName": "ITEM_STRUCTURE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "All other details for this Party."
    },
    {
      "name": "identities",
      "typeName": "List<PARTY_IDENTITY>",
      "min": 1,
      "max": null,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Identities used by the party to identify itself, such as legal name, stage names, aliases, nicknames and so on."
    },
    {
      "name": "relationships",
      "typeName": "List<PARTY_RELATIONSHIP>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Relationships in which this Party takes part as source."
    }
  ],
  "CONTACT": [
    {
      "name": "addresses",
      "typeName": "List<ADDRESS>",
      "min": 1,
      "max": null,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "A set of address alternatives for this contact purpose and time validity combination."
    },
    {
      "name": "time_validity",
      "typeName": "DV_INTERVAL<DV_DATE>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Valid time interval for this contact descriptor."
    }
  ],
  "ADDRESS": [
    {
      "name": "details",
      "typeName": "ITEM_STRUCTURE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Archetypable structured address."
    }
  ],
  "PARTY_IDENTITY": [
    {
      "name": "details",
      "typeName": "ITEM_STRUCTURE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "The value of the identity. This will often taken the form of a parseable string or a small structure of strings."
    }
  ],
  "ROLE": [
    {
      "name": "capabilities",
      "typeName": "List<CAPABILITY>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The capabilities of this role."
    },
    {
      "name": "performer",
      "typeName": "PARTY_REF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Reference to Version container of Actor playing the role."
    },
    {
      "name": "time_validity",
      "typeName": "DV_INTERVAL<DV_DATE>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Valid time interval for this role."
    }
  ],
  "ACTOR": [
    {
      "name": "languages",
      "typeName": "List<DV_TEXT>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Languages which can be used to communicate with this actor, in preferred order of use (if known, else order irrelevant)."
    },
    {
      "name": "roles",
      "typeName": "List<PARTY_REF>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Identifiers of the Version container for each Role played by this Party."
    }
  ],
  "CAPABILITY": [
    {
      "name": "credentials",
      "typeName": "ITEM_STRUCTURE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "The qualifications of the performer of the role for this capability. This might include professional qualifications and official identifications such as provider numbers etc."
    },
    {
      "name": "time_validity",
      "typeName": "DV_INTERVAL<DV_DATE>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Valid time interval for the credentials of this capability."
    }
  ],
  "PARTY_RELATIONSHIP": [
    {
      "name": "details",
      "typeName": "ITEM_STRUCTURE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "The detailed description of the relationship."
    },
    {
      "name": "source",
      "typeName": "PARTY_REF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Source of relationship."
    },
    {
      "name": "target",
      "typeName": "PARTY_REF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Target of relationship."
    },
    {
      "name": "time_validity",
      "typeName": "DV_INTERVAL<DV_DATE>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Valid time interval for this relationship."
    }
  ],
  "GENERIC_ENTRY": [
    {
      "name": "data",
      "typeName": "ITEM",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "The data from the source message or record. May be recorded in any structural openEHR representation."
    }
  ],
  "COMPOSITION": [
    {
      "name": "category",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Temporal category of this Composition, i.e. \n\n* `431|persistent|` - of potential life-time validity;\n* `451|episodic|` - valid over the life of a care episode;\n* `433|event|` - valid at the time of recording (long-term validity requires subsequent clinical assessment).\n\nor any other code defined in the openEHR terminology group 'category'.\n"
    },
    {
      "name": "composer",
      "typeName": "PARTY_PROXY",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "The person primarily responsible for the content of the Composition (but not necessarily its committal into the EHR system). This is the identifier which should appear on the screen. It may or may not be the person who entered the data. When it is the patient, the special self  instance of `PARTY_PROXY` will be used."
    },
    {
      "name": "content",
      "typeName": "List<CONTENT_ITEM>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "The content of this Composition. "
    },
    {
      "name": "context",
      "typeName": "EVENT_CONTEXT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The clinical session context of this Composition, i.e. the contextual attributes of the clinical session. "
    },
    {
      "name": "language",
      "typeName": "CODE_PHRASE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Mandatory indicator of the localised language in which this Composition is written. Coded from openEHR Code Set  `languages`. The language of an Entry if different from the Composition is indicated in `ENTRY._language_`. "
    },
    {
      "name": "territory",
      "typeName": "CODE_PHRASE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Name of territory in which this Composition was written. Coded from openEHR  countries  code set, which is an expression of the ISO 3166 standard."
    }
  ],
  "EVENT_CONTEXT": [
    {
      "name": "end_time",
      "typeName": "DV_DATE_TIME",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional end time of the clinical session. \n"
    },
    {
      "name": "health_care_facility",
      "typeName": "PARTY_IDENTIFIED",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The health care facility under whose care the event took place. This is the most specific workgroup or delivery unit within a care delivery enterprise that has an official identifier in the health system, and can be used to ensure medico-legal accountability. "
    },
    {
      "name": "location",
      "typeName": "String",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The actual location where the session occurred, e.g. 'microbiology lab 2', 'home', 'ward A3'  and so on."
    },
    {
      "name": "other_context",
      "typeName": "ITEM_STRUCTURE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Other optional context which will be archetyped."
    },
    {
      "name": "participations",
      "typeName": "List<PARTICIPATION>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Parties involved in the healthcare event. These would normally include the physician(s) and often the patient (but not the latter if the clinical session is a pathology test for example). "
    },
    {
      "name": "setting",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The setting in which the clinical session took place. Coded using the openEHR Terminology,  setting  group. "
    },
    {
      "name": "start_time",
      "typeName": "DV_DATE_TIME",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Start time of the clinical session or other kind of event during which a provider performs a service of any kind for the patient. "
    }
  ],
  "SECTION": [
    {
      "name": "items",
      "typeName": "List<CONTENT_ITEM>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Ordered list of content items under this section, which may include:\n\n* more `SECTIONs`;\n* `ENTRYs`."
    }
  ],
  "ADMIN_ENTRY": [
    {
      "name": "data",
      "typeName": "ITEM_STRUCTURE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Content of the Admin Entry."
    }
  ],
  "CARE_ENTRY": [
    {
      "name": "guideline_id",
      "typeName": "OBJECT_REF",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional external identifier of guideline creating this Entry if relevant."
    },
    {
      "name": "protocol",
      "typeName": "ITEM_STRUCTURE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Description of the method (i.e. how) the information in this entry was arrived at. For `OBSERVATIONs`, this is a description of the method or instrument used. For `EVALUATIONs`, how the evaluation was arrived at. For `INSTRUCTIONs`, how to execute the Instruction. This may take the form of references to guidelines, including manually followed and executable; knowledge references such as a paper in Medline; clinical reasons within a larger care process. "
    }
  ],
  "OBSERVATION": [
    {
      "name": "data",
      "typeName": "HISTORY<ITEM_STRUCTURE>",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The data of this observation, in the form of a history of values which may be of any complexity."
    },
    {
      "name": "state",
      "typeName": "HISTORY<ITEM_STRUCTURE>",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional recording of the state of subject of this observation during the observation process, in the form of a separate history of values which may be of any complexity. State may also be recorded within the History of the data attribute. "
    }
  ],
  "EVALUATION": [
    {
      "name": "data",
      "typeName": "ITEM_STRUCTURE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "The data of this evaluation, in the form of a spatial data structure."
    }
  ],
  "ACTION": [
    {
      "name": "description",
      "typeName": "ITEM_STRUCTURE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Description of the action that has been performed, in the form of an archetyped structure."
    },
    {
      "name": "instruction_details",
      "typeName": "INSTRUCTION_DETAILS",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Details of the Instruction that caused this Action to be performed, if there was one."
    },
    {
      "name": "ism_transition",
      "typeName": "ISM_TRANSITION",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Details of transition in the Instruction state machine caused by this Action."
    },
    {
      "name": "time",
      "typeName": "DV_DATE_TIME",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Point in time at which this action completed. To indicate an unknown time, use a `DV_DATE_TIME` instance with `_value_` set to the time of creation (or some other known time before which the Action is known to have occurred, e.g. data accession timestamp from integration engine), and `_magnitude_status_` set to `<`."
    }
  ],
  "ACTIVITY": [
    {
      "name": "action_archetype_id",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Perl-compliant regular expression pattern, enclosed in  '//' delimiters, indicating the valid identifiers of archetypes for Actions corresponding to this Activity specification. \n\nDefaults to  `/.*/`, meaning any archetype."
    },
    {
      "name": "description",
      "typeName": "ITEM_STRUCTURE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Description of the activity, in the form of an archetyped structure."
    },
    {
      "name": "timing",
      "typeName": "DV_PARSABLE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Timing of the activity, in the form of a parsable string. If used, the preferred syntax is ISO8601 'R' format, but other formats may be used including HL7 GTS.\n\nMay be omitted if:\n\n* timing is represented structurally in the `_description_` attribute (e.g. via archetyped elements), or\n* unavailable, e.g. imported legacy data; in such cases, the `INSTRUCTION._narrative_` should carry text that indicates the timing of its `_activities_`."
    }
  ],
  "ISM_TRANSITION": [
    {
      "name": "careflow_step",
      "typeName": "DV_CODED_TEXT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The step in the careflow process which occurred as part of generating this action, e.g.  dispense ,  start_administration. This attribute represents the clinical  label for the activity, as  opposed to current_state which represents  the state machine (ISM)  computable form. Defined in archetype."
    },
    {
      "name": "current_state",
      "typeName": "DV_CODED_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "The ISM current state. Coded by openEHR terminology group Instruction states."
    },
    {
      "name": "reason",
      "typeName": "List<DV_TEXT>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional possibility of adding one or more reasons for this careflow step having been taken. Multiple reasons may occur in medication management for example."
    },
    {
      "name": "transition",
      "typeName": "DV_CODED_TEXT",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "The ISM transition which occurred to arrive in the current_state. Coded by openEHR terminology group  Instruction transitions."
    }
  ],
  "INSTRUCTION_DETAILS": [
    {
      "name": "activity_id",
      "typeName": "String",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Identifier of Activity within Instruction, in the form of its archetype path. "
    },
    {
      "name": "instruction_id",
      "typeName": "LOCATABLE_REF",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Reference to causing Instruction."
    },
    {
      "name": "wf_details",
      "typeName": "ITEM_STRUCTURE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Various workflow engine state details, potentially including such things as:\n\n* condition that fired to cause this Action to be done (with actual variables substituted); \n* list of notifications which actually occurred (with all variables substituted); \n* other workflow engine state. \n\nThis specification does not currently define the actual structure or semantics of this field. \n"
    }
  ],
  "ENTRY": [
    {
      "name": "encoding",
      "typeName": "CODE_PHRASE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Name of character set in which text values in this Entry are encoded. Coded from openEHR Code Set  character sets."
    },
    {
      "name": "language",
      "typeName": "CODE_PHRASE",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Mandatory indicator of the localised language in which this Entry is written. Coded from openEHR Code Set  languages . "
    },
    {
      "name": "other_participations",
      "typeName": "List<PARTICIPATION>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Other participations at `ENTRY` level. "
    },
    {
      "name": "provider",
      "typeName": "PARTY_PROXY",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": true,
      "documentation": "Optional identification of provider of the information in this `ENTRY`, which might be: \n\n* the patient \n* a patient agent, e.g. parent, guardian \n* the clinician \n* a device or software \n\nGenerally only used when the recorder needs to make it explicit. Otherwise, Composition composer and other participants are assumed. \n"
    },
    {
      "name": "subject",
      "typeName": "PARTY_PROXY",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": true,
      "documentation": "Id of human subject of this `ENTRY`, e.g.: \n\n* organ donor \n* foetus \n* a family member \n* another clinically relevant person."
    },
    {
      "name": "workflow_id",
      "typeName": "OBJECT_REF",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Identifier of externally held workflow engine data for this workflow execution, for this subject of care."
    }
  ],
  "INSTRUCTION": [
    {
      "name": "activities",
      "typeName": "List<ACTIVITY>",
      "min": 0,
      "max": null,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "List of all activities in Instruction. \n"
    },
    {
      "name": "expiry_time",
      "typeName": "DV_DATE_TIME",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional expiry date/time to assist determination of when an Instruction can be assumed to have expired. This helps prevent false listing of Instructions as Active when they clearly must have been terminated in some way or other. "
    },
    {
      "name": "narrative",
      "typeName": "DV_TEXT",
      "min": 1,
      "max": 1,
      "mandatory": true,
      "polymorphic": false,
      "documentation": "Mandatory human-readable version of what the Instruction is about. "
    },
    {
      "name": "wf_definition",
      "typeName": "DV_PARSABLE",
      "min": 0,
      "max": 1,
      "mandatory": false,
      "polymorphic": false,
      "documentation": "Optional workflow engine executable expression of the Instruction. "
    }
  ]
};

// meta/rm_attributes.ts
function toMeta(row, declaredIn) {
  const meta2 = {
    name: row.name,
    typeName: row.typeName,
    multiplicity: { min: row.min, max: row.max },
    mandatory: row.mandatory,
    declaredIn,
    polymorphic: row.polymorphic
  };
  if (row.documentation) {
    meta2.documentation = row.documentation;
  }
  return meta2;
}
function ancestorsOf(rmType) {
  const chain = [];
  const seen = /* @__PURE__ */ new Set();
  const visit = (name) => {
    if (seen.has(name))
      return;
    seen.add(name);
    chain.push(name);
    const row = RM_CLASSES[name];
    if (!row)
      return;
    for (const a of row.ancestors) {
      visit(a);
    }
  };
  visit(rmType);
  return chain;
}
function attributesFor(rmType) {
  if (!RM_CLASSES[rmType] && !RM_OWN_ATTRIBUTES[rmType]) {
    return [];
  }
  const chain = ancestorsOf(rmType);
  const rootToLeaf = [...chain].reverse();
  const result = [];
  const seenNames = /* @__PURE__ */ new Set();
  for (const declaring of rootToLeaf) {
    const rows = RM_OWN_ATTRIBUTES[declaring];
    if (!rows)
      continue;
    for (const row of rows) {
      if (seenNames.has(row.name)) {
        const idx = result.findIndex((a) => a.name === row.name);
        if (idx >= 0) {
          result[idx] = toMeta(row, declaring);
        }
        continue;
      }
      seenNames.add(row.name);
      result.push(toMeta(row, declaring));
    }
  }
  return result;
}
function isSubtypeOf(rmType, ancestor) {
  if (rmType === ancestor)
    return true;
  return ancestorsOf(rmType).includes(ancestor);
}
function isDataValueType(rmType) {
  return isSubtypeOf(rmType, "DATA_VALUE");
}
function isAbstractType(rmType) {
  return RM_CLASSES[rmType]?.isAbstract === true;
}

// serialization/common/type_registry.ts
var TypeRegistry = class {
  static typeNameToConstructor = /* @__PURE__ */ new Map();
  static constructorToTypeName = /* @__PURE__ */ new Map();
  static instanceToTypeName = /* @__PURE__ */ new WeakMap();
  static openEhrModelTypesRegistered = false;
  /**
   * Register a class with its openEHR type name
   * @param typeName - The openEHR type name (e.g., "COMPOSITION", "DV_TEXT")
   * @param constructor - The class constructor
   */
  static register(typeName, constructor) {
    this.typeNameToConstructor.set(typeName, constructor);
    this.constructorToTypeName.set(constructor, typeName);
  }
  /**
   * Get constructor for a type name. Generic type names such as
   * `DV_INTERVAL<DV_COUNT>` (openEHR ITS-JSON writes generic parameters in
   * `_type`) resolve to the class of the base type (`DV_INTERVAL`).
   * @param typeName - The openEHR type name
   * @returns The constructor function or undefined if not found
   */
  static getConstructor(typeName) {
    const exact = this.typeNameToConstructor.get(typeName);
    if (exact)
      return exact;
    const lt = typeName.indexOf("<");
    return lt > 0 ? this.typeNameToConstructor.get(typeName.slice(0, lt).trim()) : void 0;
  }
  /**
   * Get type name for a constructor
   * @param constructor - The class constructor
   * @returns The type name or undefined if not found
   */
  static getTypeName(constructor) {
    return this.constructorToTypeName.get(constructor);
  }
  /**
   * Get type name from an object instance
   * @param obj - The object instance
   * @returns The type name or undefined if not found
   */
  static getTypeNameFromInstance(obj) {
    if (!obj || typeof obj !== "object") {
      return void 0;
    }
    const cached = this.instanceToTypeName.get(obj);
    if (cached) {
      return cached;
    }
    const typeName = this.constructorToTypeName.get(obj.constructor);
    if (typeName) {
      this.instanceToTypeName.set(obj, typeName);
      return typeName;
    }
    const tagged = ownOpenEhrTypeName(obj.constructor);
    if (tagged) {
      return tagged.toUpperCase();
    }
    if (obj._type && typeof obj._type === "string") {
      return obj._type;
    }
    if (obj.constructor && obj.constructor.name) {
      const name = obj.constructor.name.toUpperCase();
      if (name !== "OBJECT" && name !== "ARRAY") {
        return name;
      }
    }
    return void 0;
  }
  /**
   * Check if a type is registered
   * @param typeName - The openEHR type name
   * @returns true if the type is registered
   */
  static hasType(typeName) {
    return this.typeNameToConstructor.has(typeName);
  }
  /**
   * Get all registered type names
   * @returns Array of all registered type names
   */
  static getAllTypeNames() {
    return Array.from(this.typeNameToConstructor.keys());
  }
  /**
   * Clear all registrations (useful for testing)
   */
  static clear() {
    this.typeNameToConstructor.clear();
    this.constructorToTypeName.clear();
    this.openEhrModelTypesRegistered = false;
  }
  /** @internal Used by {@link registerOpenEhrModelTypes}. */
  static isOpenEhrModelTypesRegistered() {
    return this.openEhrModelTypesRegistered;
  }
  /** @internal Used by {@link registerOpenEhrModelTypes}. */
  static markOpenEhrModelTypesRegistered() {
    this.openEhrModelTypesRegistered = true;
  }
  /**
   * Register all classes from a module
   * Scans the module exports and registers all classes that appear to be RM types
   * @param moduleExports - The module exports object (e.g., import * as rm from './openehr_rm.ts')
   * @throws Error if moduleExports contains values that are not functions with prototypes (class constructors)
   */
  static registerModule(moduleExports, options) {
    for (const [name, value] of Object.entries(moduleExports)) {
      if (options?.typeNamePattern && !options.typeNamePattern.test(name)) {
        continue;
      }
      if (typeof value === "function" && value.prototype) {
        this.register(name, value);
      } else {
        throw new Error(
          `Cannot register '${name}': expected a class constructor but got ${typeof value}. Only class constructors can be registered. If importing from a module, ensure it exports only class definitions. Example: import * as rm from './openehr_rm.ts' where openehr_rm.ts exports only classes.`
        );
      }
    }
  }
};

// serialization/terse_strings.ts
var CODE_PHRASE_RE = /^([^:]+)::([^|]+)$/;
var DV_CODED_TEXT_RE = /^([^:]+)::([^|]+)\|([^|]*)\|$/;
function isTerseDvCodedTextString(str) {
  if (!str || typeof str !== "string")
    return false;
  return DV_CODED_TEXT_RE.test(str);
}
function matchTerseCodePhrase(terse) {
  if (!terse || typeof terse !== "string")
    return null;
  const match = terse.match(CODE_PHRASE_RE);
  if (!match)
    return null;
  return { termId: match[1].trim(), code: match[2].trim() };
}

// base/apply_rm_init.ts
var PRIMITIVE_TYPES = /* @__PURE__ */ new Set([
  "String",
  "Integer",
  "Integer64",
  "Real",
  "Double",
  "Boolean",
  "Octet",
  "Character",
  "Numeric",
  "Ordered_Numeric"
]);
var initStack = /* @__PURE__ */ new WeakSet();
var modelTypesReady = false;
var exportCtors;
var exportCtorModules = 0;
function fileRequire() {
  if (!import.meta.url.startsWith("file:"))
    return void 0;
  const proc = globalThis.process;
  const mod = proc?.getBuiltinModule?.("node:module");
  return mod?.createRequire?.(import.meta.url);
}
function loadInitHelpers() {
  if (!rmInitLate.initHelpers)
    fileRequire()?.("./init_helpers.ts");
  const helpers = rmInitLate.initHelpers;
  if (!helpers) {
    throw new Error(
      "ehrtslib RM init helpers are not loaded: import the RM (openehr_rm.ts or rm/mod.ts) before constructing RM objects from init objects"
    );
  }
  return helpers;
}
function ensureModelTypes() {
  if (modelTypesReady || TypeRegistry.isOpenEhrModelTypesRegistered()) {
    modelTypesReady = true;
    return;
  }
  if (!rmInitLate.registerModelTypes)
    fileRequire()?.("../serialization/common/openehr_model_registry.ts");
  if (rmInitLate.registerModelTypes) {
    rmInitLate.registerModelTypes();
    modelTypesReady = true;
  }
}
function ctorFor(typeName) {
  ensureModelTypes();
  const registered = TypeRegistry.getConstructor(typeName);
  if (registered)
    return registered;
  if (!exportCtors || exportCtorModules !== rmInitLate.ctorModules.length) {
    exportCtors = /* @__PURE__ */ new Map();
    exportCtorModules = rmInitLate.ctorModules.length;
    for (const mod of rmInitLate.ctorModules) {
      for (const [name, value] of Object.entries(mod)) {
        if (exportCtors.has(name))
          continue;
        if (typeof value === "function" && value.prototype) {
          exportCtors.set(name, value);
        }
      }
    }
  }
  return exportCtors.get(typeName);
}
function constructEmpty(typeName) {
  const Ctor = ctorFor(typeName);
  if (!Ctor) {
    throw new Error(`No constructor registered for RM type ${typeName}`);
  }
  return new Ctor();
}
function rmTypeBaseName(typeName) {
  const list = unwrapContainer(typeName);
  const name = list?.inner ?? typeName;
  const lt = name.indexOf("<");
  return lt > 0 ? name.slice(0, lt) : name;
}
function unwrapContainer(typeName) {
  for (const kind of ["List", "Array"]) {
    const prefix = `${kind}<`;
    if (typeName.startsWith(prefix) && typeName.endsWith(">")) {
      return { kind, inner: typeName.slice(prefix.length, -1) };
    }
  }
  return void 0;
}
function isClassInstance(value) {
  const proto = Object.getPrototypeOf(value);
  return proto !== null && proto !== Object.prototype;
}
function isWritableProperty(instance, key) {
  let current = instance;
  while (current && current !== Object.prototype) {
    const desc = Object.getOwnPropertyDescriptor(current, key);
    if (desc) {
      if (desc.get || desc.set)
        return Boolean(desc.set);
      if (typeof desc.value === "function")
        return false;
      return desc.writable !== false;
    }
    current = Object.getPrototypeOf(current);
  }
  return true;
}
function hasStringValueAttribute(typeName) {
  return attributesFor(typeName).some(
    (attr) => attr.name === "value" && attr.typeName === "String"
  );
}
function assignParent(instance, value, typeName) {
  const setter = instance.setParent;
  if (typeof setter !== "function") {
    throw new Error(
      `Cannot set "parent" on RM type ${typeName}: no setParent method`
    );
  }
  if (value === void 0 || value === null) {
    setter.call(instance, void 0);
    return;
  }
  if (typeof value === "object" && !Array.isArray(value) && isClassInstance(value)) {
    setter.call(instance, value);
    return;
  }
  if (typeof value === "object" && !Array.isArray(value)) {
    const record = value;
    if (typeof record._type === "string") {
      setter.call(instance, coerceValue(value, {
        name: "parent",
        typeName: record._type,
        multiplicity: { min: 0, max: 1 },
        mandatory: false,
        declaredIn: typeName,
        polymorphic: false
      }, typeName));
      return;
    }
  }
  throw new Error(
    `Cannot set "parent" on RM type ${typeName} from a plain object without _type (PATHABLE is abstract)`
  );
}
function coerceValue(value, attr, ownerType) {
  if (value === void 0 || value === null)
    return value;
  const container = unwrapContainer(attr.typeName);
  if (container) {
    if (!Array.isArray(value)) {
      throw new Error(
        `Attribute "${attr.name}" on RM type ${ownerType} expects an array (${attr.typeName})`
      );
    }
    const elementAttr = {
      ...attr,
      typeName: container.inner
    };
    return value.map((element) => coerceValue(element, elementAttr, ownerType));
  }
  if (typeof value === "object" && isClassInstance(value)) {
    return value;
  }
  const base = rmTypeBaseName(attr.typeName);
  if (PRIMITIVE_TYPES.has(base)) {
    return value;
  }
  if (typeof value === "string") {
    return coerceString(value, base, attr, ownerType);
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (typeof value === "object" && !Array.isArray(value)) {
    return coerceObject(value, base, attr, ownerType);
  }
  return value;
}
function coerceString(value, base, attr, ownerType) {
  const helpers = loadInitHelpers();
  if (base === "CODE_PHRASE") {
    const parsed = helpers.initCodePhrase(value);
    if (parsed == null) {
      throw new Error(
        `Cannot coerce string to CODE_PHRASE for "${attr.name}" on RM type ${ownerType}`
      );
    }
    return parsed;
  }
  if (base === "DV_CODED_TEXT") {
    const parsed = helpers.initDvCodedText(value);
    if (parsed == null) {
      throw new Error(
        `Cannot coerce string to DV_CODED_TEXT for "${attr.name}" on RM type ${ownerType}`
      );
    }
    return parsed;
  }
  if (base === "DV_TEXT") {
    const parsed = helpers.initDvText(value);
    if (parsed == null) {
      throw new Error(
        `Cannot coerce string to DV_TEXT for "${attr.name}" on RM type ${ownerType}`
      );
    }
    return parsed;
  }
  if (isAbstractType(base) && isDataValueType(base)) {
    if (isTerseDvCodedTextString(value)) {
      const parsed2 = helpers.initDvCodedText(value);
      if (parsed2 == null) {
        throw new Error(
          `Cannot coerce string to DV_CODED_TEXT for "${attr.name}" on RM type ${ownerType}`
        );
      }
      return parsed2;
    }
    const parsed = helpers.initDvText(value);
    if (parsed == null) {
      throw new Error(
        `Cannot coerce string to DV_TEXT for "${attr.name}" on RM type ${ownerType}`
      );
    }
    return parsed;
  }
  if (!isAbstractType(base) && hasStringValueAttribute(base)) {
    const inst = constructEmpty(base);
    inst.value = value;
    return inst;
  }
  throw new Error(
    `Cannot coerce string "${value}" to ${base} for "${attr.name}" on RM type ${ownerType}`
  );
}
function coerceObject(value, base, attr, ownerType) {
  if (typeof value._type === "string") {
    const typeName = value._type;
    const rest = { ...value };
    delete rest._type;
    const inst2 = constructEmpty(typeName);
    applyRmInit(inst2, rest);
    return inst2;
  }
  if (isAbstractType(base) || base === "T" || base === "X") {
    throw new Error(
      `Cannot construct abstract type ${base} for "${attr.name}" on RM type ${ownerType} without _type`
    );
  }
  const inst = constructEmpty(base);
  applyRmInit(inst, value);
  return inst;
}
function applyRmInitObject(instance, init) {
  const typeName = openEhrTypeName(instance) || "object";
  const byName = new Map(attributesFor(typeName).map((attr) => [attr.name, attr]));
  for (const key of Object.keys(init)) {
    const value = init[key];
    if (value === void 0)
      continue;
    if (key === "parent") {
      assignParent(instance, value, typeName);
      continue;
    }
    const attr = byName.get(key);
    if (!attr) {
      throw new Error(`Unknown attribute "${key}" for RM type ${typeName}`);
    }
    if (!isWritableProperty(instance, key)) {
      throw new Error(
        `Attribute "${key}" on RM type ${typeName} is not writable`
      );
    }
    instance[key] = coerceValue(value, attr, typeName);
  }
}
var installing = /* @__PURE__ */ new WeakSet();
function protoDescriptor(instance, key) {
  let current = Object.getPrototypeOf(instance);
  while (current && current !== Object.prototype) {
    const desc = Object.getOwnPropertyDescriptor(current, key);
    if (desc)
      return desc;
    current = Object.getPrototypeOf(current);
  }
  return void 0;
}
function shouldCoerceAttribute(attr) {
  if (attr.name === "parent" || unwrapContainer(attr.typeName))
    return false;
  const base = rmTypeBaseName(attr.typeName);
  if (base === "CODE_PHRASE" || base === "DV_TEXT" || base === "DV_CODED_TEXT")
    return true;
  return isAbstractType(base) && isDataValueType(base);
}
function installAssignmentCoercion(instance) {
  if (installing.has(instance))
    return;
  installing.add(instance);
  try {
    const typeName = openEhrTypeName(instance) || "object";
    const record = instance;
    for (const attr of attributesFor(typeName)) {
      if (!shouldCoerceAttribute(attr))
        continue;
      const proto = protoDescriptor(instance, attr.name);
      if (proto && "value" in proto && typeof proto.value === "function") {
        continue;
      }
      if (proto?.get && !proto.set)
        continue;
      if (proto?.get && proto.set) {
        const get = proto.get;
        const set = proto.set;
        Object.defineProperty(instance, attr.name, {
          configurable: true,
          enumerable: proto.enumerable !== false,
          get() {
            return get.call(this);
          },
          set(value) {
            set.call(this, coerceValue(value, attr, typeName));
          }
        });
        continue;
      }
      let stored = record[attr.name];
      Object.defineProperty(instance, attr.name, {
        configurable: true,
        enumerable: true,
        get() {
          return stored;
        },
        set(value) {
          stored = coerceValue(value, attr, typeName);
        }
      });
    }
  } finally {
    installing.delete(instance);
  }
}
function applyRmInit(instance, init) {
  installAssignmentCoercion(instance);
  if (init === void 0 || init === null)
    return;
  if (typeof init !== "object" || Array.isArray(init)) {
    const typeName = openEhrTypeName(instance) || "object";
    throw new Error(`RM init for ${typeName} must be a plain object`);
  }
  if (initStack.has(init)) {
    const typeName = openEhrTypeName(instance) || "object";
    throw new Error(`Circular init object while applying RM type ${typeName}`);
  }
  initStack.add(init);
  try {
    applyRmInitObject(instance, init);
  } finally {
    initStack.delete(init);
  }
}
rmInitLate.applyRmInit = applyRmInit;

// base/base_types/identification.ts
function applyObjectIdInit(instance, init) {
  if (init === void 0)
    return;
  if (typeof init === "string") {
    instance.value = init;
    return;
  }
  applyRmInit(instance, init);
}
var OBJECT_ID = class {
  static _typeName = "OBJECT_ID";
  /**
   * Internal storage for value
   * @protected
   */
  _value;
  /**
   * The value of the id in the form defined below.
   */
  get value() {
    return this._value?.value;
  }
  /**
   * Gets the String wrapper object for value.
   * Use this to access String methods.
   */
  get $value() {
    return this._value;
  }
  /**
   * Sets value from either a primitive value or String wrapper.
   */
  set value(val) {
    if (val === void 0 || val === null) {
      this._value = void 0;
    } else if (typeof val === "string") {
      this._value = String2.from(val);
    } else {
      this._value = val;
    }
  }
};
var ARCHETYPE_ID = class extends OBJECT_ID {
  static _typeName = "ARCHETYPE_ID";
  constructor(init) {
    super();
    applyObjectIdInit(this, init);
  }
  /**
   * Globally qualified reference model entity, e.g.  \`"openehr-EHR-OBSERVATION"\`.
   * @returns Result value
   */
  qualified_rm_entity() {
    const val = this.value || "";
    const dotIndex = val.indexOf(".");
    if (dotIndex === -1) {
      throw new Error("Invalid ARCHETYPE_ID format: no '.' found");
    }
    return String2.from(val.substring(0, dotIndex));
  }
  /**
   * Name of the concept represented by this archetype, including specialisation, e.g. \`"Biochemistry_result-cholesterol"\`.
   * @returns Result value
   */
  domain_concept() {
    const val = this.value || "";
    const dotIndex = val.indexOf(".");
    const vIndex = val.lastIndexOf(".v");
    if (dotIndex === -1 || vIndex === -1 || vIndex <= dotIndex) {
      throw new Error("Invalid ARCHETYPE_ID format");
    }
    return String2.from(val.substring(dotIndex + 1, vIndex));
  }
  /**
   * Organisation originating the reference model on which this archetype is based, e.g. \`"openEHR"\`, \`"CEN"\`, \`"HL7"\`.
   * @returns Result value
   */
  rm_originator() {
    const qualified = this.qualified_rm_entity().value || "";
    const parts = qualified.split("-");
    if (parts.length < 3) {
      throw new Error("Invalid qualified_rm_entity format");
    }
    return String2.from(parts[0]);
  }
  /**
   * Name of the reference model, e.g. \`"RIM"\`,  \`"EHR"\`,  \`"EN13606"\`.
   * @returns Result value
   */
  rm_name() {
    const qualified = this.qualified_rm_entity().value || "";
    const parts = qualified.split("-");
    if (parts.length < 3) {
      throw new Error("Invalid qualified_rm_entity format");
    }
    return String2.from(parts[1]);
  }
  /**
   * Name of the ontological level within the reference model to which this archetype is targeted, e.g. for openEHR:  \`"FOLDER"\`, \`"COMPOSITION"\`, \`"SECTION"\`, \`"OBSERVATION"\`.
   * @returns Result value
   */
  rm_entity() {
    const qualified = this.qualified_rm_entity().value || "";
    const parts = qualified.split("-");
    if (parts.length < 3) {
      throw new Error("Invalid qualified_rm_entity format");
    }
    return String2.from(parts[2]);
  }
  /**
   * Name of specialisation of concept, if this archetype is a specialisation of another archetype, e.g. \`"cholesterol"\`.
   * @returns Result value
   */
  specialisation() {
    const concept = this.domain_concept().value || "";
    const hyphenIndex = concept.indexOf("-");
    if (hyphenIndex === -1) {
      return String2.from("");
    }
    return String2.from(concept.substring(hyphenIndex + 1));
  }
  /**
   * Version of this archetype.
   *
   * @returns Result value
   */
  version_id() {
    const val = this.value || "";
    const vIndex = val.lastIndexOf(".v");
    if (vIndex === -1) {
      throw new Error("Invalid ARCHETYPE_ID format: no '.v' found");
    }
    return String2.from(val.substring(vIndex + 2));
  }
};
var UID_BASED_ID = class extends OBJECT_ID {
  static _typeName = "UID_BASED_ID";
  constructor(init) {
    super();
    applyObjectIdInit(this, init);
  }
  /**
   * The identifier of the conceptual namespace in which the object exists, within the identification scheme. Returns the part to the left of the first '::' separator, if any, or else the whole string.
   * @returns Result value
   */
  root() {
    const val = this.value || "";
    const separatorIndex = val.indexOf("::");
    const rootValue = separatorIndex === -1 ? val : val.substring(0, separatorIndex);
    if (rootValue.includes("-")) {
      const uuid = new UUID();
      uuid.value = rootValue;
      return uuid;
    } else if (rootValue.match(/^\d+(\.\d+)*$/)) {
      const oid = new ISO_OID();
      oid.value = rootValue;
      return oid;
    } else {
      const internetId = new INTERNET_ID();
      internetId.value = rootValue;
      return internetId;
    }
  }
  /**
   * Optional local identifier of the object within the context of the root identifier. Returns the part to the right of the first '::' separator if any, or else any empty String.
   * @returns Result value
   */
  extension() {
    const val = this.value || "";
    const separatorIndex = val.indexOf("::");
    if (separatorIndex === -1) {
      return String2.from("");
    }
    return String2.from(val.substring(separatorIndex + 2));
  }
  /**
   * True if not \`_extension_.is_empty()\`.
   * @returns Result value
   */
  has_extension() {
    return new Boolean2(!this.extension().is_empty().value);
  }
};
var HIER_OBJECT_ID = class extends UID_BASED_ID {
  static _typeName = "HIER_OBJECT_ID";
};
var TERMINOLOGY_ID = class extends OBJECT_ID {
  static _typeName = "TERMINOLOGY_ID";
  constructor(init) {
    super();
    applyObjectIdInit(this, init);
  }
  /**
   * Return the terminology id (which includes the  version  in some cases). Distinct names correspond to distinct (i.e. non-compatible) terminologies. Thus the names  \`"ICD10AM"\` and \`"ICD10"\` refer to distinct terminologies.
   * @returns Result value
   */
  name() {
    const val = this.value || "";
    const parenIndex = val.indexOf("(");
    if (parenIndex > 0) {
      return String2.from(val.substring(0, parenIndex));
    }
    return String2.from(val);
  }
  /**
   * Version of this terminology, if versioning supported, else the empty string.
   * @returns Result value
   */
  version_id() {
    const val = this.value || "";
    const parenIndex = val.indexOf("(");
    if (parenIndex > 0) {
      const closeParenIndex = val.indexOf(")");
      if (closeParenIndex > parenIndex) {
        return String2.from(val.substring(parenIndex + 1, closeParenIndex));
      }
    }
    return String2.from("");
  }
};
var UID = class {
  static _typeName = "UID";
  /**
   * Internal storage for value
   * @protected
   */
  _value;
  /**
   * The value of the id.
   */
  get value() {
    return this._value?.value;
  }
  /**
   * Gets the String wrapper object for value.
   * Use this to access String methods.
   */
  get $value() {
    return this._value;
  }
  /**
   * Sets value from either a primitive value or String wrapper.
   */
  set value(val) {
    if (val === void 0 || val === null) {
      this._value = void 0;
    } else if (typeof val === "string") {
      this._value = String2.from(val);
    } else {
      this._value = val;
    }
  }
};
var UUID = class extends UID {
  static _typeName = "UUID";
};
var INTERNET_ID = class extends UID {
  static _typeName = "INTERNET_ID";
};
var ISO_OID = class extends UID {
  static _typeName = "ISO_OID";
};

// base/foundation_types/terminology.ts
var Terminology_code = class _Terminology_code extends Any {
  static _typeName = "Terminology_code";
  static {
    TYPE_REGISTRY.set("TERMINOLOGY_CODE", _Terminology_code);
  }
  /**
   * Internal storage for terminology_id
   * @protected
   */
  _terminology_id;
  /**
   * The archetype environment namespace identifier used to identify a terminology. Typically a value like \`"snomed_ct"\` that is mapped elsewhere to the full URI identifying the terminology.
   */
  get terminology_id() {
    return this._terminology_id?.value;
  }
  /**
   * Gets the String wrapper object for terminology_id.
   * Use this to access String methods.
   */
  get $terminology_id() {
    return this._terminology_id;
  }
  /**
   * Sets terminology_id from either a primitive value or String wrapper.
   */
  set terminology_id(val) {
    if (val === void 0 || val === null) {
      this._terminology_id = void 0;
    } else if (typeof val === "string") {
      this._terminology_id = String2.from(val);
    } else {
      this._terminology_id = val;
    }
  }
  /**
   * Internal storage for terminology_version
   * @protected
   */
  _terminology_version;
  /**
   * Optional string value representing terminology version, typically a date or dotted numeric.
   */
  get terminology_version() {
    return this._terminology_version?.value;
  }
  /**
   * Gets the String wrapper object for terminology_version.
   * Use this to access String methods.
   */
  get $terminology_version() {
    return this._terminology_version;
  }
  /**
   * Sets terminology_version from either a primitive value or String wrapper.
   */
  set terminology_version(val) {
    if (val === void 0 || val === null) {
      this._terminology_version = void 0;
    } else if (typeof val === "string") {
      this._terminology_version = String2.from(val);
    } else {
      this._terminology_version = val;
    }
  }
  /**
   * Internal storage for code_string
   * @protected
   */
  _code_string;
  /**
   * A terminology code or post-coordinated code expression, if supported by the terminology. The code may refer to a single term, a value set consisting of multiple terms, or some other entity representable within the terminology.
   */
  get code_string() {
    return this._code_string?.value;
  }
  /**
   * Gets the String wrapper object for code_string.
   * Use this to access String methods.
   */
  get $code_string() {
    return this._code_string;
  }
  /**
   * Sets code_string from either a primitive value or String wrapper.
   */
  set code_string(val) {
    if (val === void 0 || val === null) {
      this._code_string = void 0;
    } else if (typeof val === "string") {
      this._code_string = String2.from(val);
    } else {
      this._code_string = val;
    }
  }
  /**
   * The URI reference that may be used as a concrete key into a notional terminology service for queries that can obtain the term text, definition, and other associated elements.
   */
  uri;
  /**
   * Value equality: return True if this and other are equal in value.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (!(other instanceof _Terminology_code)) {
      return new Boolean2(false);
    }
    const termIdMatch = this.terminology_id === other.terminology_id || this._terminology_id !== void 0 && other._terminology_id !== void 0 && this._terminology_id.is_equal(other._terminology_id).value;
    const codeMatch = this.code_string === other.code_string || this._code_string !== void 0 && other._code_string !== void 0 && this._code_string.is_equal(other._code_string).value;
    const versionMatch = this.terminology_version === other.terminology_version || this._terminology_version === void 0 && other._terminology_version === void 0 || this._terminology_version !== void 0 && other._terminology_version !== void 0 && this._terminology_version.is_equal(other._terminology_version).value;
    return new Boolean2(termIdMatch && codeMatch && versionMatch);
  }
};
var Terminology_term = class _Terminology_term extends Any {
  static _typeName = "Terminology_term";
  static {
    TYPE_REGISTRY.set("TERMINOLOGY_TERM", _Terminology_term);
  }
  /**
   * Reference to the terminology concept formally representing this term.
   */
  concept;
  /**
   * Internal storage for text
   * @protected
   */
  _text;
  /**
   * Text of term.
   */
  get text() {
    return this._text?.value;
  }
  /**
   * Gets the String wrapper object for text.
   * Use this to access String methods.
   */
  get $text() {
    return this._text;
  }
  /**
   * Sets text from either a primitive value or String wrapper.
   */
  set text(val) {
    if (val === void 0 || val === null) {
      this._text = void 0;
    } else if (typeof val === "string") {
      this._text = String2.from(val);
    } else {
      this._text = val;
    }
  }
  /**
   * Value equality: return True if this and other are equal in value.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (!(other instanceof _Terminology_term)) {
      return new Boolean2(false);
    }
    const textMatch = this.text === other.text || this._text !== void 0 && other._text !== void 0 && this._text.is_equal(other._text).value;
    const conceptMatch = this.concept === void 0 && other.concept === void 0 || this.concept !== void 0 && other.concept !== void 0 && this.concept.is_equal(other.concept).value;
    return new Boolean2(textMatch && conceptMatch);
  }
};
var CODE_PHRASE = class _CODE_PHRASE {
  static _typeName = "CODE_PHRASE";
  /**
   * Object init matches the RM `CODE_PHRASE` constructor. The TypeScript
   * serializer imports this BASE class. A terse `terminology::code` string
   * is accepted too. `undefined` leaves the instance empty.
   */
  constructor(init) {
    if (typeof init === "string") {
      const parts = matchTerseCodePhrase(init);
      if (!parts) {
        throw new Error(
          `Invalid CODE_PHRASE format: "${init}"
Expected terse format like "terminology::code"`
        );
      }
      const terminologyId = new TERMINOLOGY_ID();
      terminologyId.value = parts.termId;
      this.terminology_id = terminologyId;
      this.code_string = parts.code;
      return;
    }
    applyRmInit(this, init);
  }
  /**
   * Identifier of the distinct terminology from which the code_string (or its elements) was extracted.
   */
  terminology_id;
  /**
   * Internal storage for code_string
   * @protected
   */
  _code_string;
  /**
   * The key used by the terminology service to identify a concept or coordination of concepts. This string is most likely parsable inside the terminology service, but nothing can be assumed about its syntax outside that context.
   */
  get code_string() {
    return this._code_string?.value;
  }
  /**
   * Gets the String wrapper object for code_string.
   * Use this to access String methods.
   */
  get $code_string() {
    return this._code_string;
  }
  /**
   * Sets code_string from either a primitive value or String wrapper.
   */
  set code_string(val) {
    if (val === void 0 || val === null) {
      this._code_string = void 0;
    } else if (typeof val === "string") {
      this._code_string = String2.from(val);
    } else {
      this._code_string = val;
    }
  }
  /**
   * Internal storage for preferred_term
   * @protected
   */
  _preferred_term;
  /**
   * Optional attribute to carry preferred term corresponding to the code or expression in \`_code_string_\`. Typical use in integration situations which create mappings, and representing data for which both a (non-preferred) actual term and a preferred term are both required.
   */
  get preferred_term() {
    return this._preferred_term?.value;
  }
  /**
   * Gets the String wrapper object for preferred_term.
   * Use this to access String methods.
   */
  get $preferred_term() {
    return this._preferred_term;
  }
  /**
   * Sets preferred_term from either a primitive value or String wrapper.
   */
  set preferred_term(val) {
    if (val === void 0 || val === null) {
      this._preferred_term = void 0;
    } else if (typeof val === "string") {
      this._preferred_term = String2.from(val);
    } else {
      this._preferred_term = val;
    }
  }
  /**
   * Factory method to create a CODE_PHRASE.
   * @param terminologyId - The terminology identifier
   * @param codeString - The code string
   * @returns A new CODE_PHRASE instance
   */
  static from(terminologyId, codeString) {
    const codePhrase = new _CODE_PHRASE();
    const termId = new TERMINOLOGY_ID();
    termId.value = terminologyId;
    codePhrase.terminology_id = termId;
    codePhrase.code_string = codeString;
    return codePhrase;
  }
  /**
   * Compare two CODE_PHRASE objects for equality.
   * @param other - The other object to compare with
   * @returns Boolean indicating if they are equal
   */
  is_equal(other) {
    if (!(other instanceof _CODE_PHRASE)) {
      return new Boolean2(false);
    }
    if (!this.terminology_id || !other.terminology_id) {
      return new Boolean2(this.terminology_id === other.terminology_id);
    }
    if (this.terminology_id.value !== other.terminology_id.value) {
      return new Boolean2(false);
    }
    if (this.code_string !== other.code_string) {
      return new Boolean2(false);
    }
    return new Boolean2(true);
  }
};

// base/foundation_types/temporal_api.ts
function builtinTemporal() {
  return globalThis.Temporal;
}

// base/foundation_types/time.ts
var TemporalAPI = builtinTemporal();
var Temporal = class extends Ordered {
  static _typeName = "Temporal";
};
var Iso8601_type = class extends Temporal {
  static _typeName = "Iso8601_type";
  /**
   * Internal storage for value
   * @protected
   */
  _value;
  /**
   * Representation of all descendants is a single String.
   */
  get value() {
    return this._value?.value;
  }
  /**
   * Gets the String wrapper object for value.
   * Use this to access String methods.
   */
  get $value() {
    return this._value;
  }
  /**
   * Sets value from either a primitive value or String wrapper.
   */
  set value(val) {
    if (val === void 0 || val === null) {
      this._value = void 0;
    } else if (typeof val === "string") {
      this._value = String2.from(val);
    } else {
      this._value = val;
    }
  }
};
var Iso8601_date_time = class _Iso8601_date_time extends Iso8601_type {
  static _typeName = "Iso8601_date_time";
  static {
    TYPE_REGISTRY.set("ISO8601_DATE_TIME", _Iso8601_date_time);
  }
  /**
   * Extract the year part of the date as an Integer.
   *
   * Uses Temporal API for robust ISO 8601 parsing.
   * @returns Result value
   */
  year() {
    const val = this.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      return Integer.from(dt.year);
    } catch {
      try {
        const match = val.match(/^(\d{4})-?(\d{2})?-?(\d{2})?/);
        if (match && match[1]) {
          return Integer.from(parseInt(match[1], 10));
        }
      } catch {
      }
    }
    return Integer.from(0);
  }
  /**
   * Extract the month part of the date/time as an Integer, or return 0 if not present.
   *
   * Uses Temporal API for robust ISO 8601 parsing.
   * @returns Result value
   */
  month() {
    const val = this.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      return Integer.from(dt.month);
    } catch {
      try {
        const match = val.match(/^(\d{4})-?(\d{2})?/);
        if (match && match[2]) {
          return Integer.from(parseInt(match[2], 10));
        }
      } catch {
      }
    }
    return Integer.from(0);
  }
  /**
   * Extract the day part of the date/time as an Integer, or return 0 if not present.
   *
   * Uses Temporal API for robust ISO 8601 parsing.
   * @returns Result value
   */
  day() {
    const val = this.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      return Integer.from(dt.day);
    } catch {
      try {
        const match = val.match(/^(\d{4})-?(\d{2})?-?(\d{2})?/);
        if (match && match[3]) {
          return Integer.from(parseInt(match[3], 10));
        }
      } catch {
      }
    }
    return Integer.from(0);
  }
  /**
   * Extract the hour part of the date/time as an Integer, or return 0 if not present.
   *
   * Uses Temporal API for robust ISO 8601 parsing.
   * @returns Result value
   */
  hour() {
    const val = this.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      return Integer.from(dt.hour);
    } catch {
    }
    return Integer.from(0);
  }
  /**
   * Extract the minute part of the date/time as an Integer, or return 0 if not present.
   *
   * Uses Temporal API for robust ISO 8601 parsing.
   * @returns Result value
   */
  minute() {
    const val = this.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      return Integer.from(dt.minute);
    } catch {
    }
    return Integer.from(0);
  }
  /**
   * Extract the integral seconds part of the date/time (i.e. prior to any decimal sign) as an Integer, or return 0 if not present.
   *
   * Uses Temporal API for robust ISO 8601 parsing.
   * @returns Result value
   */
  second() {
    const val = this.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      return Integer.from(dt.second);
    } catch {
    }
    return Integer.from(0);
  }
  /**
   * Extract the fractional seconds part of the date/time (i.e. following to any decimal sign) as a Real, or return 0.0 if not present.
   *
   * Uses Temporal API for robust ISO 8601 parsing.
   * @returns Result value
   */
  fractional_second() {
    const val = this.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      return dt.millisecond / 1e3 + dt.microsecond / 1e6 + dt.nanosecond / 1e9;
    } catch {
    }
    return 0;
  }
  /**
   * Timezone; may be Void.
   *
   * Uses Temporal API to extract timezone information.
   * @returns Result value
   */
  timezone() {
    const val = this.value || "";
    const match = val.match(/(Z|[+-]\d{2}:?\d{2})$/);
    if (match) {
      const tz = new Iso8601_timezone();
      tz.value = match[1];
      return tz;
    }
    throw new Error("No timezone present in date-time");
  }
  /**
   * Indicates whether month in year is unknown.
   * @returns Result value
   */
  month_unknown() {
    return new Boolean2(this.month().value === 0);
  }
  /**
   * Indicates whether day in month is unknown.
   * @returns Result value
   */
  day_unknown() {
    return new Boolean2(this.day().value === 0);
  }
  /**
   * Indicates whether minute in hour is known.
   * @returns Result value
   */
  minute_unknown() {
    const val = this.value || "";
    return new Boolean2(!val.includes("T") || this.minute().value === 0);
  }
  /**
   * Indicates whether minute in hour is known.
   * @returns Result value
   */
  second_unknown() {
    const val = this.value || "";
    const hasSeconds = /T\d{2}:?\d{2}:?\d{2}/.test(val);
    return new Boolean2(!hasSeconds);
  }
  /**
   * True if this time has a decimal part indicated by \`','\` (comma) rather than \`'.'\` (period).
   * @returns Result value
   */
  is_decimal_sign_comma() {
    const val = this.value || "";
    return new Boolean2(val.includes(","));
  }
  /**
   * True if this date time is partial, i.e. if seconds or more is missing.
   * @returns Result value
   */
  is_partial() {
    return this.second_unknown();
  }
  /**
   * True if this date/time uses \`'-'\`, \`':'\` separators.
   * @returns Result value
   */
  is_extended() {
    const val = this.value || "";
    return new Boolean2(val.includes("-") || val.includes(":"));
  }
  /**
   * True if the \`_fractional_second_\` part is significant (i.e. even if = 0.0).
   * @returns Result value
   */
  has_fractional_second() {
    const val = this.value || "";
    return new Boolean2(/T\d{2}:?\d{2}:?\d{2}[,.]/.test(val));
  }
  /**
   * Return the string value in extended format.
   *
   * Uses Temporal API to parse and format in extended ISO 8601 format.
   * @returns Result value
   */
  as_string() {
    const val = this.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      return String2.from(dt.toString());
    } catch {
      return String2.from(val);
    }
  }
  /**
   * Arithmetic addition of a duration to a date/time.
   * @param a_diff - Parameter
   * @returns Result value
   */
  add(a_diff) {
    const val = this.value || "";
    const diffVal = a_diff.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      const dur = TemporalAPI.Duration.from(
        Iso8601_duration.normalizeWeeks(diffVal)
      );
      const result = dt.add(dur);
      const newDateTime = new _Iso8601_date_time();
      newDateTime.value = result.toString();
      return newDateTime;
    } catch (e) {
      throw new Error(`Failed to add duration to date_time: ${e}`);
    }
  }
  /**
   * Arithmetic subtraction of a duration from a date/time.
   * @param a_diff - Parameter
   * @returns Result value
   */
  subtract(a_diff) {
    const val = this.value || "";
    const diffVal = a_diff.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      const dur = TemporalAPI.Duration.from(
        Iso8601_duration.normalizeWeeks(diffVal)
      );
      const result = dt.subtract(dur);
      const newDateTime = new _Iso8601_date_time();
      newDateTime.value = result.toString();
      return newDateTime;
    } catch (e) {
      throw new Error(`Failed to subtract duration from date_time: ${e}`);
    }
  }
  /**
   * Difference of two date/times.
   * @param a_date_time - Parameter
   * @returns Result value
   */
  diff(a_date_time) {
    const val = this.value || "";
    const otherVal = a_date_time.value || "";
    try {
      const dt1 = TemporalAPI.PlainDateTime.from(val);
      const dt2 = TemporalAPI.PlainDateTime.from(otherVal);
      const diff = dt1.since(dt2);
      const duration = new Iso8601_duration();
      duration.value = diff.toString();
      return duration;
    } catch (e) {
      throw new Error(`Failed to calculate difference: ${e}`);
    }
  }
  /**
   * Addition of nominal duration represented by \`_a_diff_\`. See \`Iso8601_date._add_nominal_()\` for semantics.
   * @param a_diff - Parameter
   * @returns Result value
   */
  add_nominal(a_diff) {
    const val = this.value || "";
    const diffVal = a_diff.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      const dur = TemporalAPI.Duration.from(
        Iso8601_duration.normalizeWeeks(diffVal)
      );
      const result = dt.add(dur);
      const newDateTime = new Iso8601_date();
      newDateTime.value = result.toPlainDate().toString();
      return newDateTime;
    } catch (e) {
      throw new Error(`Failed to add nominal duration: ${e}`);
    }
  }
  /**
   * Subtraction of nominal duration represented by \`_a_diff_\`. See \`_add_nominal_()\` for semantics.
   * @param a_diff - Parameter
   * @returns Result value
   */
  subtract_nominal(a_diff) {
    const val = this.value || "";
    const diffVal = a_diff.value || "";
    try {
      const dt = TemporalAPI.PlainDateTime.from(val);
      const dur = TemporalAPI.Duration.from(
        Iso8601_duration.normalizeWeeks(diffVal)
      );
      const result = dt.subtract(dur);
      const newDateTime = new Iso8601_date();
      newDateTime.value = result.toPlainDate().toString();
      return newDateTime;
    } catch (e) {
      throw new Error(`Failed to subtract nominal duration: ${e}`);
    }
  }
  /**
   * Compares this date-time with another for ordering.
   * @param other - The object to compare with
   * @returns true if this date-time is less than the other
   */
  less_than(other) {
    if (!(other instanceof _Iso8601_date_time)) {
      return new Boolean2(false);
    }
    const val = this.value || "";
    const otherVal = other.value || "";
    try {
      const dt1 = TemporalAPI.PlainDateTime.from(val);
      const dt2 = TemporalAPI.PlainDateTime.from(otherVal);
      return new Boolean2(TemporalAPI.PlainDateTime.compare(dt1, dt2) < 0);
    } catch {
      return new Boolean2(val < otherVal);
    }
  }
  /**
   * Value equality: return True if this and other are equal in value.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (!(other instanceof _Iso8601_date_time)) {
      return new Boolean2(false);
    }
    const val = this.value || "";
    const otherVal = other.value || "";
    try {
      const dt1 = TemporalAPI.PlainDateTime.from(val);
      const dt2 = TemporalAPI.PlainDateTime.from(otherVal);
      return new Boolean2(TemporalAPI.PlainDateTime.compare(dt1, dt2) === 0);
    } catch {
      return new Boolean2(val === otherVal);
    }
  }
};
var Iso8601_duration = class _Iso8601_duration extends Iso8601_type {
  static _typeName = "Iso8601_duration";
  static {
    TYPE_REGISTRY.set("ISO8601_DURATION", _Iso8601_duration);
  }
  /**
   * Helper method to convert openEHR duration with weeks to standard ISO 8601.
   * OpenEHR allows weeks to be mixed with other designators, but Temporal API doesn't.
   * This converts weeks to days (1W = 7D).
   * @param value - Duration string that may contain weeks
   * @returns Duration string with weeks converted to days
   */
  static normalizeWeeks(value) {
    const weeksMatch = value.match(/(\d+(?:\.\d+)?)W/);
    if (!weeksMatch)
      return value;
    const weeks = parseFloat(weeksMatch[1]);
    const days = weeks * 7;
    let normalized = value.replace(/\d+(?:\.\d+)?W/, "");
    const daysMatch = normalized.match(/(\d+(?:\.\d+)?)D/);
    if (daysMatch) {
      const existingDays = parseFloat(daysMatch[1]);
      const totalDays = existingDays + days;
      normalized = normalized.replace(/\d+(?:\.\d+)?D/, `${totalDays}D`);
    } else {
      if (normalized.includes("T")) {
        normalized = normalized.replace("T", `${days}DT`);
      } else {
        normalized = normalized.replace(/P(.*)$/, `P$1${days}D`);
      }
    }
    return normalized;
  }
  /**
   * Returns True.
   * @returns Result value
   */
  is_extended() {
    return new Boolean2(true);
  }
  /**
   * Returns False.
   * @returns Result value
   */
  is_partial() {
    return new Boolean2(false);
  }
  /**
   * Number of years in the \`_value_\`, i.e. the number preceding the \`'Y'\` in the \`'YMD'\` part, if one exists.
   * @returns Result value
   */
  years() {
    const val = this.value || "";
    try {
      const dur = TemporalAPI.Duration.from(val);
      return Integer.from(dur.years || 0);
    } catch {
      return Integer.from(0);
    }
  }
  /**
   * Number of months in the \`_value_\`, i.e. the value preceding the \`'M'\` in the \`'YMD'\` part, if one exists.
   * @returns Result value
   */
  months() {
    const val = this.value || "";
    try {
      const dur = TemporalAPI.Duration.from(val);
      return Integer.from(dur.months || 0);
    } catch {
      return Integer.from(0);
    }
  }
  /**
   * Number of days in the \`_value_\`, i.e. the number preceding the \`'D'\` in the \`'YMD'\` part, if one exists.
   * Note: This returns only the D component, not converted weeks.
   * @returns Result value
   */
  days() {
    const val = this.value || "";
    try {
      const normalized = _Iso8601_duration.normalizeWeeks(val);
      const dur = TemporalAPI.Duration.from(normalized);
      return Integer.from(dur.days || 0);
    } catch {
      const daysMatch = val.match(/(\d+(?:\.\d+)?)D/);
      if (daysMatch) {
        return Integer.from(Math.floor(parseFloat(daysMatch[1])));
      }
      return Integer.from(0);
    }
  }
  /**
   * Number of hours in the \`_value_\`, i.e. the number preceding the \`'H'\` in the \`'HMS'\` part, if one exists.
   * @returns Result value
   */
  hours() {
    const val = this.value || "";
    try {
      const dur = TemporalAPI.Duration.from(val);
      return Integer.from(dur.hours || 0);
    } catch {
      return Integer.from(0);
    }
  }
  /**
   * Number of minutes in the \`_value_\`, i.e. the number preceding the \`'M'\` in the \`'HMS'\` part, if one exists.
   * @returns Result value
   */
  minutes() {
    const val = this.value || "";
    try {
      const dur = TemporalAPI.Duration.from(val);
      return Integer.from(dur.minutes || 0);
    } catch {
      return Integer.from(0);
    }
  }
  /**
   * Number of seconds in the \`_value_\`, i.e. the integer number preceding the \`'S'\` in the \`'HMS'\` part, if one exists.
   * @returns Result value
   */
  seconds() {
    const val = this.value || "";
    try {
      const dur = TemporalAPI.Duration.from(val);
      return Integer.from(dur.seconds || 0);
    } catch {
      return Integer.from(0);
    }
  }
  /**
   * Fractional seconds in the \`_value_\`, i.e. the decimal part of the number preceding the \`'S'\` in the \`'HMS'\` part, if one exists.
   * @returns Result value
   */
  fractional_seconds() {
    const val = this.value || "";
    try {
      const dur = TemporalAPI.Duration.from(val);
      return (dur.milliseconds || 0) / 1e3 + (dur.microseconds || 0) / 1e6 + (dur.nanoseconds || 0) / 1e9;
    } catch {
      return 0;
    }
  }
  /**
   * Number of weeks in the \`_value_\`, i.e. the value preceding the \`W\`, if one exists.
   * @returns Result value
   */
  weeks() {
    const val = this.value || "";
    const weeksMatch = val.match(/(\d+(?:\.\d+)?)W/);
    if (weeksMatch) {
      return Integer.from(Math.floor(parseFloat(weeksMatch[1])));
    }
    return Integer.from(0);
  }
  /**
   * True if this time has a decimal part indicated by ',' (comma) rather than '.' (period).
   * @returns Result value
   */
  is_decimal_sign_comma() {
    const val = this.value || "";
    return new Boolean2(val.includes(","));
  }
  /**
   * Total number of seconds equivalent (including fractional) of entire duration. Where non-definite elements such as year and month (i.e. 'Y' and 'M') are included, the corresponding 'average' durations from \`Time_definitions\` are used to compute the result.
   * @returns Result value
   */
  to_seconds() {
    const val = this.value || "";
    try {
      const dur = TemporalAPI.Duration.from(val);
      const totalSeconds = (dur.years || 0) * 31536e3 + (dur.months || 0) * 2592e3 + (dur.weeks || 0) * 604800 + (dur.days || 0) * 86400 + (dur.hours || 0) * 3600 + (dur.minutes || 0) * 60 + (dur.seconds || 0) + (dur.milliseconds || 0) / 1e3 + (dur.microseconds || 0) / 1e6 + (dur.nanoseconds || 0) / 1e9;
      return totalSeconds;
    } catch {
      return 0;
    }
  }
  /**
   * Return the duration string value.
   * @returns Result value
   */
  as_string() {
    const val = this.value || "";
    try {
      const dur = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(val)
      );
      return String2.from(dur.toString());
    } catch {
      return String2.from(val);
    }
  }
  /**
   * Arithmetic addition of a duration to a duration, via conversion to seconds, using \`Time_definitions._Average_days_in_year_\` and \`Time_definitions._Average_days_in_month_\`
   * @param a_val - Parameter
   * @returns Result value
   */
  add(a_val) {
    const val = this.value || "";
    const otherVal = a_val.value || "";
    try {
      const dur1 = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(val)
      );
      const dur2 = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(otherVal)
      );
      const result = dur1.add(dur2);
      const newDuration = new _Iso8601_duration();
      newDuration.value = result.toString();
      return newDuration;
    } catch (e) {
      throw new Error(`Failed to add durations: ${e}`);
    }
  }
  /**
   * Arithmetic subtraction of a duration from a duration, via conversion to seconds, using \`Time_definitions._Average_days_in_year_\` and \`Time_definitions._Average_days_in_month_\`
   * @param a_val - Parameter
   * @returns Result value
   */
  subtract(a_val) {
    const val = this.value || "";
    const otherVal = a_val.value || "";
    try {
      const dur1 = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(val)
      );
      const dur2 = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(otherVal)
      );
      const result = dur1.subtract(dur2);
      const newDuration = new _Iso8601_duration();
      newDuration.value = result.toString();
      return newDuration;
    } catch (e) {
      throw new Error(`Failed to subtract durations: ${e}`);
    }
  }
  /**
   * Arithmetic multiplication a duration by a number.
   * @param a_val - Parameter
   * @returns Result value
   */
  multiply(a_val) {
    const val = this.value || "";
    try {
      const dur = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(val)
      );
      const result = dur.add(dur.negated()).add({
        years: dur.years * a_val,
        months: dur.months * a_val,
        weeks: dur.weeks * a_val,
        days: dur.days * a_val,
        hours: dur.hours * a_val,
        minutes: dur.minutes * a_val,
        seconds: dur.seconds * a_val,
        milliseconds: dur.milliseconds * a_val,
        microseconds: dur.microseconds * a_val,
        nanoseconds: dur.nanoseconds * a_val
      });
      const newDuration = new _Iso8601_duration();
      newDuration.value = result.toString();
      return newDuration;
    } catch (e) {
      throw new Error(`Failed to multiply duration: ${e}`);
    }
  }
  /**
   * Arithmetic division of a duration by a number.
   * @param a_val - Parameter
   * @returns Result value
   */
  divide(a_val) {
    if (a_val === 0) {
      throw new Error("Division by zero");
    }
    const val = this.value || "";
    try {
      const dur = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(val)
      );
      const result = dur.add(dur.negated()).add({
        years: dur.years / a_val,
        months: dur.months / a_val,
        weeks: dur.weeks / a_val,
        days: dur.days / a_val,
        hours: dur.hours / a_val,
        minutes: dur.minutes / a_val,
        seconds: dur.seconds / a_val,
        milliseconds: dur.milliseconds / a_val,
        microseconds: dur.microseconds / a_val,
        nanoseconds: dur.nanoseconds / a_val
      });
      const newDuration = new _Iso8601_duration();
      newDuration.value = result.toString();
      return newDuration;
    } catch (e) {
      throw new Error(`Failed to divide duration: ${e}`);
    }
  }
  /**
   * Generate negative of current duration value.
   * @returns Result value
   */
  negative() {
    const val = this.value || "";
    try {
      const dur = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(val)
      );
      const result = dur.negated();
      const newDuration = new _Iso8601_duration();
      newDuration.value = result.toString();
      return newDuration;
    } catch (e) {
      throw new Error(`Failed to negate duration: ${e}`);
    }
  }
  /**
   * Compares this duration with another for ordering.
   * @param other - The object to compare with
   * @returns true if this duration is less than the other
   */
  less_than(other) {
    if (!(other instanceof _Iso8601_duration)) {
      return new Boolean2(false);
    }
    const val = this.value || "";
    const otherVal = other.value || "";
    try {
      const dur1 = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(val)
      );
      const dur2 = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(otherVal)
      );
      const total1 = dur1.total({ unit: "seconds" });
      const total2 = dur2.total({ unit: "seconds" });
      return new Boolean2(total1 < total2);
    } catch {
      return new Boolean2(val < otherVal);
    }
  }
  /**
   * Value equality: return True if this and other are equal in value.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (!(other instanceof _Iso8601_duration)) {
      return new Boolean2(false);
    }
    const val = this.value || "";
    const otherVal = other.value || "";
    try {
      const dur1 = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(val)
      );
      const dur2 = TemporalAPI.Duration.from(
        _Iso8601_duration.normalizeWeeks(otherVal)
      );
      const total1 = dur1.total({ unit: "seconds" });
      const total2 = dur2.total({ unit: "seconds" });
      return new Boolean2(total1 === total2);
    } catch {
      return new Boolean2(val === otherVal);
    }
  }
};
var Iso8601_time = class _Iso8601_time extends Iso8601_type {
  static _typeName = "Iso8601_time";
  static {
    TYPE_REGISTRY.set("ISO8601_TIME", _Iso8601_time);
  }
  /**
   * Extract the hour part of the date/time as an Integer.
   * @returns Result value
   */
  hour() {
    const val = this.value || "";
    try {
      const time = TemporalAPI.PlainTime.from(val);
      return Integer.from(time.hour);
    } catch {
      const match = val.match(/^(\d{2})/);
      if (match) {
        return Integer.from(parseInt(match[1], 10));
      }
    }
    return Integer.from(0);
  }
  /**
   * Extract the minute part of the time as an Integer, or return 0 if not present.
   * @returns Result value
   */
  minute() {
    const val = this.value || "";
    try {
      const time = TemporalAPI.PlainTime.from(val);
      return Integer.from(time.minute);
    } catch {
    }
    return Integer.from(0);
  }
  /**
   * Extract the integral seconds part of the time (i.e. prior to any decimal sign) as an Integer, or return 0 if not present.
   * @returns Result value
   */
  second() {
    const val = this.value || "";
    try {
      const time = TemporalAPI.PlainTime.from(val);
      return Integer.from(time.second);
    } catch {
    }
    return Integer.from(0);
  }
  /**
   * Extract the fractional seconds part of the time (i.e. following to any decimal sign) as a Real, or return 0.0 if not present.
   * @returns Result value
   */
  fractional_second() {
    const val = this.value || "";
    try {
      const time = TemporalAPI.PlainTime.from(val);
      return time.millisecond / 1e3 + time.microsecond / 1e6 + time.nanosecond / 1e9;
    } catch {
    }
    return 0;
  }
  /**
   * Timezone; may be Void.
   * @returns Result value
   */
  timezone() {
    const val = this.value || "";
    const match = val.match(/(Z|[+-]\d{2}:?\d{2})$/);
    if (match) {
      const tz = new Iso8601_timezone();
      tz.value = match[1];
      return tz;
    }
    throw new Error("No timezone present in time");
  }
  /**
   * Indicates whether minute is unknown. If so, the time is of the form “hh”.
   * @returns Result value
   */
  minute_unknown() {
    const val = this.value || "";
    const hasMinutes = /^\d{2}:?\d{2}/.test(val);
    return new Boolean2(!hasMinutes);
  }
  /**
   * Indicates whether second is unknown. If so and minute is known, the time is of the form \`"hh:mm"\` or \`"hhmm"\`.
   * @returns Result value
   */
  second_unknown() {
    const val = this.value || "";
    const hasSeconds = /^\d{2}:?\d{2}:?\d{2}/.test(val);
    return new Boolean2(!hasSeconds);
  }
  /**
   * True if this time has a decimal part indicated by \`','\` (comma) rather than \`'.'\` (period).
   * @returns Result value
   */
  is_decimal_sign_comma() {
    const val = this.value || "";
    return new Boolean2(val.includes(","));
  }
  /**
   * True if this time is partial, i.e. if seconds or more is missing.
   * @returns Result value
   */
  is_partial() {
    return this.second_unknown();
  }
  /**
   * True if this time uses \`'-'\`, \`':'\` separators.
   * @returns Result value
   */
  is_extended() {
    const val = this.value || "";
    return new Boolean2(val.includes(":"));
  }
  /**
   * True if the \`_fractional_second_\` part is significant (i.e. even if = 0.0).
   * @returns Result value
   */
  has_fractional_second() {
    const val = this.value || "";
    return new Boolean2(/\d{2}[,.]/.test(val));
  }
  /**
   * Return string value in extended format.
   * @returns Result value
   */
  as_string() {
    const val = this.value || "";
    try {
      const time = TemporalAPI.PlainTime.from(val);
      return String2.from(time.toString());
    } catch {
      return String2.from(val);
    }
  }
  /**
   * Arithmetic addition of a duration to a time.
   * @param a_diff - Parameter
   * @returns Result value
   */
  add(a_diff) {
    const val = this.value || "";
    const diffVal = a_diff.value || "";
    try {
      const time = TemporalAPI.PlainTime.from(val);
      const dur = TemporalAPI.Duration.from(
        Iso8601_duration.normalizeWeeks(diffVal)
      );
      const result = time.add(dur);
      const newTime = new _Iso8601_time();
      newTime.value = result.toString();
      return newTime;
    } catch (e) {
      throw new Error(`Failed to add duration to time: ${e}`);
    }
  }
  /**
   * Arithmetic subtraction of a duration from a time.
   * @param a_diff - Parameter
   * @returns Result value
   */
  subtract(a_diff) {
    const val = this.value || "";
    const diffVal = a_diff.value || "";
    try {
      const time = TemporalAPI.PlainTime.from(val);
      const dur = TemporalAPI.Duration.from(
        Iso8601_duration.normalizeWeeks(diffVal)
      );
      const result = time.subtract(dur);
      const newTime = new _Iso8601_time();
      newTime.value = result.toString();
      return newTime;
    } catch (e) {
      throw new Error(`Failed to subtract duration from time: ${e}`);
    }
  }
  /**
   * Difference of two times.
   * @param a_time - Parameter
   * @returns Result value
   */
  diff(a_time) {
    const val = this.value || "";
    const otherVal = a_time.value || "";
    try {
      const time1 = TemporalAPI.PlainTime.from(val);
      const time2 = TemporalAPI.PlainTime.from(otherVal);
      const diff = time1.since(time2);
      const duration = new Iso8601_duration();
      duration.value = diff.toString();
      return duration;
    } catch (e) {
      throw new Error(`Failed to calculate time difference: ${e}`);
    }
  }
  /**
   * Compares this time with another for ordering.
   * @param other - The object to compare with
   * @returns true if this time is less than the other
   */
  less_than(other) {
    if (!(other instanceof _Iso8601_time)) {
      return new Boolean2(false);
    }
    const val = this.value || "";
    const otherVal = other.value || "";
    try {
      const time1 = TemporalAPI.PlainTime.from(val);
      const time2 = TemporalAPI.PlainTime.from(otherVal);
      return new Boolean2(TemporalAPI.PlainTime.compare(time1, time2) < 0);
    } catch {
      return new Boolean2(val < otherVal);
    }
  }
  /**
   * Value equality: return True if this and other are equal in value.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (!(other instanceof _Iso8601_time)) {
      return new Boolean2(false);
    }
    const val = this.value || "";
    const otherVal = other.value || "";
    try {
      const time1 = TemporalAPI.PlainTime.from(val);
      const time2 = TemporalAPI.PlainTime.from(otherVal);
      return new Boolean2(TemporalAPI.PlainTime.compare(time1, time2) === 0);
    } catch {
      return new Boolean2(val === otherVal);
    }
  }
};
var Iso8601_date = class _Iso8601_date extends Iso8601_type {
  static _typeName = "Iso8601_date";
  static {
    TYPE_REGISTRY.set("ISO8601_DATE", _Iso8601_date);
  }
  /**
   * Extract the year part of the date as an Integer.
   *
   * Uses Temporal API for robust ISO 8601 date parsing.
   * @returns Result value
   */
  year() {
    const val = this.value || "";
    try {
      const date = TemporalAPI.PlainDate.from(val);
      return Integer.from(date.year);
    } catch {
      const match = val.match(/^(\d{4})/);
      if (match) {
        return Integer.from(parseInt(match[1], 10));
      }
    }
    return Integer.from(0);
  }
  /**
   * Extract the month part of the date as an Integer, or return 0 if not present.
   *
   * Uses Temporal API for robust ISO 8601 date parsing.
   * @returns Result value
   */
  month() {
    const val = this.value || "";
    try {
      const date = TemporalAPI.PlainDate.from(val);
      return Integer.from(date.month);
    } catch {
      try {
        const ym = TemporalAPI.PlainYearMonth.from(val);
        return Integer.from(ym.month);
      } catch {
      }
    }
    return Integer.from(0);
  }
  /**
   * Extract the day part of the date as an Integer, or return 0 if not present.
   *
   * Uses Temporal API for robust ISO 8601 date parsing.
   * @returns Result value
   */
  day() {
    const val = this.value || "";
    try {
      const date = TemporalAPI.PlainDate.from(val);
      return Integer.from(date.day);
    } catch {
    }
    return Integer.from(0);
  }
  /**
   * Indicates whether month in year is unknown. If so, the date is of the form \`"YYYY"\`.
   * @returns Result value
   */
  month_unknown() {
    return new Boolean2(this.month().value === 0);
  }
  /**
   * Indicates whether day in month is unknown. If so, and month is known, the date is of the form \`"YYYY-MM"\` or \`"YYYYMM"\`.
   * @returns Result value
   */
  day_unknown() {
    return new Boolean2(this.day().value === 0);
  }
  /**
   * True if this date is partial, i.e. if days or more is missing.
   * @returns Result value
   */
  is_partial() {
    return this.day_unknown();
  }
  /**
   * True if this date uses \`'-'\` separators.
   * @returns Result value
   */
  is_extended() {
    const val = this.value || "";
    return new Boolean2(val.includes("-"));
  }
  /**
   * Return string value in extended format.
   *
   * Uses Temporal API to parse and format in extended ISO 8601 format.
   * @returns Result value
   */
  as_string() {
    const val = this.value || "";
    try {
      const date = TemporalAPI.PlainDate.from(val);
      return String2.from(date.toString());
    } catch {
      try {
        const ym = TemporalAPI.PlainYearMonth.from(val);
        return String2.from(ym.toString());
      } catch {
        return String2.from(val);
      }
    }
  }
  /**
   * Arithmetic addition of a duration to a date.
   * @param a_diff - Parameter
   * @returns Result value
   */
  add(a_diff) {
    const val = this.value || "";
    const diffVal = a_diff.value || "";
    try {
      const date = TemporalAPI.PlainDate.from(val);
      const dur = TemporalAPI.Duration.from(
        Iso8601_duration.normalizeWeeks(diffVal)
      );
      const result = date.add(dur);
      const newDate = new _Iso8601_date();
      newDate.value = result.toString();
      return newDate;
    } catch (e) {
      throw new Error(`Failed to add duration to date: ${e}`);
    }
  }
  /**
   * Arithmetic subtraction of a duration from a date.
   * @param a_diff - Parameter
   * @returns Result value
   */
  subtract(a_diff) {
    const val = this.value || "";
    const diffVal = a_diff.value || "";
    try {
      const date = TemporalAPI.PlainDate.from(val);
      const dur = TemporalAPI.Duration.from(
        Iso8601_duration.normalizeWeeks(diffVal)
      );
      const result = date.subtract(dur);
      const newDate = new _Iso8601_date();
      newDate.value = result.toString();
      return newDate;
    } catch (e) {
      throw new Error(`Failed to subtract duration from date: ${e}`);
    }
  }
  /**
   * Difference of two dates.
   * @param a_date - Parameter
   * @returns Result value
   */
  diff(a_date) {
    const val = this.value || "";
    const otherVal = a_date.value || "";
    try {
      const date1 = TemporalAPI.PlainDate.from(val);
      const date2 = TemporalAPI.PlainDate.from(otherVal);
      const diff = date1.since(date2);
      const duration = new Iso8601_duration();
      duration.value = diff.toString();
      return duration;
    } catch (e) {
      throw new Error(`Failed to calculate date difference: ${e}`);
    }
  }
  /**
   * Addition of nominal duration represented by \`_a_diff_\`. For example, a duration of \`'P1Y'\` means advance to the same date next year, with the exception of the date 29 February in a leap year, to which the addition of a nominal year will result in 28 February of the following year. Similarly, \`'P1M'\` is understood here as a nominal month, the addition of which will result in one of:
   *
   * * the same day in the following month, if it exists, or;
   * * one or two days less where the following month is shorter, or;
   * * in the case of adding a month to the date 31 Jan, the result will be 28 Feb in a non-leap year (i.e. three less) and 29 Feb in a leap year (i.e. two less).
   * @param a_diff - Parameter
   * @returns Result value
   */
  add_nominal(a_diff) {
    const val = this.value || "";
    const diffVal = a_diff.value || "";
    try {
      const date = TemporalAPI.PlainDate.from(val);
      const dur = TemporalAPI.Duration.from(
        Iso8601_duration.normalizeWeeks(diffVal)
      );
      const result = date.add(dur, { overflow: "constrain" });
      const newDate = new _Iso8601_date();
      newDate.value = result.toString();
      return newDate;
    } catch (e) {
      throw new Error(`Failed to add nominal duration to date: ${e}`);
    }
  }
  /**
   * Subtraction of nominal duration represented by \`_a_diff_\`. See \`_add_nominal_()\` for semantics.
   * @param a_diff - Parameter
   * @returns Result value
   */
  subtract_nominal(a_diff) {
    const val = this.value || "";
    const diffVal = a_diff.value || "";
    try {
      const date = TemporalAPI.PlainDate.from(val);
      const dur = TemporalAPI.Duration.from(
        Iso8601_duration.normalizeWeeks(diffVal)
      );
      const result = date.subtract(dur, { overflow: "constrain" });
      const newDate = new _Iso8601_date();
      newDate.value = result.toString();
      return newDate;
    } catch (e) {
      throw new Error(`Failed to subtract nominal duration from date: ${e}`);
    }
  }
  /**
   * Compares this date with another for ordering.
   * @param other - The object to compare with
   * @returns true if this date is less than the other
   */
  less_than(other) {
    if (!(other instanceof _Iso8601_date)) {
      return new Boolean2(false);
    }
    const val = this.value || "";
    const otherVal = other.value || "";
    try {
      const date1 = TemporalAPI.PlainDate.from(val);
      const date2 = TemporalAPI.PlainDate.from(otherVal);
      return new Boolean2(TemporalAPI.PlainDate.compare(date1, date2) < 0);
    } catch {
      return new Boolean2(val < otherVal);
    }
  }
  /**
   * Value equality: return True if this and other are equal in value.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (!(other instanceof _Iso8601_date)) {
      return new Boolean2(false);
    }
    const val = this.value || "";
    const otherVal = other.value || "";
    try {
      const date1 = TemporalAPI.PlainDate.from(val);
      const date2 = TemporalAPI.PlainDate.from(otherVal);
      return new Boolean2(TemporalAPI.PlainDate.compare(date1, date2) === 0);
    } catch {
      return new Boolean2(val === otherVal);
    }
  }
};
var Iso8601_timezone = class _Iso8601_timezone extends Iso8601_type {
  static _typeName = "Iso8601_timezone";
  static {
    TYPE_REGISTRY.set("ISO8601_TIMEZONE", _Iso8601_timezone);
  }
  /**
   * Extract the hour part of timezone, as an Integer in the range `00 - 14`.
   * @returns Result value
   */
  hour() {
    const val = this.value || "";
    if (val === "Z")
      return Integer.from(0);
    const match = val.match(/([+-])(\d{2}):?(\d{2})/);
    if (match) {
      return Integer.from(parseInt(match[2], 10));
    }
    return Integer.from(0);
  }
  /**
   * Extract the minute part of timezone, as an Integer, usually either 0 or 30.
   * @returns Result value
   */
  minute() {
    const val = this.value || "";
    if (val === "Z")
      return Integer.from(0);
    const match = val.match(/([+-])(\d{2}):?(\d{2})?/);
    if (match && match[3]) {
      return Integer.from(parseInt(match[3], 10));
    }
    return Integer.from(0);
  }
  /**
   * Direction of timezone expresssed as +1 or -1.
   * @returns Result value
   */
  sign() {
    const val = this.value || "";
    if (val === "Z")
      return Integer.from(1);
    const match = val.match(/([+-])/);
    if (match) {
      return Integer.from(match[1] === "+" ? 1 : -1);
    }
    return Integer.from(1);
  }
  /**
   * Indicates whether minute part known.
   * @returns Result value
   */
  minute_unknown() {
    const val = this.value || "";
    if (val === "Z")
      return new Boolean2(false);
    const match = val.match(/([+-])(\d{2}):?(\d{2})?/);
    return new Boolean2(!match || !match[3]);
  }
  /**
   * True if this time zone is partial, i.e. if minutes is missing.
   * @returns Result value
   */
  is_partial() {
    return this.minute_unknown();
  }
  /**
   * True if this time-zone uses ‘:’ separators.
   * @returns Result value
   */
  is_extended() {
    const val = this.value || "";
    return new Boolean2(val.includes(":"));
  }
  /**
   * True if timezone is UTC, i.e. \`+0000\` or \`Z\`.
   * @returns Result value
   */
  is_gmt() {
    const val = this.value || "";
    if (val === "Z")
      return new Boolean2(true);
    const match = val.match(/([+-])(\d{2}):?(\d{2})?/);
    if (match) {
      const hours = parseInt(match[2], 10);
      const minutes = match[3] ? parseInt(match[3], 10) : 0;
      return new Boolean2(hours === 0 && minutes === 0);
    }
    return new Boolean2(false);
  }
  /**
   * Return timezone string in extended format.
   * @returns Result value
   */
  as_string() {
    const val = this.value || "";
    if (val === "Z")
      return String2.from("Z");
    const match = val.match(/([+-])(\d{2}):?(\d{2})?/);
    if (match) {
      const sign = match[1];
      const hours = match[2];
      const minutes = match[3] || "00";
      return String2.from(`${sign}${hours}:${minutes}`);
    }
    return String2.from(val);
  }
  /**
   * Compares this timezone with another for ordering.
   * Timezones are ordered by their offset from UTC in minutes.
   * @param other - The object to compare with
   * @returns true if this timezone is less than the other
   */
  less_than(other) {
    if (!(other instanceof _Iso8601_timezone)) {
      return new Boolean2(false);
    }
    const thisSign = this.sign().value || 1;
    const thisHour = this.hour().value || 0;
    const thisMinute = this.minute().value || 0;
    const thisOffset = thisSign * (thisHour * 60 + thisMinute);
    const otherSign = other.sign().value || 1;
    const otherHour = other.hour().value || 0;
    const otherMinute = other.minute().value || 0;
    const otherOffset = otherSign * (otherHour * 60 + otherMinute);
    return new Boolean2(thisOffset < otherOffset);
  }
  /**
   * Value equality: return True if this and other are equal in value.
   * @param other - Parameter
   * @returns Result value
   */
  is_equal(other) {
    if (!(other instanceof _Iso8601_timezone)) {
      return new Boolean2(false);
    }
    const thisSign = this.sign().value || 1;
    const thisHour = this.hour().value || 0;
    const thisMinute = this.minute().value || 0;
    const thisOffset = thisSign * (thisHour * 60 + thisMinute);
    const otherSign = other.sign().value || 1;
    const otherHour = other.hour().value || 0;
    const otherMinute = other.minute().value || 0;
    const otherOffset = otherSign * (otherHour * 60 + otherMinute);
    return new Boolean2(thisOffset === otherOffset);
  }
};

// base/base_types/builtins.ts
var GMath = globalThis.Math;

// base/resource/resource.ts
var AUTHORED_RESOURCE = class {
  static _typeName = "AUTHORED_RESOURCE";
  /**
   * Unique identifier of the family of archetypes having the same interface identifier (same major version).
   */
  uid;
  /**
   * Language in which this resource was initially authored. Although there is no language primacy of resources overall, the language of original authoring is required to ensure natural language translations can preserve quality. Language is relevant in both the description and ontology sections.
   */
  original_language;
  /**
   * Description and lifecycle information of the resource.
   */
  description;
  /**
   * Internal storage for is_controlled
   * @protected
   */
  _is_controlled;
  /**
   * True if this resource is under any kind of change control (even file copying), in which case revision history is created.
   */
  get is_controlled() {
    return this._is_controlled?.value;
  }
  /**
   * Gets the Boolean wrapper object for is_controlled.
   * Use this to access Boolean methods.
   */
  get $is_controlled() {
    return this._is_controlled;
  }
  /**
   * Sets is_controlled from either a primitive value or Boolean wrapper.
   */
  set is_controlled(val) {
    if (val === void 0 || val === null) {
      this._is_controlled = void 0;
    } else if (typeof val === "boolean") {
      this._is_controlled = Boolean2.from(val);
    } else {
      this._is_controlled = val;
    }
  }
  /**
   * Annotations on individual items within the resource, keyed by path. The inner table takes the form of a Hash table of String values keyed by String tags.
   */
  annotations;
  /**
   * List of details for each natural translation made of this resource, keyed by language code. For each translation listed here, there must be corresponding sections in all language-dependent parts of the resource. The \`_original_language_\` does not appear in this list.
   */
  translations;
  /**
   * Most recent revision in revision_history if is_controlled else  (uncontrolled) .
   * @returns Result value
   */
  current_revision() {
    if (!this.is_controlled) {
      return String2.from("(uncontrolled)");
    }
    return String2.from("1.0.0");
  }
  /**
   * Total list of languages available in this resource, derived from original_language and translations.
   * @returns Result value
   */
  languages_available() {
    if (this.original_language?.code_string) {
      return String2.from(this.original_language.code_string);
    }
    return String2.from("");
  }
};
var RESOURCE_DESCRIPTION = class {
  static _typeName = "RESOURCE_DESCRIPTION";
  /**
   * Original author of this resource, with all relevant details, including organisation.
   */
  original_author;
  /**
   * Internal storage for original_namespace
   * @protected
   */
  _original_namespace;
  /**
   * Namespace of original author's organisation, in reverse internet form, if applicable.
   */
  get original_namespace() {
    return this._original_namespace?.value;
  }
  /**
   * Gets the String wrapper object for original_namespace.
   * Use this to access String methods.
   */
  get $original_namespace() {
    return this._original_namespace;
  }
  /**
   * Sets original_namespace from either a primitive value or String wrapper.
   */
  set original_namespace(val) {
    if (val === void 0 || val === null) {
      this._original_namespace = void 0;
    } else if (typeof val === "string") {
      this._original_namespace = String2.from(val);
    } else {
      this._original_namespace = val;
    }
  }
  /**
   * Internal storage for original_publisher
   * @protected
   */
  _original_publisher;
  /**
   * Plain text name of organisation that originally published this artefact, if any.
   */
  get original_publisher() {
    return this._original_publisher?.value;
  }
  /**
   * Gets the String wrapper object for original_publisher.
   * Use this to access String methods.
   */
  get $original_publisher() {
    return this._original_publisher;
  }
  /**
   * Sets original_publisher from either a primitive value or String wrapper.
   */
  set original_publisher(val) {
    if (val === void 0 || val === null) {
      this._original_publisher = void 0;
    } else if (typeof val === "string") {
      this._original_publisher = String2.from(val);
    } else {
      this._original_publisher = val;
    }
  }
  /**
   * Other contributors to the resource, each listed in "name <email>"  form.
   */
  other_contributors;
  /**
   * Lifecycle state of the resource, typically using macro-states such as: unmanaged, in_development, release_candidate, published, rejected, deprecated.
   */
  lifecycle_state;
  /**
   * Reference to owning resource.
   */
  parent_resource;
  /**
   * Invariant Original_author_valid: `not original_author.is_empty`.
   */
  Original_author_valid() {
    const author = this.original_author;
    if (author == null)
      return Boolean2.from(false);
    if (typeof author === "object" && typeof author.size === "number") {
      return Boolean2.from(author.size > 0);
    }
    return Boolean2.from(true);
  }
  /**
   * Invariant Lifecycle_state_valid: `not lifecycle_state.is_empty`.
   */
  Lifecycle_state_valid() {
    const state = this.lifecycle_state;
    if (!state)
      return Boolean2.from(false);
    const code = state.code_string ?? "";
    return Boolean2.from(code.length > 0);
  }
  /**
   * Invariant Parent_resource_valid: parent_resource /= Void implies parent_resource.description = self.
   */
  Parent_resource_valid() {
    if (!this.parent_resource)
      return Boolean2.from(true);
    return Boolean2.from(this.parent_resource.description === this);
  }
  /**
   * Internal storage for custodian_namespace
   * @protected
   */
  _custodian_namespace;
  /**
   * Namespace in reverse internet id form, of current custodian organisation.
   */
  get custodian_namespace() {
    return this._custodian_namespace?.value;
  }
  /**
   * Gets the String wrapper object for custodian_namespace.
   * Use this to access String methods.
   */
  get $custodian_namespace() {
    return this._custodian_namespace;
  }
  /**
   * Sets custodian_namespace from either a primitive value or String wrapper.
   */
  set custodian_namespace(val) {
    if (val === void 0 || val === null) {
      this._custodian_namespace = void 0;
    } else if (typeof val === "string") {
      this._custodian_namespace = String2.from(val);
    } else {
      this._custodian_namespace = val;
    }
  }
  /**
   * Internal storage for custodian_organisation
   * @protected
   */
  _custodian_organisation;
  /**
   * Plain text name of current custodian organisation.
   */
  get custodian_organisation() {
    return this._custodian_organisation?.value;
  }
  /**
   * Gets the String wrapper object for custodian_organisation.
   * Use this to access String methods.
   */
  get $custodian_organisation() {
    return this._custodian_organisation;
  }
  /**
   * Sets custodian_organisation from either a primitive value or String wrapper.
   */
  set custodian_organisation(val) {
    if (val === void 0 || val === null) {
      this._custodian_organisation = void 0;
    } else if (typeof val === "string") {
      this._custodian_organisation = String2.from(val);
    } else {
      this._custodian_organisation = val;
    }
  }
  /**
   * Internal storage for copyright
   * @protected
   */
  _copyright;
  /**
   * Optional copyright statement for the resource as a knowledge resource.
   */
  get copyright() {
    return this._copyright?.value;
  }
  /**
   * Gets the String wrapper object for copyright.
   * Use this to access String methods.
   */
  get $copyright() {
    return this._copyright;
  }
  /**
   * Sets copyright from either a primitive value or String wrapper.
   */
  set copyright(val) {
    if (val === void 0 || val === null) {
      this._copyright = void 0;
    } else if (typeof val === "string") {
      this._copyright = String2.from(val);
    } else {
      this._copyright = val;
    }
  }
  /**
   * Internal storage for licence
   * @protected
   */
  _licence;
  /**
   * Licence of current artefact, in format "short licence name <URL of licence>", e.g. "Apache 2.0 License <http://www.apache.org/licenses/LICENSE-2.0.html>"
   */
  get licence() {
    return this._licence?.value;
  }
  /**
   * Gets the String wrapper object for licence.
   * Use this to access String methods.
   */
  get $licence() {
    return this._licence;
  }
  /**
   * Sets licence from either a primitive value or String wrapper.
   */
  set licence(val) {
    if (val === void 0 || val === null) {
      this._licence = void 0;
    } else if (typeof val === "string") {
      this._licence = String2.from(val);
    } else {
      this._licence = val;
    }
  }
  /**
   * List of acknowledgements of other IP directly referenced in this archetype, typically terminology codes, ontology ids etc. Recommended keys are the widely known name or namespace for the IP source, as shown in the following example:
   *
   * ----
   * ip_acknowledgements = <
   *     ["loinc"] = <"This content from LOINC® is copyright © 1995 Regenstrief Institute, Inc. and the LOINC Committee, and available at no cost under the license at http://loinc.org/terms-of-use">
   *     ["snomedct"] = <"Content from SNOMED CT® is copyright © 2007 IHTSDO <ihtsdo.org>">
   * >
   * ----
   */
  ip_acknowledgements;
  /**
   * List of references of material on which this artefact is based, as a keyed list of strings. The keys should be in a standard citation format.
   */
  references;
  /**
   * Internal storage for resource_package_uri
   * @protected
   */
  _resource_package_uri;
  /**
   * URI of package to which this resource belongs.
   */
  get resource_package_uri() {
    return this._resource_package_uri?.value;
  }
  /**
   * Gets the String wrapper object for resource_package_uri.
   * Use this to access String methods.
   */
  get $resource_package_uri() {
    return this._resource_package_uri;
  }
  /**
   * Sets resource_package_uri from either a primitive value or String wrapper.
   */
  set resource_package_uri(val) {
    if (val === void 0 || val === null) {
      this._resource_package_uri = void 0;
    } else if (typeof val === "string") {
      this._resource_package_uri = String2.from(val);
    } else {
      this._resource_package_uri = val;
    }
  }
  /**
   * Details related to conversion process that generated this model from an original, if relevant, as a list of name/value pairs. Typical example with recommended tags:
   *
   * ----
   * conversion_details = <
   *     ["source_model"] = <"CEM model xyz <http://location.in.clinicalelementmodels.com>">
   *     ["tool"] = <"cem2adl v6.3.0">
   *     ["time"] = <"2014-11-03T09:05:00">
   * >
   * ----
   */
  conversion_details;
  /**
   * Additional non-language-sensitive resource meta-data, as a list of name/value pairs.
   */
  other_details;
  /**
   * Details of all parts of resource description that are natural language-dependent, keyed by language code.
   */
  details;
};
var RESOURCE_ANNOTATIONS = class {
  static _typeName = "RESOURCE_ANNOTATIONS";
  /**
   * Documentary annotations in a multi-level keyed structure.
   */
  documentation;
};

// base/_unassigned.ts
var Byte = class _Byte extends Ordered {
  static _typeName = "Byte";
  static {
    TYPE_REGISTRY.set("BYTE", _Byte);
  }
  /**
   * The underlying primitive value.
   */
  value;
  /**
   * Creates a new Byte instance.
   * @param val - The primitive value to wrap
   */
  constructor(val) {
    super();
    if (val !== void 0 && val !== null && (!Number.isInteger(val) || val < 0 || val > 255)) {
      throw new Error(
        `Byte value must be an integer between 0 and 255, got: ${val}`
      );
    }
    this.value = val;
  }
  /**
   * Creates a Byte instance from a primitive value.
   * @param val - The primitive value to wrap
   * @returns A new Byte instance
   */
  static from(val) {
    return new _Byte(val);
  }
  /**
   * Returns True if current Byte is less than other.
   * @param other - Parameter
   * @returns Result value
   */
  less_than(other) {
    if (other instanceof _Byte) {
      const thisVal = this.value || 0;
      const otherVal = other.value || 0;
      return new Boolean2(thisVal < otherVal);
    }
    return new Boolean2(false);
  }
  /**
   * Compares this Byte with another for value equality.
   * @param other - The object to compare with
   * @returns true if the values are equal
   */
  is_equal(other) {
    if (other instanceof _Byte) {
      const thisVal = this.value || 0;
      const otherVal = other.value || 0;
      return new Boolean2(thisVal === otherVal);
    }
    return new Boolean2(false);
  }
};

// am/aom2/constraint_model.ts
var ARCHETYPE_CONSTRAINT = class {
  static _typeName = "ARCHETYPE_CONSTRAINT";
  /**
   * True if constraints represented by this node, ignoring any sub-parts, are narrower or the same as other.
   * Typically used during validation of special-ised archetype nodes.
   * @param other - Parameter
   * @returns Result value
   */
  is_subset_of(_other) {
    return Boolean2.from(false);
  }
  is_valid() {
    return Boolean2.from(true);
  }
  /**
   * Path of this node relative to root of archetype.
   * @returns Result value
   */
  path() {
    throw new Error("Method path not yet implemented.");
  }
  /**
   * True if the relative path a_path exists at this node.
   * @param a_path - Parameter
   * @returns Result value
   */
  has_path(a_path) {
    throw new Error("Method has_path not yet implemented.");
  }
};
var C_OBJECT = class extends ARCHETYPE_CONSTRAINT {
  static _typeName = "C_OBJECT";
  /**
   * Internal storage for rm_type_name
   * @protected
   */
  _rm_type_name;
  /**
   * Reference model type that this node corresponds to.
   */
  get rm_type_name() {
    return this._rm_type_name?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for rm_type_name.
   * Use this to access openehr_base.String methods.
   */
  get $rm_type_name() {
    return this._rm_type_name;
  }
  /**
   * Sets rm_type_name from either a primitive value or openehr_base.String wrapper.
   */
  set rm_type_name(val) {
    if (val === void 0 || val === null) {
      this._rm_type_name = void 0;
    } else if (typeof val === "string") {
      this._rm_type_name = String2.from(val);
    } else {
      this._rm_type_name = val;
    }
  }
  /**
   * Occurrences of this object node in the data, under the owning attribute. Upper limit can only be greater than 1 if owning attribute has a cardinality of more than 1).
   */
  occurrences;
  /**
   * Optional indicator of order of this node with respect to another sibling. Only meaningful in a specialised archetype for a \`C_OBJECT\` within a \`C_ATTRIBUTE\` with \`_is_multiple_ = True\`.
   */
  sibling_order;
  /**
   * Internal storage for node_id
   * @protected
   */
  _node_id;
  /**
   * Semantic identifier of this node, used to dis-tinguish sibling nodes. All nodes must have a node_id; for nodes under a container C_ATTRIBUTE, the id must be an id-code must be defined in the archetype terminolo-gy. For valid structures, all node ids are id-codes.
   * For C_PRIMITIVE_OBJECTs, it will have the special value Primitive_node_id.
   */
  get node_id() {
    return this._node_id?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for node_id.
   * Use this to access openehr_base.String methods.
   */
  get $node_id() {
    return this._node_id;
  }
  /**
   * Sets node_id from either a primitive value or openehr_base.String wrapper.
   */
  set node_id(val) {
    if (val === void 0 || val === null) {
      this._node_id = void 0;
    } else if (typeof val === "string") {
      this._node_id = String2.from(val);
    } else {
      this._node_id = val;
    }
  }
};
var C_ATTRIBUTE = class extends ARCHETYPE_CONSTRAINT {
  static _typeName = "C_ATTRIBUTE";
  /**
   * Internal storage for rm_attribute_name
   * @protected
   */
  _rm_attribute_name;
  /**
   * Reference model attribute within the enclosing type represented by a C_OBJECT.
   */
  get rm_attribute_name() {
    return this._rm_attribute_name?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for rm_attribute_name.
   * Use this to access openehr_base.String methods.
   */
  get $rm_attribute_name() {
    return this._rm_attribute_name;
  }
  /**
   * Sets rm_attribute_name from either a primitive value or openehr_base.String wrapper.
   */
  set rm_attribute_name(val) {
    if (val === void 0 || val === null) {
      this._rm_attribute_name = void 0;
    } else if (typeof val === "string") {
      this._rm_attribute_name = String2.from(val);
    } else {
      this._rm_attribute_name = val;
    }
  }
  /**
   * Constraint on every attribute, regardless of whether it is singular or of a container type, which indicates whether its target object exists or not (i.e. is mandatory or not).
   */
  existence;
  /**
   * Child C_OBJECT nodes. Each such node represents a constraint on the type of this attribute in its reference model. Multiples occur both for multiple items in the case of container attributes, and alternatives in the case of singular attributes.
   */
  children;
  /**
   * True if any value (i.e. instance) of the reference model attribute represented by this C_ATTIRBUTE is allowed.
   * @returns Result value
   */
  any_allowed() {
    throw new Error("Method any_allowed not yet implemented.");
  }
};
var C_DEFINED_OBJECT = class extends C_OBJECT {
  static _typeName = "C_DEFINED_OBJECT";
  /**
   * Value to be assumed if none sent in data.
   */
  assumed_value;
  /**
   * True if a_value is valid with respect to constraint expressed in concrete instance of this type.
   * @param a_value - Parameter
   * @returns Result value
   */
  valid_value(_a_value) {
    return Boolean2.from(true);
  }
  /**
   * Generate a prototype value from this constraint object.
   * @returns Result value
   */
  prototype_value() {
    if (this.assumed_value !== void 0) {
      return this.assumed_value;
    }
    throw new Error("Method prototype_value not yet implemented.");
  }
  /**
   * True if there is an assumed value.
   *
   * @returns Result value
   */
  has_assumed_value() {
    throw new Error("Method has_assumed_value not yet implemented.");
  }
  /**
   * Generate a default value from this constraint object (runtime computation).
   * @returns Result value
   */
  compute_default_value() {
    if (this.assumed_value !== void 0) {
      return this.assumed_value;
    }
    throw new Error("No assumed value for compute_default_value.");
  }
  /**
   * True if any value of the reference model type being constrained is allowed. Redefine in descendants.
   * @returns Result value
   */
  any_allowed() {
    return Boolean2.from(false);
  }
};
var C_COMPLEX_OBJECT_PROXY = class extends C_OBJECT {
  static _typeName = "C_COMPLEX_OBJECT_PROXY";
  /**
   * Internal storage for target_path
   * @protected
   */
  _target_path;
  /**
   * Reference to an object node using archetype path notation.
   */
  get target_path() {
    return this._target_path?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for target_path.
   * Use this to access openehr_base.String methods.
   */
  get $target_path() {
    return this._target_path;
  }
  /**
   * Sets target_path from either a primitive value or openehr_base.String wrapper.
   */
  set target_path(val) {
    if (val === void 0 || val === null) {
      this._target_path = void 0;
    } else if (typeof val === "string") {
      this._target_path = String2.from(val);
    } else {
      this._target_path = val;
    }
  }
  /**
   * True if target occurrences are to be used as the value of occurrences in this object; by the time of runtime use, the target occurrences value has to be set into this object.
   * @returns Result value
   */
  use_target_occurrences() {
    throw new Error("Method use_target_occurrences not yet implemented.");
  }
  /**
   * True if this node occurrences conforms to \`_other.occurrences_\`; \`_other_\` is assumed to be in a flat archetype.
   *
   * If \`_other_\` is a \`C_COMPLEX_OBJECT\`, then always \`True\`, since if occurrences defined on proxy node, it is an override of  the occurrences on the target, and it doesn't have to conform to anything except the containing attribute's cardinality. However, if \`_other_\` is also a \`C_COMPLEX_OBJECT\` then the override is of another use_node, and normal occurrences apply
   *
   * @param other - Parameter
   * @returns Result value
   */
  occurrences_conforms_to(other) {
    throw new Error("Method occurrences_conforms_to not yet implemented.");
  }
};
var C_REFERENCE_OBJECT = class extends C_OBJECT {
  static _typeName = "C_REFERENCE_OBJECT";
};
var ARCHETYPE_SLOT = class extends C_REFERENCE_OBJECT {
  static _typeName = "ARCHETYPE_SLOT";
  /**
   * List of constraints defining other archetypes that could be included at this point.
   */
  includes;
  /**
   * List of constraints defining other archetypes that cannot be included at this point.
   */
  excludes;
};
var C_PRIMITIVE_OBJECT = class extends C_DEFINED_OBJECT {
  static _typeName = "C_PRIMITIVE_OBJECT";
  /**
   * Object actually defining the constraint.
   */
  item;
  /**
   * True if any value of the type being constrained in item is allowed.
   * @returns Result value
   */
  any_allowed() {
    throw new Error("Method any_allowed not yet implemented.");
  }
};
var SIBLING_ORDER = class {
  static _typeName = "SIBLING_ORDER";
  /**
   * Internal storage for is_before
   * @protected
   */
  _is_before;
  /**
   * True if the order relationship is ‘before’, if False, it is ‘after’.
   */
  get is_before() {
    return this._is_before?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for is_before.
   * Use this to access openehr_base.Boolean methods.
   */
  get $is_before() {
    return this._is_before;
  }
  /**
   * Sets is_before from either a primitive value or openehr_base.Boolean wrapper.
   */
  set is_before(val) {
    if (val === void 0 || val === null) {
      this._is_before = void 0;
    } else if (typeof val === "boolean") {
      this._is_before = Boolean2.from(val);
    } else {
      this._is_before = val;
    }
  }
  /**
   * Internal storage for sibling_node_id
   * @protected
   */
  _sibling_node_id;
  /**
   * Node identifier of sibling before or after which this node should come.
   */
  get sibling_node_id() {
    return this._sibling_node_id?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for sibling_node_id.
   * Use this to access openehr_base.String methods.
   */
  get $sibling_node_id() {
    return this._sibling_node_id;
  }
  /**
   * Sets sibling_node_id from either a primitive value or openehr_base.String wrapper.
   */
  set sibling_node_id(val) {
    if (val === void 0 || val === null) {
      this._sibling_node_id = void 0;
    } else if (typeof val === "string") {
      this._sibling_node_id = String2.from(val);
    } else {
      this._sibling_node_id = val;
    }
  }
  /**
   * True if the order relationship is \`_after_\`, computed as the negation of \`_is_before_\`.
   * @returns Result value
   */
  is_after() {
    return Boolean2.from(this.is_before !== true);
  }
};
var C_SECOND_ORDER = class {
  static _typeName = "C_SECOND_ORDER";
  /**
   * Members of this second order constrainer. Normally redefined in descendants.
   */
  members = [];
};
var C_ATTRIBUTE_TUPLE = class extends C_SECOND_ORDER {
  static _typeName = "C_ATTRIBUTE_TUPLE";
  /**
   * Tuple definitions.
   */
  tuples;
  /**
   * List of \`C_ATTRIBUTEs\` forming the definition of the tuple.
   */
  members = [];
  /**
   * True if constraints represented by this node, ignoring any sub-parts, are narrower or the same as other. Typically used during validation of specialised archetype nodes.
   * @param other - Parameter
   * @param rmcc - Parameter
   * @returns Result value
   */
  c_conforms_to(other, rmcc) {
    throw new Error("Method c_conforms_to not yet implemented.");
  }
  /**
   * True if constraints represented by this node contain no further redefinitions with respect to the node other. Typically used to test if an inherited node locally contains any constraints.
   * @param other - Parameter
   * @returns Result value
   */
  c_congruent_to(other) {
    throw new Error("Method c_congruent_to not yet implemented.");
  }
};
var C_PRIMITIVE_TUPLE = class extends C_SECOND_ORDER {
  static _typeName = "C_PRIMITIVE_TUPLE";
  /**
   * Object constraint members of this tuple group.
   */
  members = [];
  /**
   * True if constraints represented by this node, ignoring any sub-parts, are narrower or the same as other. Typically used during validation of specialised archetype nodes.
   * @param other - Parameter
   * @param rmcc - Parameter
   * @returns Result value
   */
  c_conforms_to(other, rmcc) {
    throw new Error("Method c_conforms_to not yet implemented.");
  }
  /**
   * True if constraints represented by this node contain no further redefinitions with respect to the node other. Typically used to test if an inherited node locally contains any constraints.
   * @param other - Parameter
   * @returns Result value
   */
  c_congruent_to(other) {
    throw new Error("Method c_congruent_to not yet implemented.");
  }
};
var C_COMPLEX_OBJECT = class extends C_DEFINED_OBJECT {
  static _typeName = "C_COMPLEX_OBJECT";
  /**
   * List of constraints on attributes of the reference model type represented by this object.
   */
  attributes;
  /**
   * Co-varying attribute constraints (ADL2 tuple syntax).
   */
  attribute_tuples;
  /**
   * True if any value of the reference model type being constrained is allowed.
   * @returns Result value
   */
  any_allowed() {
    throw new Error("Method any_allowed not yet implemented.");
  }
};
var C_ARCHETYPE_ROOT = class extends C_COMPLEX_OBJECT {
  static _typeName = "C_ARCHETYPE_ROOT";
  /**
   * Internal storage for archetype_ref
   * @protected
   */
  _archetype_ref;
  /**
   * Reference to archetype is being used to fill a slot or redefine an external reference. Typically an 'interface' archetype id, i.e. identifier with partial version information.
   */
  get archetype_ref() {
    return this._archetype_ref?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for archetype_ref.
   * Use this to access openehr_base.String methods.
   */
  get $archetype_ref() {
    return this._archetype_ref;
  }
  /**
   * Sets archetype_ref from either a primitive value or openehr_base.String wrapper.
   */
  set archetype_ref(val) {
    if (val === void 0 || val === null) {
      this._archetype_ref = void 0;
    } else if (typeof val === "string") {
      this._archetype_ref = String2.from(val);
    } else {
      this._archetype_ref = val;
    }
  }
};
var ARCHETYPE_ID_CONSTRAINT = class {
  static _typeName = "ARCHETYPE_ID_CONSTRAINT";
  /**
   * Right hand side of the constraint expression, in the form of a \`C_STRING\`, i.e. string value constrainer.
   */
  constraint;
};

// am/aom2/archetype.ts
var ARCHETYPE = class extends AUTHORED_RESOURCE {
  static _typeName = "ARCHETYPE";
  /**
   * Root node of the definition of this archetype.
   */
  definition;
  /**
   * The ontology of the archetype.
   */
  ontology;
  /**
   * Internal storage for adl_version
   * @protected
   */
  _adl_version;
  /**
   * ADL version if archetype was read in from an ADL sharable archetype.
   */
  get adl_version() {
    return this._adl_version?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for adl_version.
   * Use this to access openehr_base.String methods.
   */
  get $adl_version() {
    return this._adl_version;
  }
  /**
   * Sets adl_version from either a primitive value or openehr_base.String wrapper.
   */
  set adl_version(val) {
    if (val === void 0 || val === null) {
      this._adl_version = void 0;
    } else if (typeof val === "string") {
      this._adl_version = String2.from(val);
    } else {
      this._adl_version = val;
    }
  }
  /**
   * Multi-axial identifier of this archetype in archetype space.
   */
  archetype_id;
  /**
   * Archetype OID (HIER_OBJECT_ID). Distinct from AUTHORED_RESOURCE.uid (UUID) in the BASE model.
   */
  archetype_hier_uid;
  /**
   * Internal storage for concept
   * @protected
   */
  _concept;
  /**
   * The normative meaning of the archetype as a whole, expressed as a local archetype code, typically “at0000”.
   */
  get concept() {
    return this._concept?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for concept.
   * Use this to access openehr_base.String methods.
   */
  get $concept() {
    return this._concept;
  }
  /**
   * Sets concept from either a primitive value or openehr_base.String wrapper.
   */
  set concept(val) {
    if (val === void 0 || val === null) {
      this._concept = void 0;
    } else if (typeof val === "string") {
      this._concept = String2.from(val);
    } else {
      this._concept = val;
    }
  }
  /**
   * Identifier of the specialisation parent of this archetype.
   */
  parent_archetype_id;
  /**
   * Invariant statements about this object. Statements are expressed in first order predicate logic, and usually refer to at least two attributes.
   */
  invariants;
  /**
   * The concept name of the archetype in language a_lang; corresponds to the term definition of the concept attribute in the archetype ontology.
   * @param a_lang - Parameter
   * @returns Result value
   */
  concept_name(a_lang) {
    throw new Error("Method concept_name not yet implemented.");
  }
  /**
   * Set of language-independent paths extracted from archetype. Paths obey Xpath-like syntax and are formed from alternations of C_OBJECT.node_id and C_ATTRIBUTE.rm_attribute_name values.
   * @returns Result value
   */
  physical_paths() {
    throw new Error("Method physical_paths not yet implemented.");
  }
  /**
   * Set of language-dependent paths extracted from archetype. Paths obey the same syntax as physical_paths, but with node_ids replaced by their meanings from the ontology.
   * @param lang - Parameter
   * @returns Result value
   */
  logical_paths(lang) {
    throw new Error("Method logical_paths not yet implemented.");
  }
  /**
   * Specialisation depth of this archetype; larger than 0 if this archetype has a parent. Derived from terminology.specialisation_depth.
   * @returns Result value
   */
  specialisation_depth() {
    throw new Error("Method specialisation_depth not yet implemented.");
  }
  /**
   * True if this archetype is a specialisation of another.
   * @returns Result value
   */
  is_specialised() {
    throw new Error("Method is_specialised not yet implemented.");
  }
  /**
   * True if the archetype is valid overall; various tests should be used, including checks on node_ids, internal references, and constraint references.
   * @returns Result value
   */
  is_valid() {
    throw new Error("Method is_valid not yet implemented.");
  }
  /**
   * True if every node_id found on a C_OBJECT node is found in ontology.term_codes.
   * @returns Result value
   */
  node_ids_valid() {
    throw new Error("Method node_ids_valid not yet implemented.");
  }
  /**
   * Version of predecessor archetype of this archetype, if any.
   * @returns Result value
   */
  previous_version() {
    throw new Error("Method previous_version not yet implemented.");
  }
  /**
   * True if every ARCHETYPE_INTERNAL_REF. target_path refers to a legitimate node in the archetype definition.
   * @returns Result value
   */
  internal_references_valid() {
    throw new Error("Method internal_references_valid not yet implemented.");
  }
  /**
   * True if every CONSTRAINT_REF.reference found on a C_OBJECT node in the archetype definition is found in ontology.constraint_codes.
   * @returns Result value
   */
  constraint_references_valid() {
    throw new Error("Method constraint_references_valid not yet implemented.");
  }
  /**
   * The short concept name of the archetype extracted from the archetype_id.
   * @returns Result value
   */
  short_concept_name() {
    throw new Error("Method short_concept_name not yet implemented.");
  }
  version() {
    throw new Error("Method version not yet implemented.");
  }
};
var AUTHORED_ARCHETYPE = class extends ARCHETYPE {
  static _typeName = "AUTHORED_ARCHETYPE";
  /**
   * ADL version if archetype was read in from an ADL sharable archetype.
   */
  get adl_version() {
    return this._adl_version?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for adl_version.
   * Use this to access openehr_base.String methods.
   */
  get $adl_version() {
    return this._adl_version;
  }
  /**
   * Sets adl_version from either a primitive value or openehr_base.String wrapper.
   */
  set adl_version(val) {
    if (val === void 0 || val === null) {
      this._adl_version = void 0;
    } else if (typeof val === "string") {
      this._adl_version = String2.from(val);
    } else {
      this._adl_version = val;
    }
  }
  /**
   * Unique identifier of this archetype artefact instance. A new identifier is assigned every time the content is changed by a tool. Used by tools to distinguish different revisions and/or interim snapshots of the same artefact.
   */
  build_uid;
  /**
   * Internal storage for rm_release
   * @protected
   */
  _rm_release;
  /**
   * Semver.org compatible release of the most recent reference model release on which the archetype in its current version is based. This does not imply conformance only to this release, since an archetype may be valid with respect to multiple releases of a reference model.
   */
  get rm_release() {
    return this._rm_release?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for rm_release.
   * Use this to access openehr_base.String methods.
   */
  get $rm_release() {
    return this._rm_release;
  }
  /**
   * Sets rm_release from either a primitive value or openehr_base.String wrapper.
   */
  set rm_release(val) {
    if (val === void 0 || val === null) {
      this._rm_release = void 0;
    } else if (typeof val === "string") {
      this._rm_release = String2.from(val);
    } else {
      this._rm_release = val;
    }
  }
  /**
   * Internal storage for is_generated
   * @protected
   */
  _is_generated;
  /**
   * If True, indicates that this artefact was machine-generated from some other source, in which case, tools would expect to overwrite this artefact on a new generation. Editing tools should set this value to False when a user starts to manually edit an archetype.
   */
  get is_generated() {
    return this._is_generated?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for is_generated.
   * Use this to access openehr_base.Boolean methods.
   */
  get $is_generated() {
    return this._is_generated;
  }
  /**
   * Sets is_generated from either a primitive value or openehr_base.Boolean wrapper.
   */
  set is_generated(val) {
    if (val === void 0 || val === null) {
      this._is_generated = void 0;
    } else if (typeof val === "boolean") {
      this._is_generated = Boolean2.from(val);
    } else {
      this._is_generated = val;
    }
  }
  other_meta_data;
};
var TEMPLATE = class extends AUTHORED_ARCHETYPE {
  static _typeName = "TEMPLATE";
  /**
   * Overlay archetypes, i.e. partial archetypes that include full definition and terminology, but logically derive all their meta-data from the owning template.
   */
  overlays;
  /**
   * Better / ADL 1.4 template identifier (`ChemoForm-MBA.v8`).
   * Several templates may specialise one `archetype_id`; this id keeps them apart.
   */
  template_id;
};
var OPERATIONAL_TEMPLATE = class extends AUTHORED_ARCHETYPE {
  static _typeName = "OPERATIONAL_TEMPLATE";
  /**
   * Better / ADL 1.4 template identifier copied from the source template during
   * flatten (`ChemoForm-MBA.v8`). Web Template `templateId` and OPT XML
   * `<template_id>` prefer this over `archetype_id` when it is set.
   */
  template_id;
  /**
   * Compendium of flattened terminologies of archetypes  referenced from this template, keyed by archetype identifier. This will almost always be present in a template.
   */
  component_terminologies;
  /**
   * Compendium of flattened terminology extracts (i.e. from external terminologies) from archetypes referenced from this template, keyed by archetype identifier.
   */
  terminology_extracts;
  component_terminology(an_id) {
    throw new Error("Method component_terminology not yet implemented.");
  }
};
var TEMPLATE_OVERLAY = class extends ARCHETYPE {
  static _typeName = "TEMPLATE_OVERLAY";
};

// am/aom2/rm_overlay.ts
var RM_OVERLAY = class {
  static _typeName = "RM_OVERLAY";
  /**
   * Optional structure in which visibility and aliasing of reference model elements can be specified. Key is path to an RM attribute, which is typically formed from a path to an archetyped node concatenated with a further pure RM attribute path; may also refer to a non-archetyped attribute.
   */
  rm_visibility;
};

// lang/beom/core.ts
var EXPR_VALUE = class {
  /**
   * The computed value of this node as a result of the nodes below it, for operator nodes, or else statically set or otherwise derived values.
   * @returns Result value
   */
  value() {
    throw new Error("Method value not yet implemented.");
  }
};
var EXPRESSION = class extends EXPR_VALUE {
  /**
   * The primitive type of this node, which must be determined by redefinitions in concrete classes.
   * @returns Result value
   */
  type() {
    throw new Error("Method type not yet implemented.");
  }
};
var EXPR_LEAF = class extends EXPRESSION {
  /**
   * The reference item from which the value of this node can be computed.
   */
  item;
};
var EXPR_VALUE_REF = class extends EXPR_LEAF {
};

// am/aom2/rules.ts
var EXPR_ARCHETYPE_REF = class extends EXPR_VALUE_REF {
  static _typeName = "EXPR_ARCHETYPE_REF";
  /**
   * Internal storage for path
   * @protected
   */
  _path;
  /**
   * The path to the archetype node.
   */
  get path() {
    return this._path?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for path.
   * Use this to access openehr_base.String methods.
   */
  get $path() {
    return this._path;
  }
  /**
   * Sets path from either a primitive value or openehr_base.String wrapper.
   */
  set path(val) {
    if (val === void 0 || val === null) {
      this._path = void 0;
    } else if (typeof val === "string") {
      this._path = String2.from(val);
    } else {
      this._path = val;
    }
  }
};

// am/_unassigned.ts
var C_PRIMITIVE = class {
  static _typeName = "C_PRIMITIVE";
  /**
   * Value to be assumed if none sent in data.
   */
  assumed_value;
  /**
   * Generate a default value from this constraint object.
   * @returns Result value
   */
  compute_default_value() {
    if (this.assumed_value !== void 0) {
      return this.assumed_value;
    }
    throw new Error("No assumed value for compute_default_value.");
  }
  has_assumed_value() {
    return Boolean2.from(this.assumed_value !== void 0);
  }
  valid_value(_a_value) {
    return Boolean2.from(true);
  }
};
var EXPR_ITEM = class {
  static _typeName = "EXPR_ITEM";
  /**
   * Internal storage for type
   * @protected
   */
  _type;
  /**
   * Type name of this item in the mathematical sense. For leaf nodes, must be the name of a primitive type, or else a reference model type. The type for any relational or boolean operator will be “Boolean”, while the type for any arithmetic operator, will be “Real” or “Integer”.
   */
  get type() {
    return this._type?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for type.
   * Use this to access openehr_base.String methods.
   */
  get $type() {
    return this._type;
  }
  /**
   * Sets type from either a primitive value or openehr_base.String wrapper.
   */
  set type(val) {
    if (val === void 0 || val === null) {
      this._type = void 0;
    } else if (typeof val === "string") {
      this._type = String2.from(val);
    } else {
      this._type = val;
    }
  }
};
var C_DOMAIN_TYPE = class extends C_DEFINED_OBJECT {
  static _typeName = "C_DOMAIN_TYPE";
  /**
   * Standard (i.e. C_OBJECT) form of constraint.
   * @returns Result value
   */
  standard_equivalent() {
    return new C_COMPLEX_OBJECT();
  }
};
var C_ORDINAL = class extends C_DOMAIN_TYPE {
  static _typeName = "C_ORDINAL";
  /**
   * Value set of allowed Ordinals in the constraint.
   */
  list;
};
var C_SCALE = class extends C_DOMAIN_TYPE {
  static _typeName = "C_SCALE";
  /**
   * Value set of allowed scale values in the constraint.
   */
  list;
};
var C_CODED_TEXT = class extends C_DOMAIN_TYPE {
  static _typeName = "C_CODED_TEXT";
  /**
   * Internal storage for terminology
   * @protected
   */
  _terminology;
  /**
   * Terminology identifier.
   */
  get terminology() {
    return this._terminology?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for terminology.
   * Use this to access openehr_base.String methods.
   */
  get $terminology() {
    return this._terminology;
  }
  /**
   * Sets terminology from either a primitive value or openehr_base.String wrapper.
   */
  set terminology(val) {
    if (val === void 0 || val === null) {
      this._terminology = void 0;
    } else if (typeof val === "string") {
      this._terminology = String2.from(val);
    } else {
      this._terminology = val;
    }
  }
  /**
   * Optional list of codes from the terminology. No list means any code from the terminology is allowed.
   */
  code_list;
  /**
   * Internal storage for reference
   * @protected
   */
  _reference;
  get reference() {
    return this._reference?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for reference.
   * Use this to access openehr_base.String methods.
   */
  get $reference() {
    return this._reference;
  }
  /**
   * Sets reference from either a primitive value or openehr_base.String wrapper.
   */
  set reference(val) {
    if (val === void 0 || val === null) {
      this._reference = void 0;
    } else if (typeof val === "string") {
      this._reference = String2.from(val);
    } else {
      this._reference = val;
    }
  }
};
var C_QUANTITY = class extends C_DOMAIN_TYPE {
  static _typeName = "C_QUANTITY";
  /**
   * Internal storage for property
   * @protected
   */
  _property;
  /**
   * Name of physical property for Quantities being constrained.
   */
  get property() {
    return this._property?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for property.
   * Use this to access openehr_base.String methods.
   */
  get $property() {
    return this._property;
  }
  /**
   * Sets property from either a primitive value or openehr_base.String wrapper.
   */
  set property(val) {
    if (val === void 0 || val === null) {
      this._property = void 0;
    } else if (typeof val === "string") {
      this._property = String2.from(val);
    } else {
      this._property = val;
    }
  }
  /**
   * Value set of allowed individual Quantity item constraints in this Quantity constraint.
   */
  list;
};
var C_QUANTITY_ITEM = class {
  static _typeName = "C_QUANTITY_ITEM";
  /**
   * Quantity magnitude constraint.
   */
  magnitude;
  /**
   * Internal storage for units
   * @protected
   */
  _units;
  /**
   * Optional units constraint.
   */
  get units() {
    return this._units?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for units.
   * Use this to access openehr_base.String methods.
   */
  get $units() {
    return this._units;
  }
  /**
   * Sets units from either a primitive value or openehr_base.String wrapper.
   */
  set units(val) {
    if (val === void 0 || val === null) {
      this._units = void 0;
    } else if (typeof val === "string") {
      this._units = String2.from(val);
    } else {
      this._units = val;
    }
  }
};
var ORDINAL = class {
  static _typeName = "ORDINAL";
  /**
   * Terminology code providing the Ordinal's symbol.
   */
  symbol;
  /**
   * Internal storage for value
   * @protected
   */
  _value;
  /**
   * Ordinal value.
   */
  get value() {
    return this._value?.value;
  }
  /**
   * Gets the openehr_base.Integer wrapper object for value.
   * Use this to access openehr_base.Integer methods.
   */
  get $value() {
    return this._value;
  }
  /**
   * Sets value from either a primitive value or openehr_base.Integer wrapper.
   */
  set value(val) {
    if (val === void 0 || val === null) {
      this._value = void 0;
    } else if (typeof val === "number") {
      this._value = Integer.from(val);
    } else {
      this._value = val;
    }
  }
};
var ASSERTION = class {
  static _typeName = "ASSERTION";
  /**
   * Internal storage for tag
   * @protected
   */
  _tag;
  /**
   * Expression tag, used for differentiating multiple assertions.
   */
  get tag() {
    return this._tag?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for tag.
   * Use this to access openehr_base.String methods.
   */
  get $tag() {
    return this._tag;
  }
  /**
   * Sets tag from either a primitive value or openehr_base.String wrapper.
   */
  set tag(val) {
    if (val === void 0 || val === null) {
      this._tag = void 0;
    } else if (typeof val === "string") {
      this._tag = String2.from(val);
    } else {
      this._tag = val;
    }
  }
  /**
   * Internal storage for string_expression
   * @protected
   */
  _string_expression;
  /**
   * String form of expression, in case an expression evaluator taking String expressions is used for evaluation.
   */
  get string_expression() {
    return this._string_expression?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for string_expression.
   * Use this to access openehr_base.String methods.
   */
  get $string_expression() {
    return this._string_expression;
  }
  /**
   * Sets string_expression from either a primitive value or openehr_base.String wrapper.
   */
  set string_expression(val) {
    if (val === void 0 || val === null) {
      this._string_expression = void 0;
    } else if (typeof val === "string") {
      this._string_expression = String2.from(val);
    } else {
      this._string_expression = val;
    }
  }
  /**
   * Root of expression tree.
   */
  expression;
  /**
   * Definitions of variables used in the assertion expression.
   */
  variables;
};
var ASSERTION_VARIABLE = class {
  static _typeName = "ASSERTION_VARIABLE";
  /**
   * Internal storage for name
   * @protected
   */
  _name;
  /**
   * Name of variable.
   */
  get name() {
    return this._name?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for name.
   * Use this to access openehr_base.String methods.
   */
  get $name() {
    return this._name;
  }
  /**
   * Sets name from either a primitive value or openehr_base.String wrapper.
   */
  set name(val) {
    if (val === void 0 || val === null) {
      this._name = void 0;
    } else if (typeof val === "string") {
      this._name = String2.from(val);
    } else {
      this._name = val;
    }
  }
  /**
   * Internal storage for definition
   * @protected
   */
  _definition;
  /**
   * Formal definition of the variable.
   */
  get definition() {
    return this._definition?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for definition.
   * Use this to access openehr_base.String methods.
   */
  get $definition() {
    return this._definition;
  }
  /**
   * Sets definition from either a primitive value or openehr_base.String wrapper.
   */
  set definition(val) {
    if (val === void 0 || val === null) {
      this._definition = void 0;
    } else if (typeof val === "string") {
      this._definition = String2.from(val);
    } else {
      this._definition = val;
    }
  }
};
var EXPR_OPERATOR = class extends EXPR_ITEM {
  static _typeName = "EXPR_OPERATOR";
  /**
   * Internal storage for precedence_overridden
   * @protected
   */
  _precedence_overridden;
  /**
   * True if the natural precedence of operators is overridden in the expression represented by this node of the expression tree. If True, parentheses should be introduced around the totality of the syntax expression corresponding to this operator node and its operands.
   */
  get precedence_overridden() {
    return this._precedence_overridden?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for precedence_overridden.
   * Use this to access openehr_base.Boolean methods.
   */
  get $precedence_overridden() {
    return this._precedence_overridden;
  }
  /**
   * Sets precedence_overridden from either a primitive value or openehr_base.Boolean wrapper.
   */
  set precedence_overridden(val) {
    if (val === void 0 || val === null) {
      this._precedence_overridden = void 0;
    } else if (typeof val === "boolean") {
      this._precedence_overridden = Boolean2.from(val);
    } else {
      this._precedence_overridden = val;
    }
  }
  /**
   * Code of operator.
   */
  operator;
};
var EXPR_UNARY_OPERATOR = class extends EXPR_OPERATOR {
  static _typeName = "EXPR_UNARY_OPERATOR";
  /**
   * Operand node.
   */
  operand;
};
var EXPR_BINARY_OPERATOR = class extends EXPR_OPERATOR {
  static _typeName = "EXPR_BINARY_OPERATOR";
  /**
   * Left operand node.
   */
  left_operand;
  /**
   * Right operand node.
   */
  right_operand;
};
var OPERATOR_KIND = class extends String2 {
  static _typeName = "OPERATOR_KIND";
};
var CARDINALITY = class {
  static _typeName = "CARDINALITY";
  /**
   * The interval of this cardinality.
   */
  interval;
  /**
   * Internal storage for is_ordered
   * @protected
   */
  _is_ordered;
  /**
   * True if the members of the container attribute to which this cardinality refers are ordered.
   */
  get is_ordered() {
    return this._is_ordered?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for is_ordered.
   * Use this to access openehr_base.Boolean methods.
   */
  get $is_ordered() {
    return this._is_ordered;
  }
  /**
   * Sets is_ordered from either a primitive value or openehr_base.Boolean wrapper.
   */
  set is_ordered(val) {
    if (val === void 0 || val === null) {
      this._is_ordered = void 0;
    } else if (typeof val === "boolean") {
      this._is_ordered = Boolean2.from(val);
    } else {
      this._is_ordered = val;
    }
  }
  /**
   * Internal storage for is_unique
   * @protected
   */
  _is_unique;
  /**
   * True if the members of the container attribute to which this cardinality refers are unique.
   */
  get is_unique() {
    return this._is_unique?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for is_unique.
   * Use this to access openehr_base.Boolean methods.
   */
  get $is_unique() {
    return this._is_unique;
  }
  /**
   * Sets is_unique from either a primitive value or openehr_base.Boolean wrapper.
   */
  set is_unique(val) {
    if (val === void 0 || val === null) {
      this._is_unique = void 0;
    } else if (typeof val === "boolean") {
      this._is_unique = Boolean2.from(val);
    } else {
      this._is_unique = val;
    }
  }
  /**
   * True if the semantics of this cardinality represent a bag, i.e. unordered, non-unique membership.
   * @returns Result value
   */
  is_bag() {
    throw new Error("Method is_bag not yet implemented.");
  }
  /**
   * True if the semantics of this cardinality represent a list, i.e. ordered, non-unique membership.
   * @returns Result value
   */
  is_list() {
    throw new Error("Method is_list not yet implemented.");
  }
  /**
   * True if the semantics of this cardinality represent a bag, i.e. unordered, non-unique membership.
   * @returns Result value
   */
  is_set() {
    throw new Error("Method is_set not yet implemented.");
  }
};
var C_SINGLE_ATTRIBUTE = class extends C_ATTRIBUTE {
  static _typeName = "C_SINGLE_ATTRIBUTE";
  /**
   * List of alternative constraints for the single child of this attribute within the data.
   * @returns Result value
   */
  alternatives() {
    throw new Error("Method alternatives not yet implemented.");
  }
};
var C_MULTIPLE_ATTRIBUTE = class extends C_ATTRIBUTE {
  static _typeName = "C_MULTIPLE_ATTRIBUTE";
  /**
   * Cardinality of this attribute constraint, if it constraints a container attribute.
   */
  cardinality;
  /**
   * List of constraints representing members of the container value of this attribute within the data. Semantics of the uniqueness and ordering of items in the container are given by the cardinality.
   * @returns Result value
   */
  members() {
    throw new Error("Method members not yet implemented.");
  }
};
var ARCHETYPE_ONTOLOGY = class {
  static _typeName = "ARCHETYPE_ONTOLOGY";
  /**
   * Directory of term definitions as a two-level table. The outer hash keys
   * are language codes, e.g. `"en"`, while the inner hash keys are term codes,
   * e.g. `"at0004"`, mapping to term attribute records (text, description, …).
   */
  term_definitions;
  /**
   * Directory of bindings to external terminology codes, keyed by terminology
   * id then term code.
   */
  term_bindings;
  /**
   * Directory of constraint bindings, keyed by terminology id then constraint
   * code.
   */
  constraint_bindings;
  /**
   * Directory of locally defined value sets, keyed by value-set (ac) code.
   */
  value_sets;
  /**
   * List of all term codes in the ontology. Most of these correspond to “at” codes in an ADL archetype, which are the node_ids on C_OBJECT descendants. There may be an extra one, if a different term is used as the overall archetype concept from that used as the node_id of the outermost C_OBJECT in the definition part.
   */
  term_codes;
  /**
   * List of all term codes in the ontology. These correspond to the “ac” codes in an ADL archetype, or equivalently, the CONSTRAINT_REF.reference values in the archetype definition.
   */
  constraint_codes;
  /**
   * Archetype which owns this terminology.
   */
  parent_archetype;
  /**
   * List of terminologies to which term or constraint bindings exist in this terminology.
   */
  terminologies_available;
  /**
   * Internal storage for specialisation_depth
   * @protected
   */
  _specialisation_depth;
  /**
   * Specialisation depth of this archetype. Unspecialised archetypes have depth 0, with each additional level of specialisation adding 1 to the specialisation_depth.
   */
  get specialisation_depth() {
    return this._specialisation_depth?.value;
  }
  /**
   * Gets the openehr_base.Integer wrapper object for specialisation_depth.
   * Use this to access openehr_base.Integer methods.
   */
  get $specialisation_depth() {
    return this._specialisation_depth;
  }
  /**
   * Sets specialisation_depth from either a primitive value or openehr_base.Integer wrapper.
   */
  set specialisation_depth(val) {
    if (val === void 0 || val === null) {
      this._specialisation_depth = void 0;
    } else if (typeof val === "number") {
      this._specialisation_depth = Integer.from(val);
    } else {
      this._specialisation_depth = val;
    }
  }
  term_attribute_names;
  /**
   * True if terminology ‘a_terminology’ is present in archetype ontology.
   * @param a_lang - Parameter
   * @returns Result value
   */
  has_language(a_lang) {
    throw new Error("Method has_language not yet implemented.");
  }
  /**
   * True if terminology \`a_terminology' is present in archetype ontology.
   * @param a_terminology_id - Parameter
   * @returns Result value
   */
  has_terminology(a_terminology_id) {
    throw new Error("Method has_terminology not yet implemented.");
  }
  /**
   * True if term_codes has a_code.
   * @param a_code - Parameter
   * @returns Result value
   */
  has_term_code(a_code) {
    throw new Error("Method has_term_code not yet implemented.");
  }
  /**
   * True if constraint_codes has a_code.
   * @param a_code - Parameter
   * @returns Result value
   */
  has_constraint_code(a_code) {
    throw new Error("Method has_constraint_code not yet implemented.");
  }
  /**
   * Term definition for a code, in a specified language.
   * @param a_lang - Parameter
   * @param a_code - Parameter
   * @returns Result value
   */
  term_definition(a_lang, a_code) {
    throw new Error("Method term_definition not yet implemented.");
  }
  /**
   * Constraint definition for a code, in a specified language.
   * @param a_code - Parameter
   * @param a_lang - Parameter
   * @returns Result value
   */
  constraint_definition(a_code, a_lang) {
    throw new Error("Method constraint_definition not yet implemented.");
  }
  /**
   * Binding of constraint corresponding to a_code in target external terminology a_terminology_id, as a string, which is usually a formal query expression.
   * @param a_terminology - Parameter
   * @param a_code - Parameter
   * @returns Result value
   */
  term_binding(a_terminology, a_code) {
    throw new Error("Method term_binding not yet implemented.");
  }
  /**
   * Binding of constraint corresponding to a_code in target external terminology a_terminology_id, as a string, which is usually a formal query expression.
   * @param a_terminology_id - Parameter
   * @param a_code - Parameter
   * @returns Result value
   */
  constraint_binding(a_terminology_id, a_code) {
    throw new Error("Method constraint_binding not yet implemented.");
  }
};

// am/aom2/constraint_model/primitive.ts
var C_BOOLEAN = class extends C_PRIMITIVE {
  static _typeName = "C_BOOLEAN";
  /**
   * Internal storage for true_valid
   * @protected
   */
  _true_valid;
  /**
   * True if the value True is allowed.
   */
  get true_valid() {
    return this._true_valid?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for true_valid.
   * Use this to access openehr_base.Boolean methods.
   */
  get $true_valid() {
    return this._true_valid;
  }
  /**
   * Sets true_valid from either a primitive value or openehr_base.Boolean wrapper.
   */
  set true_valid(val) {
    if (val === void 0 || val === null) {
      this._true_valid = void 0;
    } else if (typeof val === "boolean") {
      this._true_valid = Boolean2.from(val);
    } else {
      this._true_valid = val;
    }
  }
  /**
   * Internal storage for false_valid
   * @protected
   */
  _false_valid;
  /**
   * True if the value False is allowed.
   */
  get false_valid() {
    return this._false_valid?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for false_valid.
   * Use this to access openehr_base.Boolean methods.
   */
  get $false_valid() {
    return this._false_valid;
  }
  /**
   * Sets false_valid from either a primitive value or openehr_base.Boolean wrapper.
   */
  set false_valid(val) {
    if (val === void 0 || val === null) {
      this._false_valid = void 0;
    } else if (typeof val === "boolean") {
      this._false_valid = Boolean2.from(val);
    } else {
      this._false_valid = val;
    }
  }
  /**
   * The value to assume if this item is not included in data, due to being part of an optional structure.
   */
  assumed_value = void 0;
};
var C_STRING = class extends C_PRIMITIVE {
  static _typeName = "C_STRING";
  /**
   * Internal storage for pattern
   * @protected
   */
  _pattern;
  /**
   * Regular expression pattern for proposed instances of String to match.
   */
  get pattern() {
    return this._pattern?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for pattern.
   * Use this to access openehr_base.String methods.
   */
  get $pattern() {
    return this._pattern;
  }
  /**
   * Sets pattern from either a primitive value or openehr_base.String wrapper.
   */
  set pattern(val) {
    if (val === void 0 || val === null) {
      this._pattern = void 0;
    } else if (typeof val === "string") {
      this._pattern = String2.from(val);
    } else {
      this._pattern = val;
    }
  }
  /**
   * Set of Strings specifying constraint.
   */
  list;
  /**
   * Internal storage for list_open
   * @protected
   */
  _list_open;
  /**
   * True if the list is being used to specify the constraint but is not considered exhaustive.
   */
  get list_open() {
    return this._list_open?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for list_open.
   * Use this to access openehr_base.Boolean methods.
   */
  get $list_open() {
    return this._list_open;
  }
  /**
   * Sets list_open from either a primitive value or openehr_base.Boolean wrapper.
   */
  set list_open(val) {
    if (val === void 0 || val === null) {
      this._list_open = void 0;
    } else if (typeof val === "boolean") {
      this._list_open = Boolean2.from(val);
    } else {
      this._list_open = val;
    }
  }
  /**
   * The value to assume if this item is not included in data, due to being part of an optional structure.
   */
  assumed_value = void 0;
  /**
   * True if a_value is valid with respect to constraint expressed in concrete instance of this type.
   * @param a_value - Parameter
   * @returns Result value
   */
  valid_value(a_value) {
    throw new Error("Method valid_value not yet implemented.");
  }
};
var C_INTEGER = class extends C_PRIMITIVE {
  static _typeName = "C_INTEGER";
  /**
   * Set of Integers specifying constraint.
   */
  list;
  /**
   * Range of Integers specifying constraint.
   */
  range;
  /**
   * The value to assume if this item is not included in data, due to being part of an optional structure.
   */
  assumed_value = void 0;
};
var C_REAL = class extends C_PRIMITIVE {
  static _typeName = "C_REAL";
  /**
   * Set of Reals specifying constraint.
   */
  list;
  /**
   * Range of Real specifying constraint.
   */
  range;
  /**
   * The value to assume if this item is not included in data, due to being part of an optional structure.
   */
  assumed_value = void 0;
};
var C_TERMINOLOGY_CODE = class extends C_PRIMITIVE_OBJECT {
  static _typeName = "C_TERMINOLOGY_CODE";
  /**
   * Internal storage for constraint
   * @protected
   */
  _constraint;
  /**
   * Type of individual constraint - a single string that can either be a local at-code, or a local ac-code signifying a locally defined value set. If an ac-code, assumed_value may contain an at-code from the value set of the ac-code.
   *
   * Use an empty string for no constraint.
   */
  get constraint() {
    return this._constraint?.value;
  }
  /**
   * Gets the openehr_base.String wrapper object for constraint.
   * Use this to access openehr_base.String methods.
   */
  get $constraint() {
    return this._constraint;
  }
  /**
   * Sets constraint from either a primitive value or openehr_base.String wrapper.
   */
  set constraint(val) {
    if (val === void 0 || val === null) {
      this._constraint = void 0;
    } else if (typeof val === "string") {
      this._constraint = String2.from(val);
    } else {
      this._constraint = val;
    }
  }
  /**
   * Assumed Terminology code value.
   */
  assumed_value = void 0;
  default_value;
  /**
   * Constraint status of this terminology constraint. If Void, the meaning is as follows:
   *
   * * in a top-level  archetype, equivalent to \`required\`;
   * * in a specialised (source) archetype, the meaning is to inherit the value from the corresponding node in the parent.
   *
   * In the case of a specialised archetype generated by flattening, the value of this field will be:
   *
   * * Void if it was Void in the parent;
   * * otherwise, it will carry the same value as in the parent.
   */
  constraint_status;
  /**
   * True if \`_constraint_status_\` is defined and equals \`required\` OR if Void. I.e. in archetypes where \`C_TERMINOLOGY_CODE\` instances have no \`_constraint_status_\`, the \`required\` status is assumed, which applies to all legacy archetypes.
   * @returns Result value
   */
  constraint_required() {
    throw new Error("Method constraint_required not yet implemented.");
  }
  /**
   * Return the effective integer value of the \`_constraint_status_\` field if it exists. If it is null, return 0, i.e. \`required\`.
   *
   * NOTE: the above logic applies to any \`C_TERMINOLOGY_NODE\` instance in a specialised archetype that redefines another such instance in the flat parent. I.e. no stated \`_constraint_status_\` means \`required\`.
   * @returns Result value
   */
  effective_constraint_status() {
    throw new Error("Method effective_constraint_status not yet implemented.");
  }
  /**
   * Effective set of at-code values corresponding to an ac-code for a locally defined value set. Not defined for ac-codes that have no local value set.
   * @returns Result value
   */
  value_set_expanded() {
    throw new Error("Method value_set_expanded not yet implemented.");
  }
  /**
   * For locally defined value sets within individual code bindings: return the term URI(s) substituted from bindings for local at-codes in \`_value_set_expanded_\`.
   * @returns Result value
   */
  value_set_substituted() {
    throw new Error("Method value_set_substituted not yet implemented.");
  }
  /**
   * For locally defined value sets within individual code bindings: final set of external codes to which value set is resolved.
   * @returns Result value
   */
  value_set_resolved() {
    throw new Error("Method value_set_resolved not yet implemented.");
  }
  /**
   * True if a \`_value_\` is valid with respect to constraint expressed in concrete instance of this type.
   * @param a_value - Parameter
   * @returns Result value
   */
  valid_value(a_value) {
    throw new Error("Method valid_value not yet implemented.");
  }
  /**
   * A generated prototype value from this constraint object.
   * @returns Result value
   */
  prototype_value() {
    throw new Error("Method prototype_value not yet implemented.");
  }
  /**
   * True if \`_constraint_\` is empty.
   * @returns Result value
   */
  any_allowed() {
    throw new Error("Method any_allowed not yet implemented.");
  }
  /**
   * True if \`_other.any_allowed_\` or else every constraint in the \`_constraint_\` list exists in the \`_other.constraint_\`, and \`_effective_constraint_status()_\` is <= \`_other.effective_constraint_status()_\`.
   * @param other - Parameter
   * @returns Result value
   */
  c_value_conforms_to(other) {
    throw new Error("Method c_value_conforms_to not yet implemented.");
  }
  /**
   * True if \`_constraint_\` and \`_other.constraint_\` are both value-set ids, and expand to identical value sets, or else are identical value codes; and \`_effective_constraint_status()_\` = \`_other.effective_constraint_status()_\`.
   * @param other - Parameter
   * @returns Result value
   */
  c_value_congruent_to(other) {
    throw new Error("Method c_value_congruent_to not yet implemented.");
  }
};
var C_TIME = class extends C_PRIMITIVE {
  static _typeName = "C_TIME";
  /**
   * Validity of minute in constrained time.
   */
  minute_validity;
  /**
   * Validity of second in constrained time.
   */
  second_validity;
  /**
   * Validity of millisecond in constrained time.
   */
  millisecond_validity;
  /**
   * Validity of timezone in constrained date.
   */
  timezone_validity;
  /**
   * Interval of Times specifying constraint.
   */
  range;
  /**
   * The value to assume if this item is not included in data, due to being part of an optional structure.
   */
  assumed_value = void 0;
  /**
   * True if validity is in the form of a range; useful for developers to check which kind of constraint has been set.
   * @returns Result value
   */
  validity_is_range() {
    throw new Error("Method validity_is_range not yet implemented.");
  }
};
var C_DATE = class extends C_PRIMITIVE {
  static _typeName = "C_DATE";
  /**
   * Validity of day in constrained date.
   */
  day_validity;
  /**
   * Validity of month in constrained date.
   */
  month_validity;
  /**
   * Validity of timezone in constrained date.
   */
  timezone_validity;
  /**
   * Interval of Dates specifying constraint.
   */
  range;
  /**
   * The value to assume if this item is not included in data, due to being part of an optional structure.
   */
  assumed_value = void 0;
};
var C_DATE_TIME = class extends C_PRIMITIVE {
  static _typeName = "C_DATE_TIME";
  /**
   * Validity of month in constrained date.
   */
  month_validity;
  /**
   * Validity of day in constrained date.
   */
  day_validity;
  /**
   * Validity of hour in constrained time.
   */
  hour_validity;
  /**
   * Validity of minute in constrained time.
   */
  minute_validity;
  /**
   * Validity of second in constrained time.
   */
  second_validity;
  /**
   * Validity of millisecond in constrained time.
   */
  millisecond_valdity;
  /**
   * Validity of timezone in constrained date.
   */
  timezone_valdity;
  /**
   * Range of Date_times specifying constraint.
   */
  range;
  /**
   * The value to assume if this item is not included in data, due to being part of an optional structure.
   */
  assumed_value = void 0;
  /**
   * True if validity is in the form of a range; useful for developers to check which kind of constraint has been set.
   * @returns Result value
   */
  validity_is_range() {
    throw new Error("Method validity_is_range not yet implemented.");
  }
};
var C_DURATION = class extends C_PRIMITIVE {
  static _typeName = "C_DURATION";
  /**
   * Internal storage for years_allowed
   * @protected
   */
  _years_allowed;
  get years_allowed() {
    return this._years_allowed?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for years_allowed.
   * Use this to access openehr_base.Boolean methods.
   */
  get $years_allowed() {
    return this._years_allowed;
  }
  /**
   * Sets years_allowed from either a primitive value or openehr_base.Boolean wrapper.
   */
  set years_allowed(val) {
    if (val === void 0 || val === null) {
      this._years_allowed = void 0;
    } else if (typeof val === "boolean") {
      this._years_allowed = Boolean2.from(val);
    } else {
      this._years_allowed = val;
    }
  }
  /**
   * Internal storage for months_allowed
   * @protected
   */
  _months_allowed;
  /**
   * True if months are allowed in the constrained Duration.
   */
  get months_allowed() {
    return this._months_allowed?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for months_allowed.
   * Use this to access openehr_base.Boolean methods.
   */
  get $months_allowed() {
    return this._months_allowed;
  }
  /**
   * Sets months_allowed from either a primitive value or openehr_base.Boolean wrapper.
   */
  set months_allowed(val) {
    if (val === void 0 || val === null) {
      this._months_allowed = void 0;
    } else if (typeof val === "boolean") {
      this._months_allowed = Boolean2.from(val);
    } else {
      this._months_allowed = val;
    }
  }
  /**
   * Internal storage for weeks_allowed
   * @protected
   */
  _weeks_allowed;
  get weeks_allowed() {
    return this._weeks_allowed?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for weeks_allowed.
   * Use this to access openehr_base.Boolean methods.
   */
  get $weeks_allowed() {
    return this._weeks_allowed;
  }
  /**
   * Sets weeks_allowed from either a primitive value or openehr_base.Boolean wrapper.
   */
  set weeks_allowed(val) {
    if (val === void 0 || val === null) {
      this._weeks_allowed = void 0;
    } else if (typeof val === "boolean") {
      this._weeks_allowed = Boolean2.from(val);
    } else {
      this._weeks_allowed = val;
    }
  }
  /**
   * Internal storage for days_allowed
   * @protected
   */
  _days_allowed;
  /**
   * True if days are allowed in the constrained Duration.
   */
  get days_allowed() {
    return this._days_allowed?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for days_allowed.
   * Use this to access openehr_base.Boolean methods.
   */
  get $days_allowed() {
    return this._days_allowed;
  }
  /**
   * Sets days_allowed from either a primitive value or openehr_base.Boolean wrapper.
   */
  set days_allowed(val) {
    if (val === void 0 || val === null) {
      this._days_allowed = void 0;
    } else if (typeof val === "boolean") {
      this._days_allowed = Boolean2.from(val);
    } else {
      this._days_allowed = val;
    }
  }
  /**
   * Internal storage for hours_allowed
   * @protected
   */
  _hours_allowed;
  /**
   * True if hours are allowed in the constrained Duration.
   */
  get hours_allowed() {
    return this._hours_allowed?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for hours_allowed.
   * Use this to access openehr_base.Boolean methods.
   */
  get $hours_allowed() {
    return this._hours_allowed;
  }
  /**
   * Sets hours_allowed from either a primitive value or openehr_base.Boolean wrapper.
   */
  set hours_allowed(val) {
    if (val === void 0 || val === null) {
      this._hours_allowed = void 0;
    } else if (typeof val === "boolean") {
      this._hours_allowed = Boolean2.from(val);
    } else {
      this._hours_allowed = val;
    }
  }
  /**
   * Internal storage for minutes_allowed
   * @protected
   */
  _minutes_allowed;
  /**
   * True if minutes are allowed in the constrained Duration.
   */
  get minutes_allowed() {
    return this._minutes_allowed?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for minutes_allowed.
   * Use this to access openehr_base.Boolean methods.
   */
  get $minutes_allowed() {
    return this._minutes_allowed;
  }
  /**
   * Sets minutes_allowed from either a primitive value or openehr_base.Boolean wrapper.
   */
  set minutes_allowed(val) {
    if (val === void 0 || val === null) {
      this._minutes_allowed = void 0;
    } else if (typeof val === "boolean") {
      this._minutes_allowed = Boolean2.from(val);
    } else {
      this._minutes_allowed = val;
    }
  }
  /**
   * Internal storage for seconds_allowed
   * @protected
   */
  _seconds_allowed;
  get seconds_allowed() {
    return this._seconds_allowed?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for seconds_allowed.
   * Use this to access openehr_base.Boolean methods.
   */
  get $seconds_allowed() {
    return this._seconds_allowed;
  }
  /**
   * Sets seconds_allowed from either a primitive value or openehr_base.Boolean wrapper.
   */
  set seconds_allowed(val) {
    if (val === void 0 || val === null) {
      this._seconds_allowed = void 0;
    } else if (typeof val === "boolean") {
      this._seconds_allowed = Boolean2.from(val);
    } else {
      this._seconds_allowed = val;
    }
  }
  /**
   * Internal storage for fractional_seconds_allowed
   * @protected
   */
  _fractional_seconds_allowed;
  /**
   * True if fractional seconds are allowed in the constrained Duration.
   */
  get fractional_seconds_allowed() {
    return this._fractional_seconds_allowed?.value;
  }
  /**
   * Gets the openehr_base.Boolean wrapper object for fractional_seconds_allowed.
   * Use this to access openehr_base.Boolean methods.
   */
  get $fractional_seconds_allowed() {
    return this._fractional_seconds_allowed;
  }
  /**
   * Sets fractional_seconds_allowed from either a primitive value or openehr_base.Boolean wrapper.
   */
  set fractional_seconds_allowed(val) {
    if (val === void 0 || val === null) {
      this._fractional_seconds_allowed = void 0;
    } else if (typeof val === "boolean") {
      this._fractional_seconds_allowed = Boolean2.from(val);
    } else {
      this._fractional_seconds_allowed = val;
    }
  }
  /**
   * Range of Durations specifying constraint.
   */
  range;
  /**
   * The value to assume if this item is not included in data, due to being part of an optional structure.
   */
  assumed_value = void 0;
};
var CONSTRAINT_STATUS = class extends Integer {
  static _typeName = "CONSTRAINT_STATUS";
};

// generation/id_to_at_code.ts
var ID_OR_AC = /^(id|ac|at)(\d+)((?:\.\d+)*)$/i;
function idToAtCode(code) {
  if (!code)
    return code ?? "";
  const m = ID_OR_AC.exec(code);
  if (!m)
    return code;
  const leader = m[1].toLowerCase();
  if (leader === "ac")
    return code;
  if (leader === "at" && m[2].length >= 4 && m[2].startsWith("0"))
    return code;
  const first = m[2] === "0" ? "0" : String(+m[2] - 1).padStart(4, "0");
  return `at${first}${m[3] ?? ""}`;
}
function nodeIdToAtCode(nodeId) {
  if (!nodeId)
    return "";
  return /^id\d/i.test(nodeId) ? idToAtCode(nodeId) : nodeId;
}

// generation/term_codes.ts
function termCodeCandidates(nodeId) {
  const out = /* @__PURE__ */ new Set();
  const addParentChain = (code) => {
    let cur = code;
    while (cur.includes(".")) {
      const parent = cur.replace(/\.\d+$/, "");
      if (parent === cur)
        break;
      cur = parent;
      if (!/^(?:at|id)0$/i.test(cur))
        out.add(cur);
    }
  };
  out.add(nodeId);
  const asAt = nodeIdToAtCode(nodeId);
  out.add(asAt);
  const dotted = /^at(\d+)\.(\d+(?:\.\d+)*)$/i.exec(nodeId);
  if (dotted && dotted[1].length < 4) {
    const padded = dotted[1].padStart(4, "0");
    out.add(`at${padded}`);
    out.add(`at${padded}.${dotted[2]}`);
    if (!dotted[2].includes(".")) {
      const combined = `${dotted[1]}${dotted[2]}`;
      out.add(`at${combined.padStart(4, "0")}`);
    }
  }
  addParentChain(nodeId);
  if (asAt !== nodeId)
    addParentChain(asAt);
  return [...out];
}
function languageCode(value) {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || void 0;
  }
  if (!value || typeof value !== "object")
    return void 0;
  const rec = value;
  if ("code_string" in rec || "codeString" in rec) {
    return languageCode(rec.code_string ?? rec.codeString);
  }
  if ("value" in rec)
    return languageCode(rec.value);
  return void 0;
}

// generation/term_scope.ts
var TERM_ARCHETYPE_SCOPE_KEY = "term_archetype_scope";
var TERM_NAME_FALLBACK_NODE_ID_KEY = "term_name_fallback_node_id";
var COMPONENT_TERM_DEFINITIONS_KEY = "opt_component_term_definitions";
var TERM_OCCURRENCE_SCOPE_KEY = "term_occurrence_scope";
function termLabel(val) {
  if (typeof val === "string" && val && val !== "[object Object]")
    return val;
  if (val && typeof val === "object") {
    const o = val;
    return termLabel(o.value) ?? termLabel(o.text) ?? termLabel(o["#text"]);
  }
  return void 0;
}
function termEntryFromRaw(raw) {
  if (!raw)
    return void 0;
  const text = termLabel(raw.text);
  const description = termLabel(raw.description);
  if (!text && !description)
    return void 0;
  return { text, description };
}
function lookupTermEntryInBag(bag, code) {
  if (!code)
    return void 0;
  for (const candidate of termCodeCandidates(code)) {
    const entry = termEntryFromRaw(bag[candidate]);
    if (entry?.text)
      return entry;
  }
  const bases = new Set(termCodeCandidates(code));
  for (const base of bases) {
    const dotted = Object.keys(bag).filter((k) => k.startsWith(`${base}.`)).sort((a, b) => a.length - b.length);
    if (dotted.length === 1) {
      if (base === "at0002")
        continue;
      const entry = termEntryFromRaw(bag[dotted[0]]);
      if (entry?.text)
        return entry;
    }
  }
  return void 0;
}
function lookupExactTermEntryInBag(bag, code) {
  if (!code)
    return void 0;
  return termEntryFromRaw(bag[code]);
}
var BETTER_OVERLAY_RE = /^((?:[^:]+::)?[^.]+\.)ovl-(.+?)(?:-\d+)?(\.v[\d.]+(?:-[^#]*)?)$/i;
function overlayParentScopes(scope, availableScopes) {
  const baseScope = scope.replace(/#.*$/, "");
  const m = BETTER_OVERLAY_RE.exec(baseScope);
  if (!m)
    return [];
  const [, prefix, concept, version] = m;
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const add = (key) => {
    if (!key || key === baseScope || seen.has(key))
      return;
    seen.add(key);
    out.push(key);
  };
  const exact = `${prefix}${concept}${version}`;
  add(exact);
  const nsIdx = prefix.indexOf("::");
  const barePrefix = nsIdx >= 0 ? prefix.slice(nsIdx + 2) : prefix;
  if (barePrefix !== prefix)
    add(`${barePrefix}${concept}${version}`);
  if (availableScopes) {
    const conceptPrefixes = /* @__PURE__ */ new Set([
      `${prefix}${concept}.v`.toLowerCase(),
      `${barePrefix}${concept}.v`.toLowerCase()
    ]);
    const matching = [];
    for (const candidate of availableScopes) {
      if (candidate.includes("#"))
        continue;
      const lower = candidate.toLowerCase();
      if (lower.includes(".ovl-"))
        continue;
      for (const cp of conceptPrefixes) {
        if (lower.startsWith(cp)) {
          matching.push(candidate);
          break;
        }
      }
    }
    matching.sort((a, b) => b.localeCompare(a, void 0, { numeric: true }));
    for (const key of matching)
      add(key);
  }
  return out;
}
function resolveScopeChain(scope, availableScopes) {
  const available = availableScopes ? new Set(availableScopes) : void 0;
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const add = (key) => {
    if (!key || seen.has(key))
      return;
    if (available && !available.has(key))
      return;
    seen.add(key);
    out.push(key);
  };
  add(scope);
  const hashIdx = scope.indexOf("#");
  if (hashIdx > 0) {
    add(scope.slice(0, hashIdx));
  }
  for (const parent of overlayParentScopes(scope, available)) {
    add(parent);
  }
  return out;
}
function resolveTermEntry(nodeId, nameFallbackNodeId, templateTerms, archetypeTerms, archetypeScope) {
  const scopeChain = archetypeScope ? resolveScopeChain(archetypeScope, Object.keys(archetypeTerms)) : [];
  if (nodeId && isTemplateSlotId(nodeId)) {
    const slotCodes = zeroPrefixCodeCandidates(nodeId);
    for (const scope of scopeChain) {
      for (const code of slotCodes) {
        const scopedSlot = lookupExactTermEntryInBag(archetypeTerms[scope], code);
        if (scopedSlot?.text)
          return scopedSlot;
      }
    }
    const slot = lookupExactTermEntryInBag(templateTerms, nodeId);
    if (slot?.text)
      return slot;
  }
  if (scopeChain.length > 0) {
    if (nameFallbackNodeId) {
      if (nodeId && isRootConceptCode(nodeId)) {
        for (const scope of scopeChain) {
          const exact = lookupExactTermEntryInBag(archetypeTerms[scope], nodeId);
          if (exact?.text)
            return exact;
        }
      }
      for (const scope of scopeChain) {
        const fallback = lookupTermEntryInBag(
          archetypeTerms[scope],
          nameFallbackNodeId
        );
        if (fallback?.text)
          return fallback;
      }
      if (nodeId && !isTemplateSlotId(nodeId)) {
        for (const scope of scopeChain) {
          const entry = lookupTermEntryInBag(archetypeTerms[scope], nodeId);
          if (entry?.text)
            return entry;
        }
      }
    } else if (nodeId && !isTemplateSlotId(nodeId)) {
      for (const scope of scopeChain) {
        const entry = lookupTermEntryInBag(archetypeTerms[scope], nodeId);
        if (entry?.text)
          return entry;
      }
    }
    if (nodeId && isSpecialisedAtCode(nodeId) && !isRootConceptCode(nodeId)) {
      const entry = lookupExactTermEntryInBag(templateTerms, nodeId);
      if (entry?.text)
        return entry;
    }
    const localId = nodeId ?? nameFallbackNodeId;
    if (localId && isArchetypeLocalCode(localId))
      return void 0;
    if (nodeId && isTemplateSlotId(nodeId))
      return void 0;
  }
  const codes = [nodeId, nameFallbackNodeId].filter(
    (c) => typeof c === "string" && c.length > 0
  );
  for (const code of codes) {
    if (isTemplateSlotId(code)) {
      for (const cand of zeroPrefixCodeCandidates(code)) {
        const entry2 = lookupExactTermEntryInBag(templateTerms, cand);
        if (entry2?.text)
          return entry2;
      }
      continue;
    }
    const entry = lookupTermEntryInBag(templateTerms, code);
    if (entry?.text)
      return entry;
  }
  return void 0;
}
function resolveLocatableLabel(nodeId, nameFallbackNodeId, templateTerms, archetypeTerms, archetypeScope) {
  return resolveTermEntry(
    nodeId,
    nameFallbackNodeId,
    templateTerms,
    archetypeTerms,
    archetypeScope
  )?.text;
}
function selectTermBag(table, language, originalLanguage) {
  if (!table)
    return {};
  const primary = table[language];
  const fallbackLang = originalLanguage && originalLanguage !== language ? originalLanguage : void 0;
  const secondary = fallbackLang ? table[fallbackLang] : void 0;
  if (primary && secondary)
    return mergeTermBag(secondary, primary);
  if (primary)
    return primary;
  if (secondary)
    return secondary;
  if (table.en && Object.keys(table.en).length)
    return table.en;
  return Object.values(table).find((bag) => bag && Object.keys(bag).length) ?? {};
}
function mergeTermBag(base, override) {
  const out = { ...base };
  for (const [code, entry] of Object.entries(override)) {
    const prev = out[code];
    if (!prev) {
      out[code] = entry;
      continue;
    }
    out[code] = {
      text: entry.text ?? prev.text,
      description: entry.description ?? prev.description
    };
  }
  return out;
}
function archetypeTermBagsForLanguage(template, language, originalLanguage) {
  const index = termTablesByScope(template);
  const original = originalLanguage ?? languageCode(template.original_language);
  const out = {};
  for (const [archId, table] of Object.entries(index)) {
    out[archId] = selectTermBag(table, language, original);
  }
  return out;
}
function termTablesByScope(template) {
  return {
    ...template.archetype_term_definitions ?? {},
    ...template.occurrence_term_definitions ?? {}
  };
}
function applyOperationalTemplateTermScopes(opt, language = "en") {
  const index = {
    ...opt.archetype_term_definitions ?? {}
  };
  const inlineLanguage = languageCode(opt.original_language) || language || "en";
  const walk2 = {
    language: inlineLanguage,
    index,
    occurrences: {},
    first: /* @__PURE__ */ new Map(),
    counts: /* @__PURE__ */ new Map()
  };
  if (opt.definition) {
    walkTermScopes(opt.definition, void 0, void 0, walk2);
  }
  opt.archetype_term_definitions = index;
  if (Object.keys(walk2.occurrences).length) {
    opt.occurrence_term_definitions = walk2.occurrences;
  } else {
    delete opt.occurrence_term_definitions;
  }
}
function termsDiffer(a, b) {
  return Object.entries(b).some(
    ([code, entry]) => a[code] !== void 0 && termLabel(a[code]?.text) !== termLabel(entry?.text)
  );
}
function deepestRootConceptCode(table) {
  if (!table)
    return void 0;
  const candidates = /* @__PURE__ */ new Set();
  for (const bag of Object.values(table)) {
    if (!bag)
      continue;
    for (const code of Object.keys(bag)) {
      if (isRootConceptCode(code))
        candidates.add(code);
    }
  }
  if (!candidates.size)
    return void 0;
  return [...candidates].sort((a, b) => {
    const depthDiff = b.split(".").length - a.split(".").length;
    if (depthDiff !== 0)
      return depthDiff;
    return a.localeCompare(b, void 0, { numeric: true });
  })[0];
}
function inferRootConceptFallbackCode(nodeId, table, allTables, scope) {
  if (nodeId && isRootConceptCode(nodeId))
    return void 0;
  const direct = deepestRootConceptCode(table);
  if (direct)
    return direct;
  for (const parentScope of overlayParentScopes(scope, Object.keys(allTables))) {
    const parentCode = deepestRootConceptCode(allTables[parentScope]);
    if (parentCode)
      return parentCode;
  }
  return void 0;
}
function walkTermScopes(obj, inheritedScope, inheritedOccurrence, walk2) {
  let scope = inheritedScope;
  let occurrence = inheritedOccurrence;
  const meta2 = obj;
  if (obj instanceof C_ARCHETYPE_ROOT && obj.archetype_ref) {
    scope = obj.archetype_ref;
    occurrence = void 0;
    const local = meta2[COMPONENT_TERM_DEFINITIONS_KEY];
    if (local && Object.keys(local).length) {
      const first = walk2.first.get(scope);
      if (first && termsDiffer(first, local)) {
        const n = (walk2.counts.get(scope) ?? 1) + 1;
        walk2.counts.set(scope, n);
        occurrence = `${scope}#${n}`;
        walk2.occurrences[occurrence] = {
          ...walk2.index[scope] ?? {},
          [walk2.language]: {
            ...walk2.index[scope]?.[walk2.language] ?? {},
            ...local
          }
        };
      } else {
        if (!first)
          walk2.first.set(scope, local);
        walk2.index[scope] ??= {};
        walk2.index[scope][walk2.language] = {
          ...walk2.index[scope][walk2.language] ?? {},
          ...local
        };
      }
    }
    if (!meta2[TERM_NAME_FALLBACK_NODE_ID_KEY]) {
      const activeTable = occurrence ? walk2.occurrences[occurrence] : walk2.index[scope];
      const inferred = inferRootConceptFallbackCode(
        obj.node_id,
        activeTable,
        walk2.index,
        scope
      );
      if (inferred)
        meta2[TERM_NAME_FALLBACK_NODE_ID_KEY] = inferred;
    }
  }
  if (scope)
    meta2[TERM_ARCHETYPE_SCOPE_KEY] = scope;
  if (occurrence)
    meta2[TERM_OCCURRENCE_SCOPE_KEY] = occurrence;
  else
    delete meta2[TERM_OCCURRENCE_SCOPE_KEY];
  if (obj instanceof C_COMPLEX_OBJECT) {
    for (const attr of obj.attributes ?? []) {
      const children = attr.children;
      if (!children)
        continue;
      for (const child of children) {
        walkTermScopes(child, scope, occurrence, walk2);
      }
    }
  }
}
function isRootConceptCode(code) {
  return /^(?:at0000|id1)(?:\.\d+)*$/i.test(code);
}
function isArchetypeLocalCode(code) {
  if (/^(?:at|id)0\.\d/i.test(code))
    return false;
  return /^(?:at|id)\d/i.test(code);
}
function isSpecialisedAtCode(code) {
  return /^at\d{4,}\.\d+(?:\.\d+)*$/i.test(code);
}
function isTemplateSlotId(code) {
  return /^(?:at|id)0\.\d/i.test(code);
}
function zeroPrefixCodeCandidates(code) {
  const out = [code];
  let cur = code;
  while (cur.includes(".")) {
    const parent = cur.replace(/\.\d+$/, "");
    if (parent === cur || /^(?:at|id)0$/i.test(parent))
      break;
    out.push(parent);
    cur = parent;
  }
  return out;
}

// am/util/aom_clone.ts
function cloneMultiplicity(src) {
  if (!src)
    return void 0;
  const m = new Multiplicity_interval();
  m.lower = src.lower;
  m.upper = src.upper;
  m.lower_unbounded = src.lower_unbounded;
  m.upper_unbounded = src.upper_unbounded;
  return m;
}
function cloneCObject(obj) {
  if (obj instanceof C_COMPLEX_OBJECT) {
    return cloneComplexObject(obj);
  }
  if (obj instanceof ARCHETYPE_SLOT) {
    const slot = new ARCHETYPE_SLOT();
    copyObjectFields(obj, slot);
    const includes = obj.includes;
    if (includes) {
      slot.includes = includes.map(cloneArchetypeIdConstraint);
    }
    const excludes = obj.excludes;
    if (excludes) {
      slot.excludes = excludes.map(cloneArchetypeIdConstraint);
    }
    return slot;
  }
  if (obj instanceof C_PRIMITIVE_OBJECT || obj instanceof C_PRIMITIVE) {
    return clonePrimitive(obj);
  }
  return obj;
}
function clonePrimitive(value) {
  if (value === null || typeof value !== "object")
    return value;
  if (Array.isArray(value))
    return value.map(clonePrimitive);
  if (value instanceof Date)
    return new Date(value.getTime());
  const out = Object.create(Object.getPrototypeOf(value));
  for (const [key, field] of Object.entries(value)) {
    out[key] = clonePrimitive(field);
  }
  return out;
}
function cloneArchetypeIdConstraint(c) {
  const out = new ARCHETYPE_ID_CONSTRAINT();
  if (c.constraint) {
    const s = new C_STRING();
    s.pattern = c.constraint.pattern;
    out.constraint = s;
  }
  return out;
}
function copyObjectFields(src, dest) {
  dest.rm_type_name = src.rm_type_name;
  dest.node_id = src.node_id;
  if (src.occurrences) {
    dest.occurrences = cloneMultiplicity(src.occurrences);
  }
  if (src.sibling_order) {
    const order = new SIBLING_ORDER();
    order.is_before = src.sibling_order.is_before;
    order.sibling_node_id = src.sibling_order.sibling_node_id;
    dest.sibling_order = order;
  }
  const srcMeta = src;
  const destMeta = dest;
  if (srcMeta[TERM_OCCURRENCE_SCOPE_KEY]) {
    destMeta[TERM_OCCURRENCE_SCOPE_KEY] = srcMeta[TERM_OCCURRENCE_SCOPE_KEY];
  }
  if (srcMeta[TERM_ARCHETYPE_SCOPE_KEY]) {
    destMeta[TERM_ARCHETYPE_SCOPE_KEY] = srcMeta[TERM_ARCHETYPE_SCOPE_KEY];
  }
  if (srcMeta[TERM_NAME_FALLBACK_NODE_ID_KEY]) {
    destMeta[TERM_NAME_FALLBACK_NODE_ID_KEY] = srcMeta[TERM_NAME_FALLBACK_NODE_ID_KEY];
  }
  if (srcMeta[COMPONENT_TERM_DEFINITIONS_KEY]) {
    destMeta[COMPONENT_TERM_DEFINITIONS_KEY] = {
      ...srcMeta[COMPONENT_TERM_DEFINITIONS_KEY]
    };
  }
}
function copyComplexFields(src, dest) {
  copyObjectFields(src, dest);
  if (src.attributes) {
    dest.attributes = src.attributes.map(cloneAttribute);
  }
}
function cloneComplexObject(obj) {
  if (obj instanceof C_ARCHETYPE_ROOT) {
    const root = new C_ARCHETYPE_ROOT();
    copyComplexFields(obj, root);
    root.archetype_ref = obj.archetype_ref;
    return root;
  }
  const out = new C_COMPLEX_OBJECT();
  copyComplexFields(obj, out);
  return out;
}
function promoteToArchetypeRoot(obj, archetypeRef) {
  const root = new C_ARCHETYPE_ROOT();
  copyComplexFields(obj, root);
  root.archetype_ref = archetypeRef;
  return root;
}
function cloneAttribute(attr) {
  const out = attr instanceof C_MULTIPLE_ATTRIBUTE ? new C_MULTIPLE_ATTRIBUTE() : new C_SINGLE_ATTRIBUTE();
  out.rm_attribute_name = attr.rm_attribute_name;
  const existence = attr.existence;
  if (existence) {
    out.existence = cloneMultiplicity(existence);
  }
  if (attr instanceof C_MULTIPLE_ATTRIBUTE && attr.cardinality) {
    const ma = out;
    const card = new CARDINALITY();
    const interval = attr.cardinality.interval ?? attr.cardinality.interval;
    if (interval) {
      card.interval = cloneMultiplicity(interval);
    }
    card.is_ordered = attr.cardinality.is_ordered;
    card.is_unique = attr.cardinality.is_unique;
    ma.cardinality = card;
  }
  const children = attr.children;
  if (children) {
    out.children = children.map(
      cloneCObject
    );
  }
  return out;
}

// am/util/ontology_merge.ts
function mergeTermDefinitionTables(target, source) {
  if (!source)
    return;
  for (const [lang, terms] of Object.entries(source)) {
    if (!terms || typeof terms !== "object")
      continue;
    target[lang] ??= {};
    Object.assign(target[lang], terms);
  }
}
function termTableFromArchetype(archetype) {
  if (!archetype?.ontology)
    return void 0;
  return archetype.ontology.term_definitions;
}
function mergeArchetypeTerms(target, archetype) {
  mergeTermDefinitionTables(target, termTableFromArchetype(archetype));
}
function mergeParentArchetypeTerms(target, source, resolver) {
  const seen = /* @__PURE__ */ new Set();
  let parentId = source.parent_archetype_id?.value ?? source.parent_archetype_id?.toString();
  while (parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = resolver.resolve(parentId);
    if (!parent)
      break;
    mergeArchetypeTerms(target, parent);
    parentId = parent.parent_archetype_id?.value ?? parent.parent_archetype_id?.toString();
  }
}
function termTableForArchetype(archetype, resolver) {
  const merged = {};
  mergeParentArchetypeTerms(merged, archetype, resolver);
  mergeArchetypeTerms(merged, archetype);
  return merged;
}
function readTemplateId(source) {
  const id = source?.template_id;
  if (typeof id === "string") {
    const trimmed = id.trim();
    return trimmed.length > 0 ? trimmed : void 0;
  }
  if (id && typeof id === "object" && "value" in id) {
    const value = id.value;
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }
  return void 0;
}
function buildArchetypeTermIndex(resolver, inlinedArchetypes, scopeKeys) {
  const index = {};
  const owner = /* @__PURE__ */ new Map();
  for (const arch of inlinedArchetypes) {
    if (!arch)
      continue;
    const table = termTableForArchetype(arch, resolver);
    const keys = /* @__PURE__ */ new Set();
    const archetypeId = archetypeIdString(arch);
    const templateId = readTemplateId(arch);
    if (archetypeId)
      keys.add(archetypeId);
    if (templateId)
      keys.add(templateId);
    const extra = scopeKeys?.get(arch);
    if (extra) {
      for (const key of extra) {
        if (key)
          keys.add(key);
      }
    }
    for (const key of keys) {
      const existing = owner.get(key);
      if (existing && existing !== arch)
        continue;
      index[key] = table;
      owner.set(key, arch);
    }
  }
  return index;
}
function ownTermBindings(arch) {
  const onto = arch.ontology ?? arch.terminology;
  const bindings = onto?.term_bindings;
  return bindings && typeof bindings === "object" ? bindings : void 0;
}
function termBindingsWithParents(arch, resolver) {
  const chain = [arch];
  const seen = /* @__PURE__ */ new Set();
  let parentId = arch.parent_archetype_id?.value ?? arch.parent_archetype_id?.toString();
  while (resolver && parentId && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = resolver.resolve(parentId);
    if (!parent)
      break;
    chain.push(parent);
    parentId = parent.parent_archetype_id?.value ?? parent.parent_archetype_id?.toString();
  }
  let merged;
  for (const a of chain.reverse()) {
    const own = ownTermBindings(a);
    if (!own)
      continue;
    merged ??= {};
    for (const [terminology, codes] of Object.entries(own)) {
      merged[terminology] = { ...merged[terminology], ...codes };
    }
  }
  return merged;
}
function buildArchetypeBindingIndex(inlinedArchetypes, scopeKeys, resolver) {
  const index = {};
  for (const arch of inlinedArchetypes) {
    if (!arch)
      continue;
    const bindings = termBindingsWithParents(arch, resolver);
    if (!bindings)
      continue;
    const keys = new Set(
      [
        archetypeIdString(arch),
        readTemplateId(arch),
        ...scopeKeys?.get(arch) ?? []
      ].filter((k) => !!k)
    );
    for (const key of keys)
      index[key] ??= bindings;
  }
  return index;
}
function archetypeIdString(arch) {
  return arch.archetype_id?.value ?? arch.archetype_id?.toString();
}
function buildMergedTerminology(source, resolver, inlinedArchetypes = []) {
  const merged = {};
  mergeParentArchetypeTerms(merged, source, resolver);
  for (const arch of inlinedArchetypes)
    mergeArchetypeTerms(merged, arch);
  mergeArchetypeTerms(merged, source);
  return merged;
}
function applyMergedTerminology(target, merged) {
  const ontology = target.ontology ?? new ARCHETYPE_ONTOLOGY();
  ontology.term_definitions = merged;
  target.ontology = ontology;
}

// am/util/flattening/specialize.ts
function attributeChildren(attr) {
  return attr.children ?? [];
}
function setAttributeChildren(attr, children) {
  attr.children = children;
}
function findAttribute(obj, name) {
  return obj.attributes?.find((a) => a.rm_attribute_name === name);
}
function mergeCObject(parent, child) {
  if (child instanceof C_COMPLEX_OBJECT && parent instanceof C_COMPLEX_OBJECT) {
    return specializeComplexObject(parent, child);
  }
  return cloneCObject(child);
}
function specializeComplexObject(parentFlat, differential) {
  const result = cloneComplexObject(parentFlat);
  if (differential.node_id)
    result.node_id = differential.node_id;
  if (differential.rm_type_name)
    result.rm_type_name = differential.rm_type_name;
  if (differential.occurrences) {
    result.occurrences = differential.occurrences;
  }
  for (const diffAttr of differential.attributes ?? []) {
    const name = diffAttr.rm_attribute_name;
    if (!name)
      continue;
    if (name.startsWith("/")) {
      applyPathAttribute(result, name, diffAttr);
    } else {
      applyAttribute(result, name, diffAttr);
    }
  }
  return result;
}
function parsePath(path) {
  return path.split("/").filter(Boolean).map((segment) => {
    const m = /^([^[\]]+)(?:\[([^\]]+)\])?$/.exec(segment);
    return m ? { attribute: m[1], nodeId: m[2]?.split(",")[0]?.trim() } : { attribute: segment };
  });
}
function applyPathAttribute(root, path, diffAttr) {
  const segments = parsePath(path);
  const last = segments.pop();
  if (!last)
    return;
  let target = root;
  for (const segment of segments) {
    const attr = findAttribute(target, segment.attribute);
    const next = attr ? findPathChild(attr, segment.nodeId) : void 0;
    if (!(next instanceof C_COMPLEX_OBJECT)) {
      const kept = cloneAttribute(diffAttr);
      root.attributes = [...root.attributes ?? [], kept];
      return;
    }
    target = next;
  }
  applyAttribute(target, last.attribute, diffAttr);
}
function findPathChild(attr, nodeId) {
  const children = attributeChildren(attr);
  if (!nodeId)
    return children.length === 1 ? children[0] : void 0;
  const exact = children.find((c) => c.node_id === nodeId);
  if (exact)
    return exact;
  const redefined = closestRedefinedNode(children, nodeId);
  if (redefined)
    redefined.node_id = nodeId;
  return redefined;
}
function closestRedefinedNode(children, code) {
  let best;
  for (const c of children) {
    const id = c.node_id;
    if (!id || id === code || !code.startsWith(`${id}.`))
      continue;
    if (!best || id.length > (best.node_id?.length ?? 0))
      best = c;
  }
  return best;
}
function applyAttribute(target, name, diffAttr) {
  target.attributes ??= [];
  const existing = findAttribute(target, name);
  if (!existing) {
    const added = cloneAttribute(diffAttr);
    added.rm_attribute_name = name;
    target.attributes.push(added);
    return;
  }
  const existence = diffAttr.existence;
  if (existence !== void 0) {
    existing.existence = existence;
  }
  let merged = existing;
  if (diffAttr instanceof C_MULTIPLE_ATTRIBUTE && diffAttr.cardinality) {
    if (!(existing instanceof C_MULTIPLE_ATTRIBUTE)) {
      merged = promoteToMultiple(existing);
      target.attributes[target.attributes.indexOf(existing)] = merged;
    }
    merged.cardinality = diffAttr.cardinality;
  }
  const diffChildren = attributeChildren(diffAttr);
  if (!diffChildren.length)
    return;
  setAttributeChildren(
    merged,
    mergeChildren(target, merged, diffChildren)
  );
}
function promoteToMultiple(attr) {
  const multi = new C_MULTIPLE_ATTRIBUTE();
  multi.rm_attribute_name = attr.rm_attribute_name;
  multi.existence = attr.existence;
  setAttributeChildren(multi, attributeChildren(attr));
  return multi;
}
function mergeChildren(owner, attr, diffChildren) {
  const original = attributeChildren(attr);
  const flat = original.map(cloneCObject);
  const soleChild = diffChildren.length === 1;
  const redefinitions = /* @__PURE__ */ new Map();
  const extensions = [];
  const typeMatched = /* @__PURE__ */ new Set();
  for (const diffChild of diffChildren) {
    const nodeId = diffChild.node_id;
    const exactIdx = nodeId ? flat.findIndex((c) => c.node_id === nodeId) : -1;
    if (exactIdx >= 0) {
      flat[exactIdx] = mergeCObject(flat[exactIdx], diffChild);
      continue;
    }
    if (!nodeId) {
      const typeIdx = typeRefinedIndex(flat, diffChild, typeMatched);
      if (typeIdx >= 0) {
        flat[typeIdx] = mergeCObject(flat[typeIdx], diffChild);
        typeMatched.add(flat[typeIdx]);
        continue;
      }
    }
    const redefined = nodeId ? closestRedefinedNode(flat, nodeId) : void 0;
    if (redefined?.node_id) {
      const list = redefinitions.get(redefined.node_id) ?? [];
      list.push(diffChild);
      redefinitions.set(redefined.node_id, list);
      continue;
    }
    extensions.push(cloneCObject(diffChild));
  }
  const out = [];
  flat.forEach((node, i) => {
    const redefs = node.node_id ? redefinitions.get(node.node_id) : void 0;
    if (!redefs) {
      out.push(node);
      return;
    }
    const inherited = original[i];
    const inPlace = maxEffectiveOccurrences(inherited, owner, attr) === 1 || soleChild && redefs.length === 1 && maxOccurrences(redefs[0]) === 1;
    if (!inPlace)
      out.push(node);
    for (const redef of redefs)
      out.push(mergeCObject(inherited, redef));
  });
  out.push(...extensions);
  return out;
}
function typeRefinedIndex(flat, child, taken) {
  const type = child.rm_type_name;
  if (!type)
    return -1;
  const free = flat.map((c, i) => ({ c, i })).filter(({ c }) => !c.node_id && !taken.has(c) && c.rm_type_name);
  const same = free.find(({ c }) => c.rm_type_name === type);
  if (same)
    return same.i;
  const sameCi = free.find(
    ({ c }) => c.rm_type_name.toUpperCase() === type.toUpperCase()
  );
  if (sameCi)
    return sameCi.i;
  const ancestors = free.filter(({ c }) => isSubtypeOf(type, c.rm_type_name));
  return ancestors.length === 1 ? ancestors[0].i : -1;
}
function maxOccurrences(node) {
  const occ = node.occurrences;
  if (!occ)
    return void 0;
  if (occ.upper_unbounded || occ.upper === void 0)
    return Infinity;
  return occ.upper;
}
function maxEffectiveOccurrences(node, owner, attr) {
  const own = maxOccurrences(node);
  if (own !== void 0)
    return own;
  const card = attr instanceof C_MULTIPLE_ATTRIBUTE ? attr.cardinality?.interval : void 0;
  if (card) {
    return card.upper_unbounded || card.upper === void 0 ? Infinity : card.upper;
  }
  const rm = owner.rm_type_name ? attributesFor(owner.rm_type_name).find(
    (a) => a.name === attr.rm_attribute_name
  ) : void 0;
  if (rm)
    return rm.multiplicity.max === null ? Infinity : rm.multiplicity.max;
  return attr instanceof C_MULTIPLE_ATTRIBUTE ? Infinity : 1;
}

// am/util/flattening/template_flattener.ts
function archetypeIdString2(arch) {
  return arch.archetype_id?.value ?? arch.archetype_id?.toString();
}
function flattenArchetypeDefinition(archetype, resolver, inlined = [], scopeKeys) {
  if (!archetype.definition)
    return void 0;
  const keys = scopeKeys ?? /* @__PURE__ */ new WeakMap();
  let flat = cloneComplexObject(
    archetype.definition
  );
  const parentId = archetype.parent_archetype_id?.value ?? archetype.parent_archetype_id?.toString();
  if (parentId) {
    const parent = resolver.resolve(parentId);
    if (parent?.definition) {
      const parentFlat = flattenArchetypeDefinition(parent, resolver, inlined, keys) ?? parent.definition;
      flat = specializeComplexObject(parentFlat, archetype.definition);
    }
  }
  return resolveSlotsInTree(flat, resolver, inlined, keys);
}
function noteInlined(arch, lookupKey, inlined, scopeKeys) {
  inlined.push(arch);
  if (!lookupKey)
    return;
  let keys = scopeKeys.get(arch);
  if (!keys) {
    keys = /* @__PURE__ */ new Set();
    scopeKeys.set(arch, keys);
  }
  keys.add(lookupKey);
}
function resolveSlotsInTree(root, resolver, inlined, scopeKeys) {
  const walkObject = (obj) => {
    if (obj instanceof ARCHETYPE_SLOT) {
      return resolveArchetypeSlot(obj, resolver, inlined, scopeKeys);
    }
    if (obj instanceof C_ARCHETYPE_ROOT) {
      return inlineArchetypeRoot(obj, resolver, inlined, scopeKeys);
    }
    if (obj instanceof C_COMPLEX_OBJECT) {
      if (!obj.attributes)
        return obj;
      for (const attr of obj.attributes) {
        const children = attr.children;
        if (!children)
          continue;
        attr.children = children.map(
          walkObject
        );
      }
    }
    return obj;
  };
  if (!root.attributes)
    return root;
  for (const attr of root.attributes) {
    const children = attr.children;
    if (!children)
      continue;
    attr.children = children.map(
      walkObject
    );
  }
  return root;
}
function archetypeIdFromRef(ref) {
  return ref?.trim() || void 0;
}
function tagTermScopeRoot(obj, archetypeId, nameFallbackNodeId) {
  const meta2 = obj;
  meta2[TERM_ARCHETYPE_SCOPE_KEY] = archetypeId;
  if (nameFallbackNodeId) {
    meta2[TERM_NAME_FALLBACK_NODE_ID_KEY] = nameFallbackNodeId;
  }
}
function tagTermScopeDescendants(obj, archetypeId) {
  if (!(obj instanceof C_COMPLEX_OBJECT))
    return;
  for (const attr of obj.attributes ?? []) {
    const children = attr.children;
    if (!children)
      continue;
    for (const child of children) {
      const meta2 = child;
      meta2[TERM_ARCHETYPE_SCOPE_KEY] ??= archetypeId;
      tagTermScopeDescendants(child, archetypeId);
    }
  }
}
function tagInlinedArchetype(obj, archetypeId, nameFallbackNodeId) {
  tagTermScopeRoot(obj, archetypeId, nameFallbackNodeId);
  tagTermScopeDescendants(obj, archetypeId);
}
function firstIncludePattern(slot) {
  const includes = slot.includes;
  const first = includes?.[0];
  return first?.constraint?.pattern;
}
function resolveArchetypeSlot(slot, resolver, inlined, scopeKeys) {
  const pattern = firstIncludePattern(slot);
  if (!pattern)
    return slot;
  const arch = resolver.resolve(pattern);
  if (!arch?.definition)
    return slot;
  noteInlined(arch, pattern, inlined, scopeKeys);
  const filler = flattenArchetypeDefinition(arch, resolver, inlined, scopeKeys) ?? arch.definition;
  const archId = archetypeIdString2(arch) ?? pattern;
  const result = promoteToArchetypeRoot(filler, archId);
  result.node_id = slot.node_id ?? result.node_id;
  result.rm_type_name = slot.rm_type_name ?? result.rm_type_name;
  if (slot.occurrences)
    result.occurrences = slot.occurrences;
  tagInlinedArchetype(result, archId, arch.definition?.node_id);
  return result;
}
function inlineArchetypeRoot(root, resolver, inlined, scopeKeys) {
  const ref = root.archetype_ref;
  if (!ref)
    return root;
  const arch = resolver.resolve(ref);
  if (!arch?.definition)
    return root;
  noteInlined(arch, ref, inlined, scopeKeys);
  const filler = flattenArchetypeDefinition(arch, resolver, inlined, scopeKeys) ?? arch.definition;
  const archId = archetypeIdFromRef(ref) ?? archetypeIdString2(arch);
  const result = archId ? promoteToArchetypeRoot(filler, archId) : cloneComplexObject(filler);
  result.node_id = root.node_id ?? result.node_id;
  result.rm_type_name = root.rm_type_name ?? result.rm_type_name;
  if (root.occurrences)
    result.occurrences = root.occurrences;
  if (root.attributes?.length) {
    const specialized = specializeComplexObject(result, root);
    if (archId) {
      tagInlinedArchetype(specialized, archId, arch.definition?.node_id);
    }
    return specialized;
  }
  if (archId)
    tagInlinedArchetype(result, archId, arch.definition?.node_id);
  return result;
}
function unversionedId(id) {
  return id.replace(/\.v\d+(?:\.\d+)*(?:-[\w.]+)?$/, "");
}
function withTemplateOverlays(source, resolver) {
  const overlays = source instanceof TEMPLATE ? source.overlays ?? [] : [];
  if (!overlays.length)
    return resolver;
  return {
    resolve(archetypeId) {
      const exact = overlays.find(
        (o) => o.archetype_id?.value === archetypeId
      );
      if (exact)
        return exact;
      const base = unversionedId(archetypeId);
      return overlays.find(
        (o) => o.archetype_id?.value !== void 0 && unversionedId(o.archetype_id.value) === base
      ) ?? resolver.resolve(archetypeId);
    }
  };
}
function flattenToOperationalTemplate(source, externalResolver) {
  const resolver = withTemplateOverlays(source, externalResolver);
  const opt = new OPERATIONAL_TEMPLATE();
  opt.archetype_id = source.archetype_id;
  opt.uid = source.uid;
  opt.concept = source.concept;
  opt.parent_archetype_id = source.parent_archetype_id;
  opt.original_language = source.original_language;
  opt.description = source.description;
  opt.ontology = source.ontology ? Object.assign(
    Object.create(Object.getPrototypeOf(source.ontology)),
    source.ontology
  ) : void 0;
  opt.adl_version = source.adl_version ?? "2.0";
  opt.rm_release = source.rm_release;
  opt.is_generated = true;
  const inlinedArchetypes = [];
  const scopeKeys = /* @__PURE__ */ new WeakMap();
  if (source instanceof TEMPLATE) {
    const templateId = readTemplateId(source);
    if (templateId)
      opt.template_id = templateId;
    opt.definition = flattenArchetypeDefinition(
      source,
      resolver,
      inlinedArchetypes,
      scopeKeys
    );
  } else {
    opt.definition = flattenArchetypeDefinition(
      source,
      resolver,
      inlinedArchetypes,
      scopeKeys
    );
  }
  applyMergedTerminology(
    opt,
    buildMergedTerminology(source, resolver, inlinedArchetypes)
  );
  const rootBindings = termBindingsWithParents(source, resolver);
  if (rootBindings && opt.ontology) {
    opt.ontology.term_bindings = rootBindings;
  }
  const rootScope = archetypeIdString2(source);
  if (rootScope && opt.definition) {
    tagTermScopeRoot(opt.definition, rootScope);
    tagTermScopeDescendants(opt.definition, rootScope);
    let rootKeys = scopeKeys.get(source);
    if (!rootKeys) {
      rootKeys = /* @__PURE__ */ new Set();
      scopeKeys.set(source, rootKeys);
    }
    rootKeys.add(rootScope);
    const templateId = readTemplateId(source);
    if (templateId)
      rootKeys.add(templateId);
  }
  opt.archetype_term_definitions = buildArchetypeTermIndex(
    resolver,
    [source, ...inlinedArchetypes],
    scopeKeys
  );
  opt.archetype_term_bindings = buildArchetypeBindingIndex([
    source,
    ...inlinedArchetypes
  ], scopeKeys, resolver);
  return opt;
}

// parser/adl2_tokenizer.ts
var TokenType = /* @__PURE__ */ ((TokenType2) => {
  TokenType2["ARCHETYPE"] = "ARCHETYPE";
  TokenType2["TEMPLATE"] = "TEMPLATE";
  TokenType2["OPERATIONAL_TEMPLATE"] = "OPERATIONAL_TEMPLATE";
  TokenType2["TEMPLATE_OVERLAY"] = "TEMPLATE_OVERLAY";
  TokenType2["LANGUAGE"] = "LANGUAGE";
  TokenType2["DESCRIPTION"] = "DESCRIPTION";
  TokenType2["DEFINITION"] = "DEFINITION";
  TokenType2["RULES"] = "RULES";
  TokenType2["TERMINOLOGY"] = "TERMINOLOGY";
  TokenType2["ONTOLOGY"] = "ONTOLOGY";
  TokenType2["ANNOTATIONS"] = "ANNOTATIONS";
  TokenType2["RM_OVERLAY"] = "RM_OVERLAY";
  TokenType2["COMPONENT_TERMINOLOGIES"] = "COMPONENT_TERMINOLOGIES";
  TokenType2["MATCHES"] = "MATCHES";
  TokenType2["OCCURRENCES"] = "OCCURRENCES";
  TokenType2["CARDINALITY"] = "CARDINALITY";
  TokenType2["EXISTENCE"] = "EXISTENCE";
  TokenType2["SPECIALIZE"] = "SPECIALIZE";
  TokenType2["FOR_ALL"] = "FOR_ALL";
  TokenType2["THERE_EXISTS"] = "THERE_EXISTS";
  TokenType2["EXISTS"] = "EXISTS";
  TokenType2["IMPLIES"] = "IMPLIES";
  TokenType2["AND"] = "AND";
  TokenType2["OR"] = "OR";
  TokenType2["XOR"] = "XOR";
  TokenType2["NOT"] = "NOT";
  TokenType2["TRUE"] = "TRUE";
  TokenType2["FALSE"] = "FALSE";
  TokenType2["IN"] = "IN";
  TokenType2["VARIABLE"] = "VARIABLE";
  TokenType2["IDENTIFIER"] = "IDENTIFIER";
  TokenType2["STRING"] = "STRING";
  TokenType2["INTEGER"] = "INTEGER";
  TokenType2["REAL"] = "REAL";
  TokenType2["URI"] = "URI";
  TokenType2["LPAREN"] = "LPAREN";
  TokenType2["RPAREN"] = "RPAREN";
  TokenType2["LBRACKET"] = "LBRACKET";
  TokenType2["RBRACKET"] = "RBRACKET";
  TokenType2["LBRACE"] = "LBRACE";
  TokenType2["RBRACE"] = "RBRACE";
  TokenType2["LANGLE"] = "LANGLE";
  TokenType2["RANGLE"] = "RANGLE";
  TokenType2["DOT"] = "DOT";
  TokenType2["COMMA"] = "COMMA";
  TokenType2["SEMICOLON"] = "SEMICOLON";
  TokenType2["COLON"] = "COLON";
  TokenType2["DOUBLE_COLON"] = "DOUBLE_COLON";
  TokenType2["EQUALS"] = "EQUALS";
  TokenType2["ASSIGN"] = "ASSIGN";
  TokenType2["NOT_EQUALS"] = "NOT_EQUALS";
  TokenType2["PIPE"] = "PIPE";
  TokenType2["ELLIPSIS"] = "ELLIPSIS";
  TokenType2["STAR"] = "STAR";
  TokenType2["SLASH"] = "SLASH";
  TokenType2["AT_CODE"] = "AT_CODE";
  TokenType2["ID_CODE"] = "ID_CODE";
  TokenType2["AC_CODE"] = "AC_CODE";
  TokenType2["REGEX"] = "REGEX";
  TokenType2["NEWLINE"] = "NEWLINE";
  TokenType2["WHITESPACE"] = "WHITESPACE";
  TokenType2["COMMENT"] = "COMMENT";
  TokenType2["EOF"] = "EOF";
  return TokenType2;
})(TokenType || {});
var ADL2Tokenizer = class {
  input;
  position = 0;
  line = 1;
  column = 1;
  tokens = [];
  constructor(input) {
    this.input = input;
  }
  /**
   * Tokenize the input ADL2 text
   */
  tokenize() {
    this.tokens = [];
    if (this.input.charCodeAt(0) === 65279) {
      this.position = 1;
      this.column = 2;
    }
    while (!this.isAtEnd()) {
      this.skipWhitespaceAndComments();
      if (this.isAtEnd())
        break;
      const token = this.nextToken();
      if (token) {
        this.tokens.push(token);
      }
    }
    this.tokens.push({
      type: "EOF" /* EOF */,
      value: "",
      line: this.line,
      column: this.column
    });
    return this.tokens;
  }
  nextToken() {
    const start = this.position;
    const startLine = this.line;
    const startColumn = this.column;
    const char = this.peek();
    switch (char) {
      case "(":
        this.advance();
        return this.makeToken("LPAREN" /* LPAREN */, "(", startLine, startColumn);
      case ")":
        this.advance();
        return this.makeToken("RPAREN" /* RPAREN */, ")", startLine, startColumn);
      case "[":
        this.advance();
        return this.makeToken("LBRACKET" /* LBRACKET */, "[", startLine, startColumn);
      case "]":
        this.advance();
        return this.makeToken("RBRACKET" /* RBRACKET */, "]", startLine, startColumn);
      case "{":
        this.advance();
        return this.makeToken("LBRACE" /* LBRACE */, "{", startLine, startColumn);
      case "}":
        this.advance();
        return this.makeToken("RBRACE" /* RBRACE */, "}", startLine, startColumn);
      case "<": {
        if (this.previousCharsMatch(2, "..")) {
          this.advance();
          if (this.peek() === "=") {
            this.advance();
            return this.makeToken("IDENTIFIER" /* IDENTIFIER */, "<=", startLine, startColumn);
          }
          if (this.isDigit(this.peek())) {
            return this.makeToken("IDENTIFIER" /* IDENTIFIER */, "<", startLine, startColumn);
          }
          return this.makeToken("LANGLE" /* LANGLE */, "<", startLine, startColumn);
        }
        const uri = this.scanOdinUri(startLine, startColumn);
        if (uri)
          return uri;
        this.advance();
        return this.makeToken("LANGLE" /* LANGLE */, "<", startLine, startColumn);
      }
      case ">": {
        const before = this.charBefore();
        if (before === "|" || before === "{") {
          this.advance();
          if (this.peek() === "=") {
            this.advance();
            return this.makeToken("IDENTIFIER" /* IDENTIFIER */, ">=", startLine, startColumn);
          }
          if (this.isDigit(this.peek())) {
            return this.makeToken("IDENTIFIER" /* IDENTIFIER */, ">", startLine, startColumn);
          }
          return this.makeToken("RANGLE" /* RANGLE */, ">", startLine, startColumn);
        }
        this.advance();
        return this.makeToken("RANGLE" /* RANGLE */, ">", startLine, startColumn);
      }
      case ",":
        this.advance();
        return this.makeToken("COMMA" /* COMMA */, ",", startLine, startColumn);
      case ";":
        this.advance();
        return this.makeToken("SEMICOLON" /* SEMICOLON */, ";", startLine, startColumn);
      case "=":
        this.advance();
        return this.makeToken("EQUALS" /* EQUALS */, "=", startLine, startColumn);
      case "!":
        this.advance();
        if (this.peek() === "=") {
          this.advance();
          return this.makeToken("NOT_EQUALS" /* NOT_EQUALS */, "!=", startLine, startColumn);
        }
        return this.makeToken("NOT" /* NOT */, "!", startLine, startColumn);
      case "$": {
        this.advance();
        let varName = "$";
        while (!this.isAtEnd() && this.isIdentifierPart(this.peek())) {
          varName += this.peek();
          this.advance();
        }
        return this.makeToken("VARIABLE" /* VARIABLE */, varName, startLine, startColumn);
      }
      case "*":
        this.advance();
        return this.makeToken("STAR" /* STAR */, "*", startLine, startColumn);
      case "/": {
        if (this.charBefore() === "{" || this.regexOnOwnLine()) {
          return this.scanRegex(startLine, startColumn);
        }
        this.advance();
        if (this.peek() === "=") {
          this.advance();
          return this.makeToken("NOT_EQUALS" /* NOT_EQUALS */, "/=", startLine, startColumn);
        }
        return this.makeToken("SLASH" /* SLASH */, "/", startLine, startColumn);
      }
      case "|":
        this.advance();
        return this.makeToken("PIPE" /* PIPE */, "|", startLine, startColumn);
    }
    if (char === ".") {
      this.advance();
      if (this.peek() === ".") {
        this.advance();
        return this.makeToken("ELLIPSIS" /* ELLIPSIS */, "..", startLine, startColumn);
      }
      return this.makeToken("DOT" /* DOT */, ".", startLine, startColumn);
    }
    if (char === ":") {
      this.advance();
      if (this.peek() === "=") {
        this.advance();
        return this.makeToken("ASSIGN" /* ASSIGN */, ":=", startLine, startColumn);
      }
      if (this.peek() === ":") {
        this.advance();
        return this.makeToken("DOUBLE_COLON" /* DOUBLE_COLON */, "::", startLine, startColumn);
      }
      return this.makeToken("COLON" /* COLON */, ":", startLine, startColumn);
    }
    if (char === '"') {
      return this.scanString(startLine, startColumn);
    }
    if (this.isDigit(char) || char === "-" && this.isDigit(this.peekNext())) {
      return this.scanNumber(startLine, startColumn);
    }
    if (this.isIdentifierStart(char)) {
      return this.scanIdentifierOrKeyword(startLine, startColumn);
    }
    if (char === "?" || char === "X") {
      this.advance();
      return this.makeToken("IDENTIFIER" /* IDENTIFIER */, char, startLine, startColumn);
    }
    if (char === "-" && this.isDigit(this.charBefore() ?? "") && /[A-Za-z]/.test(this.peekNext())) {
      let v = "";
      do {
        v += this.peek();
        this.advance();
      } while (!this.isAtEnd() && /[A-Za-z0-9_-]/.test(this.peek()));
      return this.makeToken("IDENTIFIER" /* IDENTIFIER */, v, startLine, startColumn);
    }
    if (char === "\\" && !this.isAtEnd()) {
      this.advance();
      const escaped = this.advance();
      return this.makeToken("IDENTIFIER" /* IDENTIFIER */, `\\${escaped}`, startLine, startColumn);
    }
    throw new Error(
      `Unexpected character '${char}' at line ${this.line}, column ${this.column}`
    );
  }
  /**
   * ODIN URI: `<` scheme `://` RFC 3986 body `>`.
   *
   * Term bindings use this form (`<http://hl7.org/…#fragment>`, and query
   * strings such as `<http://some.service.org?some%20query%20etc>`). The body
   * is one token so `#`, `?`, `%`, `~` and the other RFC 3986 characters are
   * not lexed as ADL punctuation. Returns undefined when `<` does not start
   * a hierarchical URI (object blocks, code phrases, intervals).
   */
  scanOdinUri(startLine, startColumn) {
    if (this.peek() !== "<")
      return void 0;
    const rest = this.input.slice(this.position + 1);
    const scheme = /^[A-Za-z][A-Za-z0-9+.-]*:\/\//.exec(rest);
    if (!scheme)
      return void 0;
    let i = scheme[0].length;
    while (i < rest.length && rest[i] !== ">") {
      i++;
    }
    if (rest[i] !== ">") {
      throw new Error(
        `Unterminated URI at line ${startLine}, column ${startColumn}`
      );
    }
    const body = rest.slice(0, i);
    this.advance();
    for (let n = 0; n < body.length; n++)
      this.advance();
    this.advance();
    return this.makeToken("URI" /* URI */, body, startLine, startColumn);
  }
  scanRegex(startLine, startColumn) {
    this.advance();
    let value = "";
    while (!this.isAtEnd()) {
      if (this.peek() === "/") {
        const next = this.peekNext();
        if (next === "}" || next === ")" || next === "," || next === ";" || next === "\n" || next === "\r") {
          break;
        }
      }
      if (this.peek() === "\\") {
        this.advance();
        value += "\\" + this.peek();
      } else {
        value += this.peek();
      }
      this.advance();
    }
    if (this.isAtEnd() || this.peek() !== "/") {
      throw new Error(
        `Unterminated regex at line ${startLine}, column ${startColumn}`
      );
    }
    this.advance();
    return this.makeToken("REGEX" /* REGEX */, value, startLine, startColumn);
  }
  scanString(startLine, startColumn) {
    this.advance();
    let value = "";
    while (!this.isAtEnd() && this.peek() !== '"') {
      if (this.peek() === "\\") {
        this.advance();
        const next = this.peek();
        switch (next) {
          case "n":
            value += "\n";
            break;
          case "t":
            value += "	";
            break;
          case "r":
            value += "\r";
            break;
          case "\\":
            value += "\\";
            break;
          case '"':
            value += '"';
            break;
          default:
            value += next;
        }
        this.advance();
      } else {
        value += this.peek();
        this.advance();
      }
    }
    if (this.isAtEnd()) {
      throw new Error(
        `Unterminated string at line ${startLine}, column ${startColumn}`
      );
    }
    this.advance();
    return this.makeToken("STRING" /* STRING */, value, startLine, startColumn);
  }
  scanNumber(startLine, startColumn) {
    let value = "";
    let hasDecimal = false;
    if (this.peek() === "-") {
      value += this.peek();
      this.advance();
    }
    while (!this.isAtEnd() && (this.isDigit(this.peek()) || this.peek() === ".")) {
      if (this.peek() === ".") {
        if (!this.isDigit(this.peekNext()))
          break;
        hasDecimal = true;
      }
      value += this.peek();
      this.advance();
    }
    return this.makeToken(
      hasDecimal ? "REAL" /* REAL */ : "INTEGER" /* INTEGER */,
      value,
      startLine,
      startColumn
    );
  }
  scanIdentifierOrKeyword(startLine, startColumn) {
    let value = "";
    const inDottedName = this.position >= 2 && this.input[this.position - 1] === "." && /[A-Za-z0-9_\-]/.test(this.input[this.position - 2]);
    if (this.peek() === "a") {
      const next = this.peekNext();
      if (next === "t" || next === "c") {
        const prefix = this.peek() + this.peekNext();
        const tempPos = this.position;
        this.position += 2;
        if (!this.isAtEnd() && this.isDigit(this.peek())) {
          let code = prefix;
          while (!this.isAtEnd() && this.isDigit(this.peek())) {
            code += this.peek();
            this.advance();
          }
          while (!this.isAtEnd() && this.peek() === "." && this.isDigit(this.peekNext())) {
            code += this.peek();
            this.advance();
            while (!this.isAtEnd() && this.isDigit(this.peek())) {
              code += this.peek();
              this.advance();
            }
          }
          return this.makeToken(
            next === "t" ? "AT_CODE" /* AT_CODE */ : "AC_CODE" /* AC_CODE */,
            code,
            startLine,
            startColumn
          );
        }
        this.position = tempPos;
      }
    }
    if (this.peek() === "i" && this.peekNext() === "d") {
      const tempPos = this.position;
      this.position += 2;
      if (!this.isAtEnd() && this.isDigit(this.peek())) {
        let code = "id";
        while (!this.isAtEnd() && this.isDigit(this.peek())) {
          code += this.peek();
          this.advance();
        }
        while (!this.isAtEnd() && this.peek() === "." && this.isDigit(this.peekNext())) {
          code += this.peek();
          this.advance();
          while (!this.isAtEnd() && this.isDigit(this.peek())) {
            code += this.peek();
            this.advance();
          }
        }
        return this.makeToken("ID_CODE" /* ID_CODE */, code, startLine, startColumn);
      }
      this.position = tempPos;
    }
    while (!this.isAtEnd() && this.isIdentifierPart(this.peek())) {
      value += this.peek();
      this.advance();
    }
    if (/^[A-Z][A-Z0-9_]*$/.test(value) && this.peek() === "<" && /[A-Z]/.test(this.peekNext())) {
      let depth = 0;
      let generic = "";
      let p = this.position;
      while (p < this.input.length) {
        const c = this.input[p];
        if (c === "<")
          depth++;
        else if (c === ">")
          depth--;
        else if (!/[A-Z0-9_,\s]/.test(c))
          break;
        generic += c;
        p++;
        if (depth === 0)
          break;
      }
      if (depth === 0 && generic.endsWith(">")) {
        while (this.position < p)
          this.advance();
        value += generic.replace(/\s+/g, "");
        return this.makeToken("IDENTIFIER" /* IDENTIFIER */, value, startLine, startColumn);
      }
    }
    const type = inDottedName ? "IDENTIFIER" /* IDENTIFIER */ : this.getKeywordType(value);
    return this.makeToken(type, value, startLine, startColumn);
  }
  getKeywordType(value) {
    const lower = value.toLowerCase();
    switch (lower) {
      case "for_all":
        return "FOR_ALL" /* FOR_ALL */;
      case "there_exists":
        return "THERE_EXISTS" /* THERE_EXISTS */;
      case "exists":
        return "EXISTS" /* EXISTS */;
      case "implies":
        return "IMPLIES" /* IMPLIES */;
      case "and":
        return "AND" /* AND */;
      case "or":
        return "OR" /* OR */;
      case "xor":
        return "XOR" /* XOR */;
      case "not":
        return "NOT" /* NOT */;
      case "in":
        return "IN" /* IN */;
      default:
        break;
    }
    const upper = value.toUpperCase();
    switch (upper) {
      case "ARCHETYPE":
        return "ARCHETYPE" /* ARCHETYPE */;
      case "TEMPLATE":
        return "TEMPLATE" /* TEMPLATE */;
      case "OPERATIONAL_TEMPLATE":
        return "OPERATIONAL_TEMPLATE" /* OPERATIONAL_TEMPLATE */;
      case "TEMPLATE_OVERLAY":
        return "TEMPLATE_OVERLAY" /* TEMPLATE_OVERLAY */;
      case "LANGUAGE":
        return "LANGUAGE" /* LANGUAGE */;
      case "DESCRIPTION":
        return "DESCRIPTION" /* DESCRIPTION */;
      case "DEFINITION":
        return "DEFINITION" /* DEFINITION */;
      case "RULES":
        return "RULES" /* RULES */;
      case "TERMINOLOGY":
        return "TERMINOLOGY" /* TERMINOLOGY */;
      case "ONTOLOGY":
        return "ONTOLOGY" /* ONTOLOGY */;
      case "ANNOTATIONS":
        return "ANNOTATIONS" /* ANNOTATIONS */;
      case "RM_OVERLAY":
        return "RM_OVERLAY" /* RM_OVERLAY */;
      case "COMPONENT_TERMINOLOGIES":
        return "COMPONENT_TERMINOLOGIES" /* COMPONENT_TERMINOLOGIES */;
      case "MATCHES":
        return "MATCHES" /* MATCHES */;
      case "OCCURRENCES":
        return "OCCURRENCES" /* OCCURRENCES */;
      case "CARDINALITY":
        return "CARDINALITY" /* CARDINALITY */;
      case "EXISTENCE":
        return "EXISTENCE" /* EXISTENCE */;
      case "SPECIALIZE":
        return "SPECIALIZE" /* SPECIALIZE */;
      case "USE_ARCHETYPE":
      case "USE":
        return "IDENTIFIER" /* IDENTIFIER */;
      case "ALLOW_ARCHETYPE":
        return "IDENTIFIER" /* IDENTIFIER */;
      case "INCLUDE":
      case "EXCLUDE":
      case "ORDERED":
      case "UNORDERED":
      case "UNIQUE":
        return "IDENTIFIER" /* IDENTIFIER */;
      default:
        return "IDENTIFIER" /* IDENTIFIER */;
    }
  }
  skipWhitespaceAndComments() {
    while (!this.isAtEnd()) {
      const char = this.peek();
      if (char === " " || char === "	" || char === "\r") {
        this.advance();
        continue;
      }
      if (char === "\n") {
        this.advance();
        this.line++;
        this.column = 1;
        continue;
      }
      if (char === "-" && this.peekNext() === "-") {
        while (!this.isAtEnd() && this.peek() !== "\n") {
          this.advance();
        }
        continue;
      }
      break;
    }
  }
  isAtEnd() {
    return this.position >= this.input.length;
  }
  /**
   * `{` then, on the next line, a whole `/regex/` (not a differential path
   * such as `/data[id2]/items matches {`).
   */
  regexOnOwnLine() {
    let i = this.position - 1;
    while (i >= 0 && /\s/.test(this.input[i]))
      i--;
    if (i < 0 || this.input[i] !== "{")
      return false;
    const end = this.input.indexOf("\n", this.position);
    const line = this.input.slice(this.position, end < 0 ? void 0 : end);
    return /^\/(?:[^/\\]|\\.)*\/\s*[,;}]?\s*$/.test(line);
  }
  charBefore() {
    if (this.position <= 0)
      return "";
    return this.input[this.position - 1];
  }
  previousCharsMatch(length, text) {
    const start = this.position - length;
    if (start < 0)
      return false;
    return this.input.slice(start, this.position) === text;
  }
  peek() {
    if (this.isAtEnd())
      return "\0";
    return this.input[this.position];
  }
  peekNext() {
    if (this.position + 1 >= this.input.length)
      return "\0";
    return this.input[this.position + 1];
  }
  advance() {
    const char = this.input[this.position];
    this.position++;
    this.column++;
    return char;
  }
  isDigit(char) {
    return char >= "0" && char <= "9";
  }
  isAlpha(char) {
    return char >= "a" && char <= "z" || char >= "A" && char <= "Z";
  }
  isAlphaNumeric(char) {
    return this.isAlpha(char) || this.isDigit(char);
  }
  isUnicodeLetter(char) {
    return char.length === 1 && /\p{L}/u.test(char);
  }
  isIdentifierStart(char) {
    return this.isAlpha(char) || char === "_" || this.isUnicodeLetter(char);
  }
  isIdentifierPart(char) {
    return this.isAlphaNumeric(char) || char === "_" || char === "-" || char === "?" || char === "X" || this.isUnicodeLetter(char);
  }
  makeToken(type, value, line, column) {
    return { type, value, line, column };
  }
};

// parser/odin_parser.ts
var OdinParser = class {
  tokens;
  position = 0;
  constructor(tokens) {
    this.tokens = tokens;
  }
  /**
   * Parse ODIN text from tokens (single value or top-level `name = <...>` assignments).
   */
  parse() {
    this.skipWhitespace();
    if (this.isTopLevelAssignment()) {
      return this.parseTopLevelAssignments();
    }
    return this.parseValue();
  }
  isTopLevelAssignment() {
    return this.isIdentifierLike() && this.checkAhead("EQUALS" /* EQUALS */, 1);
  }
  parseTopLevelAssignments() {
    const root = {};
    while (!this.isAtEnd()) {
      this.skipWhitespace();
      if (!this.isIdentifierLike() || !this.checkAhead("EQUALS" /* EQUALS */, 1)) {
        break;
      }
      const attr = this.advance();
      this.skipWhitespace();
      this.consume("EQUALS" /* EQUALS */, "Expected '=' after attribute name");
      this.skipWhitespace();
      root[attr.value] = this.parseValue();
      this.skipWhitespace();
    }
    return root;
  }
  parseValue() {
    this.skipWhitespace();
    if (this.check("URI" /* URI */)) {
      return this.advance().value;
    }
    if (this.check("LANGLE" /* LANGLE */)) {
      return this.parseObjectBlock();
    }
    return this.parsePrimitive();
  }
  parseObjectBlock() {
    this.consume("LANGLE" /* LANGLE */, "Expected '<' to start object block");
    if (this.check("RANGLE" /* RANGLE */)) {
      this.advance();
      return {};
    }
    if (this.check("IDENTIFIER" /* IDENTIFIER */) && this.checkAhead("COLON" /* COLON */, 1) && this.checkAhead("SLASH" /* SLASH */, 2)) {
      let uri = "";
      let prev;
      while (!this.check("RANGLE" /* RANGLE */) && !this.isAtEnd()) {
        const t = this.advance();
        if (prev && prev.line !== t.line)
          break;
        uri += t.value;
        prev = t;
      }
      this.consume("RANGLE" /* RANGLE */, "Expected '>' to close URI");
      return uri;
    }
    if (this.isPrimitive()) {
      return this.parsePrimitiveList();
    }
    if (this.check("PIPE" /* PIPE */)) {
      return this.parseInterval();
    }
    if (this.checkAhead("LBRACKET" /* LBRACKET */) && !this.looksLikeKeyedObjectBlock()) {
      const code = this.parseBracketedCode();
      this.consume("RANGLE" /* RANGLE */, "Expected '>'");
      return code;
    }
    return this.parseMixedObjectBody();
  }
  /** ODIN object with `["key"] = <>` entries and/or `attr = <>` pairs. */
  parseMixedObjectBody() {
    const obj = {};
    while (!this.check("RANGLE" /* RANGLE */) && !this.isAtEnd()) {
      this.skipWhitespace();
      if (this.check("RANGLE" /* RANGLE */))
        break;
      if (this.check("LBRACKET" /* LBRACKET */) && this.looksLikeKeyedObjectBlock()) {
        this.consume("LBRACKET" /* LBRACKET */, "Expected '['");
        let key = "";
        while (!this.check("RBRACKET" /* RBRACKET */) && !this.isAtEnd()) {
          key += this.advance().value;
        }
        key = key.replace(/^["']|["']$/g, "");
        this.consume("RBRACKET" /* RBRACKET */, "Expected ']'");
        this.skipWhitespace();
        this.consume("EQUALS" /* EQUALS */, "Expected '='");
        this.skipWhitespace();
        obj[key] = this.parseValue();
        continue;
      }
      if (this.isIdentifierLike() && this.checkAhead("EQUALS" /* EQUALS */, 1)) {
        const attr = this.advance();
        this.skipWhitespace();
        this.consume("EQUALS" /* EQUALS */, "Expected '='");
        this.skipWhitespace();
        obj[attr.value] = this.parseValue();
        continue;
      }
      break;
    }
    this.consume("RANGLE" /* RANGLE */, "Expected '>' to close object block");
    return obj;
  }
  parseAttributeValuePairs() {
    const obj = {};
    while (!this.check("RANGLE" /* RANGLE */) && !this.isAtEnd()) {
      this.skipWhitespace();
      if (this.check("RANGLE" /* RANGLE */))
        break;
      const token = this.peek();
      const isValidAttributeName = token.type === "IDENTIFIER" /* IDENTIFIER */ || token.type === "DESCRIPTION" /* DESCRIPTION */ || token.type === "LANGUAGE" /* LANGUAGE */ || token.type === "DEFINITION" /* DEFINITION */ || token.type === "TERMINOLOGY" /* TERMINOLOGY */ || token.type === "ARCHETYPE" /* ARCHETYPE */ || token.type === "RULES" /* RULES */ || token.type === "ANNOTATIONS" /* ANNOTATIONS */;
      if (!isValidAttributeName) {
        break;
      }
      const isAttribute = this.checkAhead("EQUALS" /* EQUALS */, 1);
      if (!isAttribute) {
        break;
      }
      const attr = this.advance();
      this.skipWhitespace();
      this.consume("EQUALS" /* EQUALS */, "Expected '=' after attribute name");
      this.skipWhitespace();
      const value = this.parseValue();
      obj[attr.value] = value;
      this.skipWhitespace();
    }
    this.consume("RANGLE" /* RANGLE */, "Expected '>' to close object block");
    return obj;
  }
  looksLikeKeyedObjectBlock() {
    let i = this.position + 1;
    while (i < this.tokens.length && this.tokens[i].type !== "RBRACKET" /* RBRACKET */) {
      i++;
    }
    if (i >= this.tokens.length)
      return false;
    return this.tokens[i + 1]?.type === "EQUALS" /* EQUALS */;
  }
  parseBracketedCode() {
    this.consume("LBRACKET" /* LBRACKET */, "Expected '['");
    let code = "";
    while (!this.check("RBRACKET" /* RBRACKET */) && !this.isAtEnd()) {
      code += this.advance().value;
    }
    this.consume("RBRACKET" /* RBRACKET */, "Expected ']'");
    return code.replace(/^["']|["']$/g, "");
  }
  parseKeyedList() {
    const obj = {};
    while (!this.check("RANGLE" /* RANGLE */) && !this.isAtEnd()) {
      this.skipWhitespace();
      if (this.check("RANGLE" /* RANGLE */))
        break;
      if (!this.check("LBRACKET" /* LBRACKET */))
        break;
      this.consume("LBRACKET" /* LBRACKET */, "Expected '[' for keyed object");
      let key = "";
      while (!this.check("RBRACKET" /* RBRACKET */) && !this.isAtEnd()) {
        key += this.advance().value;
      }
      key = key.replace(/^["']|["']$/g, "");
      this.consume("RBRACKET" /* RBRACKET */, "Expected ']' after key");
      this.skipWhitespace();
      this.consume("EQUALS" /* EQUALS */, "Expected '=' after key");
      this.skipWhitespace();
      obj[key] = this.parseValue();
      this.skipWhitespace();
    }
    this.consume("RANGLE" /* RANGLE */, "Expected '>' to close keyed list");
    return obj;
  }
  parsePrimitiveList() {
    const list = [];
    while (!this.check("RANGLE" /* RANGLE */) && !this.isAtEnd()) {
      this.skipWhitespace();
      if (this.check("RANGLE" /* RANGLE */))
        break;
      if (this.skipOpenListMarker())
        continue;
      list.push(this.parsePrimitive());
      this.skipWhitespace();
      if (this.check("COMMA" /* COMMA */)) {
        this.advance();
        this.skipWhitespace();
      }
    }
    this.consume("RANGLE" /* RANGLE */, "Expected '>' to close primitive list");
    return list.length === 1 ? list[0] : list;
  }
  skipOpenListMarker() {
    if (!this.check("ELLIPSIS" /* ELLIPSIS */))
      return false;
    this.advance();
    if (this.check("DOT" /* DOT */)) {
      this.advance();
    }
    this.skipWhitespace();
    if (this.check("COMMA" /* COMMA */)) {
      this.advance();
    }
    return true;
  }
  parseInterval() {
    this.consume("PIPE" /* PIPE */, "Expected '|' to start interval");
    const interval = {
      _type: "interval"
    };
    if (this.check("LANGLE" /* LANGLE */)) {
      this.advance();
      interval.lowerIncluded = false;
      if (!this.check("EQUALS" /* EQUALS */)) {
        interval.lower = this.parsePrimitiveValue();
      }
    } else if (this.check("IDENTIFIER" /* IDENTIFIER */) && this.peek().value === "undefined") {
      this.advance();
      interval.lowerUnbounded = true;
    } else {
      interval.lowerIncluded = true;
      interval.lower = this.parsePrimitiveValue();
    }
    if (this.check("ELLIPSIS" /* ELLIPSIS */)) {
      this.advance();
      if (this.check("RANGLE" /* RANGLE */) && this.checkAhead("PIPE" /* PIPE */)) {
        this.advance();
        interval.upperIncluded = false;
        interval.upper = this.parsePrimitiveValue();
      } else if (this.check("IDENTIFIER" /* IDENTIFIER */) && this.peek().value === "undefined") {
        this.advance();
        interval.upperUnbounded = true;
      } else {
        interval.upperIncluded = true;
        interval.upper = this.parsePrimitiveValue();
      }
    }
    this.consume("PIPE" /* PIPE */, "Expected '|' to close interval");
    return interval;
  }
  parsePrimitive() {
    return this.parsePrimitiveValue();
  }
  parsePrimitiveValue() {
    this.skipWhitespace();
    if (this.check("STRING" /* STRING */)) {
      return this.advance().value;
    }
    if (this.check("INTEGER" /* INTEGER */)) {
      return parseInt(this.advance().value);
    }
    if (this.check("REAL" /* REAL */)) {
      return parseFloat(this.advance().value);
    }
    if (this.check("IDENTIFIER" /* IDENTIFIER */)) {
      const value = this.advance().value.toLowerCase();
      if (value === "true")
        return true;
      if (value === "false")
        return false;
      if (value === "null" || value === "undefined")
        return null;
      return value;
    }
    throw this.error("Expected primitive value");
  }
  isPrimitive() {
    return this.check("STRING" /* STRING */) || this.check("INTEGER" /* INTEGER */) || this.check("REAL" /* REAL */) || this.check("IDENTIFIER" /* IDENTIFIER */) && ["true", "false", "null", "undefined"].includes(
      this.peek().value.toLowerCase()
    );
  }
  isIdentifierLike() {
    const token = this.peek();
    return token.type === "IDENTIFIER" /* IDENTIFIER */ || token.type === "DESCRIPTION" /* DESCRIPTION */ || token.type === "LANGUAGE" /* LANGUAGE */ || token.type === "DEFINITION" /* DEFINITION */ || token.type === "TERMINOLOGY" /* TERMINOLOGY */ || token.type === "ARCHETYPE" /* ARCHETYPE */ || token.type === "RULES" /* RULES */ || token.type === "ANNOTATIONS" /* ANNOTATIONS */;
  }
  // Token navigation helpers
  check(type) {
    if (this.isAtEnd())
      return false;
    return this.peek().type === type;
  }
  checkAhead(type, offset = 0) {
    const pos = this.position + offset;
    if (pos >= this.tokens.length)
      return false;
    return this.tokens[pos].type === type;
  }
  advance() {
    if (!this.isAtEnd())
      this.position++;
    return this.previous();
  }
  consume(type, message) {
    if (this.check(type))
      return this.advance();
    throw this.error(message);
  }
  peek() {
    return this.tokens[this.position];
  }
  previous() {
    return this.tokens[this.position - 1];
  }
  isAtEnd() {
    return this.position >= this.tokens.length || this.peek().type === "EOF" /* EOF */;
  }
  skipWhitespace() {
  }
  error(message) {
    const token = this.peek();
    return new Error(
      `Parse error at line ${token.line}, column ${token.column}: ${message}`
    );
  }
};

// parser/odin_aom_mapper.ts
function odinString(value) {
  if (typeof value === "string")
    return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  return void 0;
}
function terminologyCodeFromAdlString(adlCode) {
  const tc = new Terminology_code();
  const parts = adlCode.split("::");
  if (parts.length >= 2) {
    tc.terminology_id = String2.from(parts[0]);
    tc.code_string = String2.from(parts.slice(1).join("::"));
  } else {
    tc.code_string = String2.from(adlCode);
  }
  return tc;
}
function mapOriginalLanguage(languageData) {
  const raw = languageData.original_language;
  if (raw === void 0)
    return void 0;
  let code;
  if (typeof raw === "string") {
    code = odinString(raw);
  } else if (Array.isArray(raw) && raw.length > 0) {
    code = odinString(raw[0]);
  }
  if (!code)
    return void 0;
  return terminologyCodeFromAdlString(code);
}
function mapDescription(descriptionData) {
  const desc = new RESOURCE_DESCRIPTION();
  const bag = desc;
  if (descriptionData.original_author !== void 0) {
    bag.original_author = descriptionData.original_author;
  }
  if (descriptionData.details !== void 0) {
    bag.details = descriptionData.details;
  }
  if (descriptionData.other_details !== void 0) {
    bag.other_details = descriptionData.other_details;
  }
  const lifecycle = odinString(descriptionData.lifecycle_state);
  if (lifecycle) {
    desc.lifecycle_state = terminologyCodeFromAdlString(lifecycle);
  }
  const copyright = odinString(descriptionData.copyright);
  if (copyright) {
    bag.copyright = copyright;
  }
  return desc;
}
function mapTermDefinitions(termDefs) {
  const table = {};
  if (!termDefs || typeof termDefs !== "object" || Array.isArray(termDefs)) {
    return table;
  }
  const byLang = termDefs;
  for (const [lang, terms] of Object.entries(byLang)) {
    if (!terms || typeof terms !== "object" || Array.isArray(terms))
      continue;
    let termEntries = terms;
    if ("items" in termEntries && termEntries.items && typeof termEntries.items === "object" && !Array.isArray(termEntries.items)) {
      termEntries = termEntries.items;
    }
    table[lang] = {};
    for (const [code, termObj] of Object.entries(termEntries)) {
      if (!termObj || typeof termObj !== "object" || Array.isArray(termObj)) {
        continue;
      }
      const t = termObj;
      table[lang][code] = {
        text: odinString(t.text),
        description: odinString(t.description)
      };
    }
  }
  return table;
}
function applyTerminologyOdin(archetype, terminologyData) {
  const terminology = archetype.ontology ?? new ARCHETYPE_ONTOLOGY();
  const bag = terminology;
  if (terminologyData.term_definitions !== void 0) {
    bag.term_definitions = mapTermDefinitions(terminologyData.term_definitions);
  }
  if (terminologyData.term_bindings !== void 0) {
    bag.term_bindings = terminologyData.term_bindings;
  }
  if (terminologyData.value_sets !== void 0) {
    bag.value_sets = terminologyData.value_sets;
  }
  if (terminologyData.terminology_extracts !== void 0) {
    bag.terminology_extracts = terminologyData.terminology_extracts;
  }
  archetype.ontology = terminology;
  return terminology;
}

// parser/adl_primitive_literals.ts
var DURATION_ATOM = /^-?P(?:\d+(?:\.\d+)?Y)?(?:\d+(?:\.\d+)?M)?(?:\d+(?:\.\d+)?W)?(?:\d+(?:\.\d+)?D)?(?:T(?:\d+(?:\.\d+)?H)?(?:\d+(?:\.\d+)?M)?(?:\d+(?:\.\d+)?S)?)?$/i;
var DURATION_PATTERN = /^P(?:[YyMmWwDd]+(?:[Tt][HhMmSs]+)?|[Tt][HhMmSs]+)$/;
function isDurationPattern(text) {
  return DURATION_PATTERN.test(text.trim());
}
function isDurationAtom(text) {
  if (!DURATION_ATOM.test(text) || !/\d/.test(text))
    return false;
  if (/T/i.test(text) && !/T(?:\d+(?:\.\d+)?H)?(?:\d+(?:\.\d+)?M)?\d/i.test(text)) {
    return false;
  }
  return true;
}
function isDurationConstraint(expr) {
  const compact = expr.replace(/\s+/g, "");
  if (!compact)
    return false;
  const parts = compact.split("..");
  if (parts.length > 2)
    return false;
  return parts.every((part) => isDurationAtom(part.replace(/^(>=|<=|>|<)/, "")));
}
function parseDurationPatternConstraint(expr) {
  const trimmed = expr.trim();
  if (!trimmed)
    return void 0;
  if (trimmed.includes("/")) {
    const parts = trimmed.split("/");
    if (parts.length !== 2)
      return void 0;
    const left = parts[0].trim();
    const right = parts[1].trim();
    if (!isDurationPattern(left))
      return void 0;
    if (right.startsWith("|") && right.endsWith("|")) {
      const inner = right.slice(1, -1).trim();
      if (isDurationConstraint(inner)) {
        return { pattern: left, rangeExpr: inner };
      }
      return void 0;
    }
    if (isDurationAtom(right)) {
      return { pattern: left, rangeExpr: right };
    }
    return void 0;
  }
  if (isDurationPattern(trimmed))
    return { pattern: trimmed };
  if (isDurationAtom(trimmed))
    return { rangeExpr: trimmed };
  return void 0;
}
function parseDurationConstraint(expr) {
  if (!isDurationConstraint(expr))
    return void 0;
  const parts = expr.replace(/\s+/g, "").split("..");
  if (parts.length === 1) {
    const match = /^(>=|>|<=|<)?(.+)$/.exec(parts[0]);
    if (!match)
      return void 0;
    const atom = match[2];
    const op = match[1];
    if (!op) {
      return { lower: atom, upper: atom, lowerIncl: true, upperIncl: true };
    }
    if (op === ">" || op === ">=") {
      return { lower: atom, lowerIncl: op === ">=", upperIncl: false };
    }
    return { upper: atom, upperIncl: op === "<=", lowerIncl: false };
  }
  const lower = /^(>=|>)?(.+)$/.exec(parts[0]);
  const upper = /^(<=|<)?(.+)$/.exec(parts[1]);
  if (!lower || !upper)
    return void 0;
  return {
    lower: lower[2],
    upper: upper[2],
    lowerIncl: lower[1] !== ">",
    upperIncl: upper[1] !== "<"
  };
}

// parser/attribute_tuple_support.ts
var QUANTITY_COLUMNS = /* @__PURE__ */ new Set(["units", "magnitude", "precision"]);
function isQuantityTupleColumns(columns) {
  return columns.length > 0 && columns.every((c) => QUANTITY_COLUMNS.has(c));
}
function tupleColumnNames(tuple) {
  return (tuple.members ?? []).map((m) => m.rm_attribute_name);
}
function quantityItemsFromTuple(tuple) {
  const columns = tupleColumnNames(tuple);
  if (!isQuantityTupleColumns(columns))
    return [];
  const items = [];
  for (const row of tuple.tuples ?? []) {
    const item = quantityItemFromPrimitiveTuple(row, columns);
    if (item)
      items.push(item);
  }
  return items;
}
function quantityItemFromPrimitiveTuple(row, columns) {
  const members = row.members ?? [];
  const item = new C_QUANTITY_ITEM();
  for (let i = 0; i < columns.length; i++) {
    const col = columns[i];
    const cell = members[i];
    if (!cell)
      continue;
    if (col === "units") {
      const u = unitsFromConstraint(cell);
      if (u !== void 0)
        item.units = u;
    } else if (col === "magnitude") {
      item.magnitude = intervalFromConstraint(cell);
    } else if (col === "precision") {
      item.precision = intervalFromConstraint(cell);
    }
  }
  return item.units !== void 0 || item.magnitude || item.precision ? item : void 0;
}
function scaleListFromTuple(tuple) {
  const columns = tupleColumnNames(tuple);
  const valueIdx = columns.indexOf("value");
  const symbolIdx = columns.indexOf("symbol");
  if (valueIdx < 0 && symbolIdx < 0)
    return [];
  const items = [];
  for (const row of tuple.tuples ?? []) {
    const members = row.members ?? [];
    const entry = {};
    if (valueIdx >= 0) {
      const v = numericPointFromConstraint(members[valueIdx]);
      if (v !== void 0)
        entry.value = v;
    }
    if (symbolIdx >= 0) {
      const sym = terminologyFromConstraint(members[symbolIdx]);
      if (sym)
        entry.symbol = sym;
    }
    if (entry.value !== void 0 || entry.symbol) {
      items.push(entry);
    }
  }
  return items;
}
function ordinalListFromTuple(tuple) {
  const columns = tupleColumnNames(tuple);
  const valueIdx = columns.indexOf("value");
  const symbolIdx = columns.indexOf("symbol");
  if (valueIdx < 0 && symbolIdx < 0)
    return [];
  const items = [];
  for (const row of tuple.tuples ?? []) {
    const ord = new ORDINAL();
    const members = row.members ?? [];
    if (valueIdx >= 0) {
      const v = integerPointFromConstraint(members[valueIdx]) ?? numericPointFromConstraint(members[valueIdx]);
      if (v !== void 0)
        ord.value = v;
    }
    if (symbolIdx >= 0) {
      const sym = terminologyFromConstraint(members[symbolIdx]);
      if (sym)
        ord.symbol = sym;
    }
    if (ord.value !== void 0 || ord.symbol)
      items.push(ord);
  }
  return items;
}
function syncDomainListsFromAttributeTuples(host) {
  const tuples = host.attribute_tuples ?? [];
  if (!tuples.length)
    return;
  if (host instanceof C_QUANTITY || host.rm_type_name === "DV_QUANTITY") {
    const q = host;
    for (const tuple of tuples) {
      if (!isQuantityTupleColumns(tupleColumnNames(tuple)))
        continue;
      const items = quantityItemsFromTuple(tuple);
      if (items.length)
        q.list = items;
    }
  }
  if (host instanceof C_ORDINAL || host.rm_type_name === "DV_ORDINAL") {
    const o = host;
    for (const tuple of tuples) {
      const cols = tupleColumnNames(tuple);
      if (!cols.includes("value") && !cols.includes("symbol"))
        continue;
      const items = ordinalListFromTuple(tuple);
      if (items.length)
        o.list = items;
    }
  }
  if (host instanceof C_SCALE || host.rm_type_name === "DV_SCALE") {
    const s = host;
    for (const tuple of tuples) {
      const cols = tupleColumnNames(tuple);
      if (!cols.includes("value") && !cols.includes("symbol"))
        continue;
      const items = scaleListFromTuple(tuple);
      if (items.length)
        s.list = items;
    }
  }
}
function copyAttributeTuples(from, to) {
  if (from.attribute_tuples?.length) {
    to.attribute_tuples = from.attribute_tuples;
  }
}
function unitsFromConstraint(cell) {
  if (cell instanceof C_TERMINOLOGY_CODE) {
    return cell.constraint ?? cell.code_list?.[0];
  }
  if (!(cell instanceof C_PRIMITIVE_OBJECT))
    return void 0;
  const body = cell.item;
  if (body instanceof C_STRING) {
    const list = body.list;
    if (list && list.length > 0 && list[0] !== void 0)
      return list[0];
    return body.pattern && body.pattern !== "*" ? body.pattern : void 0;
  }
  return void 0;
}
function intervalFromConstraint(cell) {
  if (!(cell instanceof C_PRIMITIVE_OBJECT))
    return void 0;
  const body = cell.item;
  if (body instanceof C_STRING && body.pattern) {
    return parseIntervalPattern(body.pattern);
  }
  if (body instanceof C_INTEGER || body instanceof C_REAL) {
    const range = body.range;
    if (range)
      return range;
    const list = body.list;
    if (list?.length === 1) {
      return {
        lower: list[0],
        upper: list[0],
        lower_included: true,
        upper_included: true
      };
    }
  }
  return void 0;
}
function numericPointFromConstraint(cell) {
  if (!cell)
    return void 0;
  if (!(cell instanceof C_PRIMITIVE_OBJECT)) {
    if (cell instanceof C_COMPLEX_OBJECT) {
      const valueAttr = cell.attributes?.find((a) => a.rm_attribute_name === "value");
      const child = valueAttr?.children?.[0];
      return numericPointFromConstraint(child);
    }
    return void 0;
  }
  const body = cell.item;
  if (body instanceof C_REAL) {
    const list = body.list;
    if (list?.length)
      return list[0];
    const range = body.range;
    if (range?.lower !== void 0 && range.lower === range.upper) {
      return range.lower;
    }
  }
  if (body instanceof C_STRING && body.pattern) {
    const interval = parseIntervalPattern(body.pattern);
    if (interval?.lower !== void 0 && interval.lower === interval.upper) {
      return interval.lower;
    }
    const n = Number(body.pattern);
    return Number.isFinite(n) ? n : void 0;
  }
  return integerPointFromConstraint(cell);
}
function integerPointFromConstraint(cell) {
  if (!cell)
    return void 0;
  if (!(cell instanceof C_PRIMITIVE_OBJECT))
    return void 0;
  const body = cell.item;
  if (body instanceof C_INTEGER || body instanceof C_REAL) {
    const list = body.list;
    if (list?.length)
      return list[0];
    const range = body.range;
    if (range?.lower !== void 0 && range.lower === range.upper) {
      return range.lower;
    }
  }
  if (body instanceof C_STRING && body.pattern) {
    const interval = parseIntervalPattern(body.pattern);
    if (interval?.lower !== void 0 && interval.lower === interval.upper) {
      return interval.lower;
    }
    const n = Number(body.pattern);
    return Number.isFinite(n) ? n : void 0;
  }
  return void 0;
}
function terminologyFromConstraint(cell) {
  if (!cell)
    return void 0;
  if (cell instanceof C_TERMINOLOGY_CODE) {
    const code = cell.constraint ?? cell.code_list?.[0];
    if (!code)
      return void 0;
    const tid = cell.terminology_id ?? "local";
    return CODE_PHRASE.from(tid, code);
  }
  if (cell instanceof C_COMPLEX_OBJECT) {
    const defAttr = cell.attributes?.find((a) => a.rm_attribute_name === "defining_code");
    const child = defAttr?.children?.[0];
    if (child)
      return terminologyFromConstraint(child);
  }
  if (cell instanceof C_PRIMITIVE_OBJECT) {
    const nested = cell.children?.[0];
    if (nested)
      return terminologyFromConstraint(nested);
  }
  return void 0;
}
function parseIntervalPattern(expr) {
  const t = expr.trim();
  if (!t || t === "*")
    return void 0;
  const interval = {};
  const range = /^(.*?)\.\.(<)?(.*)$/.exec(t);
  if (range) {
    const lowerPart = range[1].trim();
    const exclusiveUpper = range[2] === "<";
    const upperPart = range[3].trim();
    if (!lowerPart || lowerPart === "*") {
      interval.lower_unbounded = true;
    } else if (lowerPart.startsWith(">")) {
      interval.lower_included = false;
      interval.lower = parseFloat(lowerPart.slice(1));
    } else {
      interval.lower_included = true;
      interval.lower = parseFloat(lowerPart);
    }
    if (!upperPart || upperPart === "*") {
      interval.upper_unbounded = true;
    } else if (exclusiveUpper || upperPart.startsWith("<")) {
      interval.upper_included = false;
      interval.upper = parseFloat(
        exclusiveUpper ? upperPart : upperPart.slice(1)
      );
    } else {
      interval.upper_included = true;
      interval.upper = parseFloat(upperPart);
    }
    return interval;
  }
  const ge = /^>=(.+)$/.exec(t);
  if (ge) {
    interval.lower = parseFloat(ge[1]);
    interval.lower_included = true;
    interval.upper_unbounded = true;
    return interval;
  }
  const gt = /^>(.+)$/.exec(t);
  if (gt) {
    interval.lower = parseFloat(gt[1]);
    interval.lower_included = false;
    interval.upper_unbounded = true;
    return interval;
  }
  const le = /^<=(.+)$/.exec(t);
  if (le) {
    interval.upper = parseFloat(le[1]);
    interval.upper_included = true;
    interval.lower_unbounded = true;
    return interval;
  }
  const lt = /^<(.+)$/.exec(t);
  if (lt) {
    interval.upper = parseFloat(lt[1]);
    interval.upper_included = false;
    interval.lower_unbounded = true;
    return interval;
  }
  const exact = /^-?\d+(?:\.\d+)?$/.exec(t);
  if (exact) {
    const n = parseFloat(exact[0]);
    interval.lower = n;
    interval.upper = n;
    interval.lower_included = true;
    interval.upper_included = true;
    return interval;
  }
  return void 0;
}
function buildOrdinalAttributeTuple(items) {
  if (!items.length)
    return void 0;
  const tuple = new C_ATTRIBUTE_TUPLE();
  tuple.members = ["value", "symbol"].map((name) => {
    const a = new C_SINGLE_ATTRIBUTE();
    a.rm_attribute_name = name;
    return a;
  });
  tuple.tuples = items.map((item) => {
    const row = new C_PRIMITIVE_TUPLE();
    row.members = [
      item.value !== void 0 ? integerConstraintObject(item.value) : new C_PRIMITIVE_OBJECT(),
      item.symbol ? terminologyConstraintObject(item.symbol) : new C_PRIMITIVE_OBJECT()
    ];
    return row;
  });
  return tuple;
}
function integerConstraintObject(value) {
  const prim = new C_PRIMITIVE_OBJECT();
  prim.rm_type_name = "Integer";
  const item = new C_INTEGER();
  item.list = [value];
  prim.item = item;
  return prim;
}
function terminologyConstraintObject(code) {
  const term = new C_TERMINOLOGY_CODE();
  term.rm_type_name = "CODE_PHRASE";
  term.constraint = code.code_string;
  term.terminology_id = code.terminology_id?.value ?? "local";
  return term;
}

// parser/cadl_parser.ts
var CONSTRAINT_STATUS_NAMES = ["required", "extensible", "preferred", "example"];
var CadlParser = class {
  tokens;
  position = 0;
  constructor(tokens) {
    this.tokens = tokens;
  }
  /**
   * Parse root c_object (complex, use archetype, allow archetype).
   */
  parseComplexObject() {
    const obj = this.isUseArchetype() ? this.parseCArchetypeRoot() : this.parseComplexObjectBody(new C_COMPLEX_OBJECT());
    this.skipComments();
    if (!this.isAtEnd() && this.peek().type !== "EOF" /* EOF */) {
      throw this.error(
        `Unexpected token after definition: ${this.peek().value}`
      );
    }
    return obj;
  }
  parseComplexObjectBody(cObject) {
    const typeId = this.consume("IDENTIFIER" /* IDENTIFIER */, "Expected type identifier");
    if (!/^[A-Z]/.test(typeId.value)) {
      throw this.error(`Unexpected token: ${typeId.value}`);
    }
    cObject.rm_type_name = typeId.value;
    if (this.check("LBRACKET" /* LBRACKET */)) {
      this.advance();
      const nodeIdToken = this.peek();
      if (nodeIdToken.type === "ID_CODE" /* ID_CODE */ || nodeIdToken.type === "AT_CODE" /* AT_CODE */) {
        cObject.node_id = this.advance().value;
      } else {
        throw this.error("Expected node id code (id1, at0000, etc.)");
      }
      this.consume("RBRACKET" /* RBRACKET */, "Expected ']' after node id");
    }
    if (this.check("OCCURRENCES" /* OCCURRENCES */)) {
      this.parseOccurrences(cObject);
    }
    if (this.check("MATCHES" /* MATCHES */)) {
      this.advance();
      this.consume("LBRACE" /* LBRACE */, "Expected '{' after matches");
      while (!this.check("RBRACE" /* RBRACE */) && !this.isAtEnd()) {
        this.skipComments();
        if (this.check("LBRACKET" /* LBRACKET */)) {
          const tuple = this.tryParseAttributeTuple();
          if (tuple) {
            if (!cObject.attribute_tuples)
              cObject.attribute_tuples = [];
            cObject.attribute_tuples.push(tuple);
            continue;
          }
          this.skipTupleAttribute();
          continue;
        }
        const posBefore = this.position;
        const attribute = this.parseAttribute();
        if (attribute) {
          if (!cObject.attributes)
            cObject.attributes = [];
          cObject.attributes.push(
            asRmContainer(attribute, cObject.rm_type_name)
          );
        } else if (this.position === posBefore) {
          this.rejectUnexpectedInMatches();
        }
      }
      this.consume("RBRACE" /* RBRACE */, "Expected '}' to close matches block");
    }
    if (cObject.rm_type_name === "DV_QUANTITY") {
      return this.reifyQuantity(cObject);
    }
    if (cObject.rm_type_name === "DV_ORDINAL") {
      return this.reifyOrdinal(cObject);
    }
    if (cObject.rm_type_name === "DV_SCALE") {
      return this.reifyScale(cObject);
    }
    syncDomainListsFromAttributeTuples(cObject);
    return cObject;
  }
  parseCArchetypeRoot() {
    if (this.checkIdentifier("use_archetype")) {
      this.advance();
    } else {
      this.consumeKeyword("use");
      this.consumeKeyword("archetype");
    }
    const root = new C_ARCHETYPE_ROOT();
    return this.parseArchetypeRootTail(root);
  }
  parseArchetypeRootTail(root) {
    const typeId = this.consume("IDENTIFIER" /* IDENTIFIER */, "Expected type identifier");
    root.rm_type_name = typeId.value;
    this.consume("LBRACKET" /* LBRACKET */, "Expected '['");
    const nodeIdToken = this.peek();
    if (nodeIdToken.type === "ID_CODE" /* ID_CODE */ || nodeIdToken.type === "AT_CODE" /* AT_CODE */) {
      root.node_id = this.advance().value;
    } else if (!this.check("COMMA" /* COMMA */) && !this.check("RBRACKET" /* RBRACKET */)) {
      throw this.error("Expected node id code (id1, at0000, etc.)");
    }
    if (this.check("COMMA" /* COMMA */)) {
      this.advance();
      root.archetype_ref = this.consumeArchetypeRef();
    }
    this.consume("RBRACKET" /* RBRACKET */, "Expected ']'");
    if (this.check("OCCURRENCES" /* OCCURRENCES */)) {
      this.parseOccurrences(root);
    }
    if (this.check("MATCHES" /* MATCHES */)) {
      this.advance();
      this.consume("LBRACE" /* LBRACE */, "Expected '{'");
      while (!this.check("RBRACE" /* RBRACE */) && !this.isAtEnd()) {
        this.skipComments();
        if (this.check("LBRACKET" /* LBRACKET */)) {
          const tuple = this.tryParseAttributeTuple();
          if (tuple) {
            if (!root.attribute_tuples)
              root.attribute_tuples = [];
            root.attribute_tuples.push(tuple);
            continue;
          }
          this.skipTupleAttribute();
          continue;
        }
        const posBefore = this.position;
        const attribute = this.parseAttribute();
        if (attribute) {
          if (!root.attributes)
            root.attributes = [];
          root.attributes.push(asRmContainer(attribute, root.rm_type_name));
        } else if (this.position === posBefore) {
          this.rejectUnexpectedInMatches();
        }
      }
      this.consume("RBRACE" /* RBRACE */, "Expected '}'");
    }
    syncDomainListsFromAttributeTuples(root);
    return root;
  }
  isKeywordAttributeName() {
    const v = this.peek()?.value ?? "";
    if (!/^[a-z_][a-z0-9_]*$/.test(v))
      return false;
    const next = this.peekAhead(1)?.type;
    return next === "MATCHES" /* MATCHES */ || next === "EXISTENCE" /* EXISTENCE */ || next === "CARDINALITY" /* CARDINALITY */;
  }
  /** ADL2 `use_archetype` (single token) or legacy `use archetype`. */
  isUseArchetype() {
    if (this.checkIdentifier("use_archetype"))
      return true;
    return this.checkKeyword("use") && this.peekAhead(1)?.value.toLowerCase() === "archetype";
  }
  isAllowArchetype() {
    if (this.checkIdentifier("allow_archetype"))
      return true;
    return this.checkKeyword("allow") && this.peekAhead(1)?.value.toLowerCase() === "archetype";
  }
  checkIdentifier(name) {
    return this.check("IDENTIFIER" /* IDENTIFIER */) && this.peek().value.toLowerCase() === name.toLowerCase();
  }
  parseArchetypeSlotAsComplex() {
    if (this.checkIdentifier("allow_archetype")) {
      this.advance();
    } else {
      this.consumeKeyword("allow");
      this.consumeKeyword("archetype");
    }
    const slot = new ARCHETYPE_SLOT();
    const typeId = this.consume("IDENTIFIER" /* IDENTIFIER */, "Expected type identifier");
    slot.rm_type_name = typeId.value;
    if (this.check("LBRACKET" /* LBRACKET */)) {
      this.advance();
      const nodeIdToken = this.peek();
      if (nodeIdToken.type === "ID_CODE" /* ID_CODE */ || nodeIdToken.type === "AT_CODE" /* AT_CODE */) {
        slot.node_id = this.advance().value;
      } else if (!this.check("RBRACKET" /* RBRACKET */)) {
        throw this.error("Expected node id code (id1, at0000, etc.)");
      }
      this.consume("RBRACKET" /* RBRACKET */, "Expected ']'");
    }
    if (this.check("OCCURRENCES" /* OCCURRENCES */)) {
      this.parseOccurrences(slot);
    }
    if (this.check("MATCHES" /* MATCHES */)) {
      this.advance();
      this.consume("LBRACE" /* LBRACE */, "Expected '{'");
      while (!this.check("RBRACE" /* RBRACE */) && !this.isAtEnd()) {
        if (this.checkKeyword("include")) {
          this.parseIncludeExclude(slot, "includes");
        } else if (this.checkKeyword("exclude")) {
          this.parseIncludeExclude(slot, "excludes");
        } else {
          throw this.error(`Unexpected token in archetype slot: ${this.peek().value}`);
        }
      }
      this.consume("RBRACE" /* RBRACE */, "Expected '}'");
    }
    return slot;
  }
  skipIncludeExcludeBlock() {
    this.advance();
    while (!this.check("RBRACE" /* RBRACE */) && !this.isAtEnd()) {
      if (this.check("IDENTIFIER" /* IDENTIFIER */) && this.checkAhead("MATCHES" /* MATCHES */, 1)) {
        this.advance();
        if (this.check("MATCHES" /* MATCHES */))
          this.advance();
        if (this.check("LBRACE" /* LBRACE */)) {
          this.advance();
          while (!this.check("RBRACE" /* RBRACE */) && !this.isAtEnd()) {
            this.advance();
          }
          if (this.check("RBRACE" /* RBRACE */))
            this.advance();
        }
      } else {
        this.advance();
      }
    }
  }
  /**
   * A differential-path segment. Section keywords (`description`, `language`)
   * are RM attribute names inside a path; `matches` / `existence` /
   * `cardinality` / `occurrences` end the path.
   */
  isDifferentialPathToken() {
    if (this.check("SLASH" /* SLASH */) || this.check("IDENTIFIER" /* IDENTIFIER */) || this.check("LBRACKET" /* LBRACKET */) || this.check("RBRACKET" /* RBRACKET */) || this.check("ID_CODE" /* ID_CODE */) || this.check("AT_CODE" /* AT_CODE */) || this.check("AC_CODE" /* AC_CODE */) || this.check("DOT" /* DOT */) || this.check("INTEGER" /* INTEGER */)) {
      return true;
    }
    const t = this.peek();
    if (!t || t.type === "MATCHES" /* MATCHES */ || t.type === "EXISTENCE" /* EXISTENCE */ || t.type === "CARDINALITY" /* CARDINALITY */ || t.type === "OCCURRENCES" /* OCCURRENCES */ || t.type === "EOF" /* EOF */) {
      return false;
    }
    return /^[A-Za-z_][A-Za-z0-9_]*$/.test(t.value);
  }
  /**
   * Specialised differential path attribute:
   *   /items[id6]/value matches { … }
   *   /activities[id2]/description[id10]/items[id63]/value matches { … }
   * Stored with rm_attribute_name equal to the path string.
   */
  parsePathAttribute() {
    let path = "";
    while (this.isDifferentialPathToken()) {
      path += this.advance().value;
    }
    let attribute = new C_SINGLE_ATTRIBUTE();
    attribute.rm_attribute_name = path;
    if (this.check("EXISTENCE" /* EXISTENCE */)) {
      const existence = this.parseExistence();
      attribute.existence = existence;
    }
    if (this.check("CARDINALITY" /* CARDINALITY */)) {
      const card = this.parseCardinality();
      if (!(attribute instanceof C_MULTIPLE_ATTRIBUTE)) {
        const multi = new C_MULTIPLE_ATTRIBUTE();
        multi.rm_attribute_name = attribute.rm_attribute_name;
        multi.existence = attribute.existence;
        attribute = multi;
      }
      attribute.cardinality = card;
    }
    if (this.check("MATCHES" /* MATCHES */)) {
      this.advance();
      this.consume("LBRACE" /* LBRACE */, "Expected '{' after matches in path attribute");
      while (!this.check("RBRACE" /* RBRACE */) && !this.isAtEnd()) {
        this.skipComments();
        while (this.check("COMMA" /* COMMA */))
          this.advance();
        if (this.check("RBRACE" /* RBRACE */))
          break;
        const posBefore = this.position;
        if (this.isSiblingOrder()) {
          this.pushAttributeChild(attribute, this.parseOrderedChildObject());
          continue;
        }
        const termChild = this.tryParseTerminologyConstraint();
        if (termChild) {
          this.pushAttributeChild(attribute, termChild);
          continue;
        }
        const intervalChild = this.tryParseIntervalConstraint();
        if (intervalChild) {
          this.pushAttributeChild(attribute, intervalChild);
          this.maybeApplyAssumedValueSuffix(intervalChild);
          continue;
        }
        const regexChild = this.tryParseRegexConstraint();
        if (regexChild) {
          this.pushAttributeChild(attribute, regexChild);
          this.maybeApplyAssumedValueSuffix(regexChild);
          continue;
        }
        const stringChild = this.tryParseStringConstraint();
        if (stringChild) {
          this.pushAttributeChild(attribute, stringChild);
          this.maybeApplyAssumedValueSuffix(stringChild);
          continue;
        }
        const numChild = this.tryParseNumericConstraint();
        if (numChild) {
          this.pushAttributeChild(attribute, numChild);
          this.maybeApplyAssumedValueSuffix(numChild);
          continue;
        }
        const literalChild = this.tryParseLiteralPrimitiveConstraint();
        if (literalChild) {
          this.pushAttributeChild(attribute, literalChild);
          this.maybeApplyAssumedValueSuffix(literalChild);
          continue;
        }
        const child = this.parseChildObject();
        if (child) {
          this.pushAttributeChild(attribute, child);
        } else if (this.position === posBefore) {
          this.rejectUnexpectedInMatches();
        }
      }
      this.consume("RBRACE" /* RBRACE */, "Expected '}' to close path attribute matches");
    }
    return attribute;
  }
  parseIncludeExclude(slot, field) {
    this.advance();
    const list = slot[field] ?? [];
    while (!this.check("RBRACE" /* RBRACE */) && !this.checkKeyword("include") && !this.checkKeyword("exclude") && !this.isAtEnd()) {
      this.skipComments();
      const constraint = new ARCHETYPE_ID_CONSTRAINT();
      const str = new C_STRING();
      if (this.check("IDENTIFIER" /* IDENTIFIER */) && this.peek().value.toLowerCase() === "archetype_id") {
        this.advance();
        if (this.check("SLASH" /* SLASH */)) {
          this.advance();
          if (this.check("IDENTIFIER" /* IDENTIFIER */) && this.peek().value.toLowerCase() === "value") {
            this.advance();
          }
        }
        this.consume("MATCHES" /* MATCHES */, "Expected 'matches' after archetype_id/value");
        this.consume("LBRACE" /* LBRACE */, "Expected '{' after matches");
        if (this.check("REGEX" /* REGEX */)) {
          str.pattern = this.advance().value;
        } else if (this.check("STRING" /* STRING */)) {
          str.pattern = this.advance().value;
        } else {
          throw this.error(
            "Expected archetype id regex or string constraint"
          );
        }
        this.consume("RBRACE" /* RBRACE */, "Expected '}' to close archetype id constraint");
      } else if (this.check("REGEX" /* REGEX */)) {
        str.pattern = this.advance().value;
      } else if (this.check("STRING" /* STRING */)) {
        str.pattern = this.advance().value;
      } else if (this.check("IDENTIFIER" /* IDENTIFIER */)) {
        str.pattern = this.advance().value;
      } else {
        throw this.error("Expected archetype id constraint");
      }
      constraint.constraint = str;
      list.push(constraint);
    }
    slot[field] = list;
  }
  consumeArchetypeRef() {
    if (this.check("STRING" /* STRING */)) {
      return this.advance().value;
    }
    const parts = [];
    let prev;
    while (!this.check("RBRACKET" /* RBRACKET */) && !this.isAtEnd()) {
      const t = this.peek();
      if (t.type === "IDENTIFIER" /* IDENTIFIER */ || t.type === "DOT" /* DOT */ || t.type === "INTEGER" /* INTEGER */ || t.type === "REAL" /* REAL */ || t.type === "DOUBLE_COLON" /* DOUBLE_COLON */ || t.type === TokenType.MINUS || t.type === "AT_CODE" /* AT_CODE */ || t.type === "AC_CODE" /* AC_CODE */ || t.type === "ID_CODE" /* ID_CODE */) {
        const tok = this.advance();
        if (prev && tok.line === prev.line && tok.column > prev.column + prev.value.length) {
          parts.push(" ");
        }
        parts.push(tok.value);
        prev = tok;
      } else {
        break;
      }
    }
    return parts.join("");
  }
  parseAttribute() {
    this.skipComments();
    if (this.check("RBRACE" /* RBRACE */))
      return null;
    if (this.check("SLASH" /* SLASH */)) {
      return this.parsePathAttribute();
    }
    if (this.check("IDENTIFIER" /* IDENTIFIER */) && this.checkAhead("LBRACKET" /* LBRACKET */, 1)) {
      return null;
    }
    if (this.check("IDENTIFIER" /* IDENTIFIER */) && /^[A-Z]/.test(this.peek().value) && this.peekAhead(1)?.type === "OCCURRENCES" /* OCCURRENCES */) {
      return null;
    }
    if (this.isUseNode() || this.isUseArchetype() || this.isAllowArchetype()) {
      return null;
    }
    if (!this.check("IDENTIFIER" /* IDENTIFIER */) && !this.isKeywordAttributeName()) {
      return null;
    }
    let attributeName = this.advance().value;
    if (this.check("SLASH" /* SLASH */) && this.checkAhead("IDENTIFIER" /* IDENTIFIER */, 1)) {
      this.advance();
      attributeName += "/" + this.advance().value;
    }
    let attribute = new C_SINGLE_ATTRIBUTE();
    attribute.rm_attribute_name = attributeName;
    if (this.check("EXISTENCE" /* EXISTENCE */)) {
      const existence = this.parseExistence();
      attribute.existence = existence;
    }
    if (this.check("CARDINALITY" /* CARDINALITY */)) {
      const card = this.parseCardinality();
      if (!(attribute instanceof C_MULTIPLE_ATTRIBUTE)) {
        const multi = new C_MULTIPLE_ATTRIBUTE();
        multi.rm_attribute_name = attribute.rm_attribute_name;
        multi.existence = attribute.existence;
        attribute = multi;
      }
      attribute.cardinality = card;
    }
    if (this.check("MATCHES" /* MATCHES */)) {
      this.advance();
      this.consume("LBRACE" /* LBRACE */, "Expected '{' after matches in attribute");
      while (!this.check("RBRACE" /* RBRACE */) && !this.isAtEnd()) {
        this.skipComments();
        while (this.check("COMMA" /* COMMA */))
          this.advance();
        if (this.check("RBRACE" /* RBRACE */))
          break;
        const posBefore = this.position;
        if (this.isSiblingOrder()) {
          this.pushAttributeChild(attribute, this.parseOrderedChildObject());
          continue;
        }
        const termChild = this.tryParseTerminologyConstraint();
        if (termChild) {
          this.pushAttributeChild(attribute, termChild);
          continue;
        }
        const intervalChild = this.tryParseIntervalConstraint();
        if (intervalChild) {
          this.pushAttributeChild(attribute, intervalChild);
          this.maybeApplyAssumedValueSuffix(intervalChild);
          continue;
        }
        const boolChild = this.tryParseBooleanConstraint();
        if (boolChild) {
          this.pushAttributeChild(attribute, boolChild);
          this.maybeApplyAssumedValueSuffix(boolChild);
          continue;
        }
        const literalChild = this.tryParseLiteralPrimitiveConstraint();
        if (literalChild) {
          this.pushAttributeChild(attribute, literalChild);
          this.maybeApplyAssumedValueSuffix(literalChild);
          continue;
        }
        const unitListChild = attributeName === "units" ? this.tryParseUnitListConstraint() : null;
        if (unitListChild) {
          this.pushAttributeChild(attribute, unitListChild);
          this.maybeApplyAssumedValueSuffix(unitListChild);
          continue;
        }
        const regexChild = this.tryParseRegexConstraint();
        if (regexChild) {
          this.pushAttributeChild(attribute, regexChild);
          this.maybeApplyAssumedValueSuffix(regexChild);
          continue;
        }
        const stringChild = this.tryParseStringConstraint();
        if (stringChild) {
          this.pushAttributeChild(attribute, stringChild);
          this.maybeApplyAssumedValueSuffix(stringChild);
          continue;
        }
        const numChild = this.tryParseNumericConstraint();
        if (numChild) {
          this.pushAttributeChild(attribute, numChild);
          this.maybeApplyAssumedValueSuffix(numChild);
          continue;
        }
        const child = this.parseChildObject();
        if (child) {
          this.pushAttributeChild(attribute, child);
        } else if (this.position === posBefore) {
          this.rejectUnexpectedInMatches();
        }
      }
      this.consume("RBRACE" /* RBRACE */, "Expected '}' to close attribute matches");
      this.mergeDefiningCodeTerminologyChildren(attribute);
    }
    return attribute;
  }
  /** `matches { "literal" }` string constraint (BOOK archetype style). */
  /** Boolean primitive constraint: `True`, `False`, `True, False`. */
  tryParseBooleanConstraint() {
    const isBool = (v) => /^(true|false)$/i.test(v ?? "");
    if (!this.check("IDENTIFIER" /* IDENTIFIER */) || !isBool(this.peek().value)) {
      return null;
    }
    const next = this.peekAhead(1);
    if (next && next.type !== "COMMA" /* COMMA */ && next.type !== "RBRACE" /* RBRACE */ && next.type !== "SEMICOLON" /* SEMICOLON */) {
      return null;
    }
    const prim = new C_PRIMITIVE_OBJECT();
    prim.rm_type_name = "BOOLEAN";
    const b = new C_BOOLEAN();
    b.true_valid = false;
    b.false_valid = false;
    for (; ; ) {
      const v = this.advance().value.toLowerCase();
      if (v === "true")
        b.true_valid = true;
      else
        b.false_valid = true;
      if (this.check("COMMA" /* COMMA */) && isBool(this.peekAhead(1)?.value)) {
        this.advance();
        continue;
      }
      break;
    }
    prim.item = b;
    return prim;
  }
  /** `value matches {"a", "b"}`: a C_STRING value list (a `/regex/` is a pattern). */
  tryParseStringConstraint() {
    if (!this.check("STRING" /* STRING */))
      return null;
    const prim = new C_PRIMITIVE_OBJECT();
    prim.rm_type_name = "STRING";
    const str = new C_STRING();
    const list = [this.advance().value];
    while (this.check("COMMA" /* COMMA */) && this.checkAhead("STRING" /* STRING */, 1)) {
      this.advance();
      list.push(this.advance().value);
    }
    str.list = list;
    prim.item = str;
    return prim;
  }
  /**
   * `units matches {"mg", "kg"}` — do not collapse to a pipe-separated
   * pattern. A single unit is left to the string constraint parser.
   */
  tryParseUnitListConstraint() {
    if (!this.check("STRING" /* STRING */))
      return null;
    const start = this.position;
    const list = [this.advance().value];
    while (this.check("COMMA" /* COMMA */) && this.checkAhead("STRING" /* STRING */, 1)) {
      this.advance();
      list.push(this.advance().value);
    }
    if (list.length < 2) {
      this.position = start;
      return null;
    }
    const prim = new C_PRIMITIVE_OBJECT();
    prim.rm_type_name = "STRING";
    const str = new C_STRING();
    str.list = list;
    prim.item = str;
    return prim;
  }
  parseChildObject() {
    if (this.check("RBRACE" /* RBRACE */))
      return null;
    if (this.isUseNode()) {
      return this.parseUseNode();
    }
    const termChild = this.tryParseTerminologyConstraint();
    if (termChild)
      return termChild;
    const stringChild = this.tryParseStringConstraint();
    if (stringChild)
      return stringChild;
    const boolChild = this.tryParseBooleanConstraint();
    if (boolChild) {
      this.maybeApplyAssumedValueSuffix(boolChild);
      return boolChild;
    }
    const numChild = this.tryParseNumericConstraint();
    if (numChild) {
      this.maybeApplyAssumedValueSuffix(numChild);
      return numChild;
    }
    if (this.check("REGEX" /* REGEX */)) {
      const prim = this.tryParseRegexConstraint();
      if (prim) {
        this.maybeApplyAssumedValueSuffix(prim);
        return prim;
      }
    }
    if (!this.check("IDENTIFIER" /* IDENTIFIER */)) {
      throw this.error(`Unexpected token: ${this.peek().value}`);
    }
    if (this.isUseArchetype()) {
      return this.parseCArchetypeRoot();
    }
    if (this.isAllowArchetype()) {
      return this.parseArchetypeSlotAsComplex();
    }
    if (this.checkKeyword("include") || this.checkKeyword("exclude")) {
      this.skipIncludeExcludeBlock();
      return null;
    }
    return this.parseComplexObjectBody(new C_COMPLEX_OBJECT());
  }
  /**
   * `[ac1]` / `[at0001]` / `[id1]` terminology constraints inside attribute
   * matches blocks (defining_code matches {[ac1]}).
   */
  /**
   * Primitive interval constraint: `{|>0|}`, `{|0..10|}`, `{|0..<100|}`.
   */
  /** Tuple cell: `{|0..10|}` or exact `{1}` / `{1.5}`. */
  tryParseTupleNumericCell() {
    const interval = this.tryParseIntervalConstraint();
    if (interval)
      return interval;
    if (!this.check("INTEGER" /* INTEGER */) && !this.check("REAL" /* REAL */) && !this.check(TokenType.MINUS)) {
      return null;
    }
    let expr = "";
    if (this.check(TokenType.MINUS))
      expr += this.advance().value;
    if (this.check("INTEGER" /* INTEGER */) || this.check("REAL" /* REAL */)) {
      expr += this.advance().value;
    }
    if (!expr)
      return null;
    const prim = new C_PRIMITIVE_OBJECT();
    prim.rm_type_name = expr.includes(".") ? "Real" : "Integer";
    const str = new C_STRING();
    str.pattern = expr;
    prim.item = str;
    return prim;
  }
  tryParseIntervalConstraint() {
    if (!this.check("PIPE" /* PIPE */))
      return null;
    const prev = this.previous();
    if (prev?.type === "SLASH" /* SLASH */)
      return null;
    this.advance();
    let expr = "";
    while (!this.check("PIPE" /* PIPE */) && !this.check("RBRACE" /* RBRACE */) && !this.isAtEnd()) {
      expr += this.advance().value;
    }
    if (this.check("PIPE" /* PIPE */))
      this.advance();
    const prim = new C_PRIMITIVE_OBJECT();
    prim.rm_type_name = isDurationConstraint(expr) ? "Duration" : /\./.test(expr) ? "Real" : "Integer";
    const str = new C_STRING();
    str.pattern = expr;
    prim.item = str;
    return prim;
  }
  tryParseTerminologyConstraint() {
    const start = this.position;
    let status;
    const statusIndex = this.check("IDENTIFIER" /* IDENTIFIER */) ? CONSTRAINT_STATUS_NAMES.indexOf(this.peek().value) : -1;
    if (statusIndex >= 0 && this.peekAhead(1)?.type === "LBRACKET" /* LBRACKET */) {
      this.advance();
      status = statusIndex;
    }
    const first = this.parseOneTerminologyConstraint();
    if (!first) {
      this.position = start;
      return null;
    }
    if (status !== void 0) {
      first.constraint_status = new CONSTRAINT_STATUS(status);
    }
    const runtime = first;
    const codes = runtime.code_list?.length ? [...runtime.code_list] : first.constraint ? [first.constraint] : [];
    while (this.check("COMMA" /* COMMA */)) {
      this.advance();
      const next = this.parseOneTerminologyConstraint();
      if (!next)
        break;
      const nextRuntime = next;
      const tid = runtime.terminology_id ?? nextRuntime.terminology_id;
      if (nextRuntime.terminology_id && runtime.terminology_id && nextRuntime.terminology_id !== runtime.terminology_id) {
        break;
      }
      if (nextRuntime.terminology_id)
        runtime.terminology_id = nextRuntime.terminology_id;
      const add = nextRuntime.code_list?.length ? nextRuntime.code_list : next.constraint ? [next.constraint] : [];
      codes.push(...add);
    }
    if (codes.length > 1) {
      runtime.code_list = codes;
      runtime.constraint = void 0;
    } else if (codes.length === 1) {
      runtime.constraint = codes[0];
      runtime.code_list = void 0;
    }
    return first;
  }
  parseOneTerminologyConstraint() {
    if (!this.check("LBRACKET" /* LBRACKET */))
      return null;
    const next = this.peekAhead(1);
    if (!next)
      return null;
    if (next.type === "AC_CODE" /* AC_CODE */ || next.type === "AT_CODE" /* AT_CODE */ || next.type === "ID_CODE" /* ID_CODE */) {
      this.advance();
      const codes = [this.advance().value];
      while (this.check("SEMICOLON" /* SEMICOLON */)) {
        this.advance();
        const codeToken = this.peek();
        if (codeToken.type !== "AC_CODE" /* AC_CODE */ && codeToken.type !== "AT_CODE" /* AT_CODE */ && codeToken.type !== "ID_CODE" /* ID_CODE */) {
          break;
        }
        codes.push(this.advance().value);
      }
      this.consume("RBRACKET" /* RBRACKET */, "Expected ']' after terminology code");
      const term = new C_TERMINOLOGY_CODE();
      term.rm_type_name = "CODE_PHRASE";
      const runtime = term;
      if (codes.length > 1) {
        runtime.constraint = codes[0];
        runtime.assumed_value = codes[codes.length - 1];
        runtime.code_list = codes;
      } else {
        term.constraint = codes[0];
      }
      return term;
    }
    if (next.type === "IDENTIFIER" /* IDENTIFIER */) {
      this.advance();
      let terminologyId = "";
      while (!this.check("DOUBLE_COLON" /* DOUBLE_COLON */) && !this.check("RBRACKET" /* RBRACKET */) && !this.isAtEnd()) {
        const part = this.advance().value;
        terminologyId += (terminologyId ? " " : "") + part;
      }
      if (!this.check("DOUBLE_COLON" /* DOUBLE_COLON */))
        return null;
      this.advance();
      const codes = [];
      let current = "";
      let assumedCode;
      let readingAssumed = false;
      while (!this.check("RBRACKET" /* RBRACKET */) && !this.check("PIPE" /* PIPE */) && !this.isAtEnd()) {
        if (this.check("COMMENT" /* COMMENT */)) {
          this.advance();
          continue;
        }
        if (this.check("COMMA" /* COMMA */)) {
          this.advance();
          if (current) {
            if (readingAssumed)
              assumedCode = current;
            else
              codes.push(current);
            current = "";
          }
          continue;
        }
        if (this.check("SEMICOLON" /* SEMICOLON */)) {
          this.advance();
          if (current) {
            codes.push(current);
            current = "";
          }
          readingAssumed = true;
          continue;
        }
        current += this.advance().value;
      }
      if (current) {
        if (readingAssumed)
          assumedCode = current;
        else
          codes.push(current);
      }
      if (this.check("PIPE" /* PIPE */)) {
        this.advance();
        while (!this.check("PIPE" /* PIPE */) && !this.isAtEnd())
          this.advance();
        if (this.check("PIPE" /* PIPE */))
          this.advance();
      }
      this.consume("RBRACKET" /* RBRACKET */, "Expected ']' after terminology code");
      const term = new C_TERMINOLOGY_CODE();
      term.rm_type_name = "CODE_PHRASE";
      term.terminology_id = terminologyId;
      if (codes.length > 1) {
        term.code_list = codes;
      } else if (codes.length === 1) {
        term.constraint = codes[0];
      }
      if (assumedCode) {
        term.assumed_value = assumedCode;
      }
      return term;
    }
    return null;
  }
  mergeDefiningCodeTerminologyChildren(attribute) {
    if (attribute.rm_attribute_name !== "defining_code")
      return;
    const children = attribute.children;
    if (!children || children.length < 2)
      return;
    if (!children.every((c) => c instanceof C_TERMINOLOGY_CODE)) {
      return;
    }
    const terms = children;
    const tid = terms.find((t) => t.terminology_id)?.terminology_id;
    const codes = [];
    for (const t of terms) {
      if (t.code_list?.length)
        codes.push(...t.code_list);
      else if (t.constraint)
        codes.push(t.constraint);
    }
    const merged = new C_TERMINOLOGY_CODE();
    merged.rm_type_name = "CODE_PHRASE";
    if (tid)
      merged.terminology_id = tid;
    if (codes.length > 1)
      merged.code_list = codes;
    else if (codes.length === 1)
      merged.constraint = codes[0];
    attribute.children = [merged];
  }
  reifyQuantity(obj) {
    const q = new C_QUANTITY();
    q.rm_type_name = obj.rm_type_name ?? "DV_QUANTITY";
    q.node_id = obj.node_id;
    q.occurrences = obj.occurrences;
    const items = [];
    const qtyTuple = obj.attribute_tuples?.find(
      (t) => isQuantityTupleColumns(tupleColumnNames(t))
    );
    if (qtyTuple) {
      items.push(...quantityItemsFromTuple(qtyTuple));
    } else {
      const unitsAttr = obj.attributes?.find(
        (a) => a.rm_attribute_name === "units"
      );
      const magnitudeAttr = obj.attributes?.find(
        (a) => a.rm_attribute_name === "magnitude"
      );
      const precisionAttr = obj.attributes?.find(
        (a) => a.rm_attribute_name === "precision"
      );
      const units = this.readUnitsConstraint(unitsAttr);
      const magnitude = this.readIntervalConstraint(magnitudeAttr);
      const precision = this.readIntervalConstraint(precisionAttr);
      if (units.length) {
        for (const unit of units) {
          const item = new C_QUANTITY_ITEM();
          item.units = unit;
          if (magnitude)
            item.magnitude = magnitude;
          if (precision)
            item.precision = precision;
          items.push(item);
        }
      } else if (magnitude || precision) {
        const item = new C_QUANTITY_ITEM();
        if (magnitude)
          item.magnitude = magnitude;
        if (precision)
          item.precision = precision;
        items.push(item);
      }
    }
    const propertyAttr = obj.attributes?.find(
      (a) => a.rm_attribute_name === "property"
    );
    const propertyChild = propertyAttr?.children?.[0];
    if (propertyChild instanceof C_TERMINOLOGY_CODE) {
      const runtime = propertyChild;
      q.property = runtime.constraint ?? runtime.code_list?.[0];
      if (runtime.terminology_id) {
        q.property_terminology_id = runtime.terminology_id;
      }
    }
    if (items.length)
      q.list = items;
    const assumed = this.readQuantityAssumedValue(obj, qtyTuple);
    if (assumed) {
      q.assumed_value = assumed;
    }
    copyAttributeTuples(obj, q);
    return q;
  }
  readQuantityAssumedValue(obj, qtyTuple) {
    const out = {};
    const applyAssumed = (col, cell) => {
      if (!(cell instanceof C_PRIMITIVE_OBJECT) || !cell.item)
        return;
      const val = cell.item.assumed_value;
      if (val === void 0)
        return;
      if (col === "units" && typeof val === "string" && out.units === void 0) {
        out.units = val;
      } else if (col === "magnitude" && out.magnitude === void 0) {
        const n = typeof val === "number" ? val : Number(val);
        if (Number.isFinite(n))
          out.magnitude = n;
      } else if (col === "precision" && out.precision === void 0) {
        const n = typeof val === "number" ? val : Number(val);
        if (Number.isFinite(n))
          out.precision = n;
      }
    };
    if (qtyTuple) {
      const cols = tupleColumnNames(qtyTuple);
      for (const row of qtyTuple.tuples ?? []) {
        const members = row.members ?? [];
        for (let i = 0; i < cols.length; i++) {
          applyAssumed(cols[i], members[i]);
        }
      }
    }
    for (const attr of obj.attributes ?? []) {
      const name = attr.rm_attribute_name;
      if (name !== "units" && name !== "magnitude" && name !== "precision") {
        continue;
      }
      const child = attr.children?.[0];
      applyAssumed(name, child);
    }
    return out.units !== void 0 || out.magnitude !== void 0 || out.precision !== void 0 ? out : void 0;
  }
  reifyOrdinal(obj) {
    const o = new C_ORDINAL();
    o.rm_type_name = obj.rm_type_name ?? "DV_ORDINAL";
    o.node_id = obj.node_id;
    o.occurrences = obj.occurrences;
    const ordTuple = obj.attribute_tuples?.find((t) => {
      const cols = tupleColumnNames(t);
      return cols.includes("value") || cols.includes("symbol");
    });
    if (ordTuple) {
      const list = ordinalListFromTuple(ordTuple);
      if (list.length)
        o.list = list;
      const cols = tupleColumnNames(ordTuple);
      const valIdx = cols.indexOf("value");
      if (valIdx >= 0) {
        for (const row of ordTuple.tuples ?? []) {
          const cell = row.members?.[valIdx];
          const assumed = cell instanceof C_PRIMITIVE_OBJECT ? cell.item?.assumed_value : void 0;
          if (assumed !== void 0) {
            const n = typeof assumed === "number" ? assumed : Number(assumed);
            const match = list.find((item) => item.value === n);
            if (match) {
              o.assumed_value = match;
              break;
            }
          }
        }
      }
    }
    copyAttributeTuples(obj, o);
    return o;
  }
  reifyScale(obj) {
    const s = new C_SCALE();
    s.rm_type_name = obj.rm_type_name ?? "DV_SCALE";
    s.node_id = obj.node_id;
    s.occurrences = obj.occurrences;
    const scaleTuple = obj.attribute_tuples?.find((t) => {
      const cols = tupleColumnNames(t);
      return cols.includes("value") || cols.includes("symbol");
    });
    if (scaleTuple) {
      const list = scaleListFromTuple(scaleTuple);
      if (list.length)
        s.list = list;
    }
    if (!s.list?.length) {
      const legacy = this.legacyOrdinalListFromAttributes(obj);
      if (legacy.length)
        s.list = legacy;
    }
    copyAttributeTuples(obj, s);
    return s;
  }
  legacyOrdinalListFromAttributes(obj) {
    const valueAttr = obj.attributes?.find(
      (a) => a.rm_attribute_name === "value"
    );
    const symbolAttr = obj.attributes?.find(
      (a) => a.rm_attribute_name === "symbol"
    );
    const value = this.readIntervalConstraint(valueAttr);
    const symbolChild = symbolAttr?.children?.[0];
    let code;
    let terminology = "local";
    if (symbolChild instanceof C_CODED_TEXT) {
      code = symbolChild.defining_code?.code_string;
      terminology = symbolChild.defining_code?.terminology_id?.value ?? "local";
    } else if (symbolChild instanceof C_TERMINOLOGY_CODE) {
      code = symbolChild.constraint ?? symbolChild.code_list?.[0];
      terminology = symbolChild.terminology_id ?? "local";
    }
    if (value === void 0 && !code)
      return [];
    const ord = new ORDINAL();
    if (value !== void 0) {
      const n = typeof value.lower === "number" && value.lower === value.upper ? value.lower : value.lower;
      if (typeof n === "number")
        ord.value = n;
    }
    if (code) {
      ord.symbol = CODE_PHRASE.from(terminology, code);
    }
    return [ord];
  }
  readUnitsConstraint(attr) {
    const child = attr?.children?.[0];
    if (!(child instanceof C_PRIMITIVE_OBJECT))
      return [];
    const str = child.item;
    if (!(str instanceof C_STRING))
      return [];
    const list = str.list;
    if (list?.length)
      return list;
    if (!str.pattern)
      return [];
    if (str.pattern.includes("|")) {
      return str.pattern.split("|").filter(Boolean);
    }
    return [str.pattern];
  }
  readIntervalConstraint(attr) {
    const child = attr?.children?.[0];
    if (!(child instanceof C_PRIMITIVE_OBJECT))
      return void 0;
    const item = child.item;
    const values = item?.list;
    if (!(item instanceof C_STRING) && values?.length === 1 && typeof values[0] === "number") {
      const v = values[0];
      return { lower: v, upper: v, lower_included: true, upper_included: true };
    }
    if (!(item instanceof C_STRING) || !item.pattern)
      return void 0;
    return parseCadlIntervalPattern(item.pattern);
  }
  tryParseAttributeTuple() {
    if (!this.check("LBRACKET" /* LBRACKET */))
      return null;
    const start = this.position;
    this.advance();
    const columns = [];
    while (this.check("IDENTIFIER" /* IDENTIFIER */) && !this.check("RBRACKET" /* RBRACKET */)) {
      columns.push(this.advance().value);
      if (this.check("COMMA" /* COMMA */))
        this.advance();
    }
    if (!columns.length || !this.check("RBRACKET" /* RBRACKET */)) {
      this.position = start;
      return null;
    }
    this.advance();
    if (!this.check("MATCHES" /* MATCHES */)) {
      this.position = start;
      return null;
    }
    this.advance();
    if (!this.check("LBRACE" /* LBRACE */)) {
      this.position = start;
      return null;
    }
    this.advance();
    const tuple = new C_ATTRIBUTE_TUPLE();
    tuple.members = columns.map((name) => {
      const member = new C_SINGLE_ATTRIBUTE();
      member.rm_attribute_name = name;
      return member;
    });
    const rows = [];
    while (!this.check("RBRACE" /* RBRACE */) && !this.isAtEnd()) {
      this.skipComments();
      while (this.check("COMMA" /* COMMA */))
        this.advance();
      if (this.check("LBRACKET" /* LBRACKET */)) {
        const row = this.parseAttributeTupleRow(columns.length);
        if (row)
          rows.push(row);
        continue;
      }
      if (this.check("RBRACE" /* RBRACE */))
        break;
      this.advance();
    }
    this.consume("RBRACE" /* RBRACE */, "Expected '}' to close attribute tuple");
    if (!rows.length) {
      this.position = start;
      return null;
    }
    tuple.tuples = rows;
    return tuple;
  }
  parseAttributeTupleRow(columnCount) {
    if (!this.check("LBRACKET" /* LBRACKET */))
      return null;
    this.advance();
    const members = [];
    for (let i = 0; i < columnCount; i++) {
      const cell = this.parseTupleCell();
      if (!cell)
        return null;
      members.push(cell);
      if (this.check("COMMA" /* COMMA */))
        this.advance();
    }
    this.consume("RBRACKET" /* RBRACKET */, "Expected ']' to close attribute tuple row");
    const row = new C_PRIMITIVE_TUPLE();
    row.members = members;
    return row;
  }
  parseTupleCell() {
    if (!this.check("LBRACE" /* LBRACE */))
      return null;
    this.advance();
    let obj = null;
    if (this.check("STAR" /* STAR */)) {
      this.advance();
      const prim = new C_PRIMITIVE_OBJECT();
      prim.rm_type_name = "STRING";
      const str = new C_STRING();
      str.pattern = "*";
      prim.item = str;
      obj = prim;
    } else {
      obj = this.tryParseTerminologyConstraint() ?? this.tryParseTupleNumericCell() ?? this.tryParseIntervalConstraint() ?? this.tryParseNumericConstraint();
      if (!obj && this.check("STRING" /* STRING */)) {
        const prim = new C_PRIMITIVE_OBJECT();
        prim.rm_type_name = "STRING";
        const str = new C_STRING();
        const values = [this.advance().value];
        while (this.check("COMMA" /* COMMA */) && this.checkAhead("STRING" /* STRING */, 1)) {
          this.advance();
          values.push(this.advance().value);
        }
        str.list = values;
        prim.item = str;
        obj = prim;
      }
      if (!obj && this.check("REGEX" /* REGEX */)) {
        obj = this.tryParseRegexConstraint();
      }
      if (!obj && this.check("IDENTIFIER" /* IDENTIFIER */)) {
        const checkpoint = this.position;
        const nested = this.parseChildObject();
        if (nested)
          obj = nested;
        else
          this.position = checkpoint;
      }
    }
    if (obj instanceof C_PRIMITIVE_OBJECT) {
      this.maybeApplyAssumedValueSuffix(obj);
    }
    this.consume("RBRACE" /* RBRACE */, "Expected '}' in tuple cell");
    return obj;
  }
  /** `[units, magnitude] matches { … }` — kept in the text, not reified. */
  skipTupleAttribute() {
    this.skipDelimited("LBRACKET" /* LBRACKET */, "RBRACKET" /* RBRACKET */);
    if (this.check("MATCHES" /* MATCHES */)) {
      this.advance();
      if (this.check("LBRACE" /* LBRACE */)) {
        this.skipDelimited("LBRACE" /* LBRACE */, "RBRACE" /* RBRACE */);
      }
    }
  }
  skipDelimited(open, close) {
    if (!this.check(open))
      return;
    this.advance();
    let depth = 1;
    while (!this.isAtEnd() && depth > 0) {
      if (this.check("STRING" /* STRING */) || this.check("REGEX" /* REGEX */)) {
        this.advance();
        continue;
      }
      if (this.check(open))
        depth++;
      else if (this.check(close))
        depth--;
      this.advance();
    }
  }
  pushAttributeChild(attribute, child) {
    if (!attribute.children) {
      attribute.children = [];
    }
    attribute.children.push(child);
  }
  parseExistence() {
    this.consume("EXISTENCE" /* EXISTENCE */, "Expected 'existence'");
    this.consume("MATCHES" /* MATCHES */, "Expected 'matches'");
    this.consume("LBRACE" /* LBRACE */, "Expected '{'");
    const interval = this.parseMultiplicity();
    this.consume("RBRACE" /* RBRACE */, "Expected '}'");
    return interval;
  }
  parseCardinality() {
    this.consume("CARDINALITY" /* CARDINALITY */, "Expected 'cardinality'");
    this.consume("MATCHES" /* MATCHES */, "Expected 'matches'");
    this.consume("LBRACE" /* LBRACE */, "Expected '{'");
    const card = new CARDINALITY();
    const interval = this.parseMultiplicity();
    card.interval = interval;
    while (this.check("SEMICOLON" /* SEMICOLON */)) {
      this.advance();
      if (this.checkKeyword("ordered")) {
        this.advance();
        card.is_ordered = true;
      } else if (this.checkKeyword("unordered")) {
        this.advance();
        card.is_ordered = false;
      } else if (this.checkKeyword("unique")) {
        this.advance();
        card.is_unique = true;
      } else {
        throw this.error(`Unknown cardinality modifier: ${this.peek().value}`);
      }
    }
    this.consume("RBRACE" /* RBRACE */, "Expected '}'");
    return card;
  }
  parseOccurrences(cObject) {
    this.consume("OCCURRENCES" /* OCCURRENCES */, "Expected 'occurrences'");
    this.consume("MATCHES" /* MATCHES */, "Expected 'matches'");
    this.consume("LBRACE" /* LBRACE */, "Expected '{'");
    cObject.occurrences = this.parseMultiplicity();
    this.consume("RBRACE" /* RBRACE */, "Expected '}'");
  }
  parseMultiplicity() {
    const interval = new Multiplicity_interval();
    if (this.check("INTEGER" /* INTEGER */)) {
      const lower = parseInt(this.advance().value, 10);
      if (this.check("ELLIPSIS" /* ELLIPSIS */)) {
        this.advance();
        if (this.check("STAR" /* STAR */)) {
          this.advance();
          interval.lower = lower;
          interval.upper = void 0;
          interval.upper_unbounded = true;
        } else if (this.check("INTEGER" /* INTEGER */)) {
          interval.lower = lower;
          interval.upper = parseInt(this.advance().value, 10);
        } else {
          interval.lower = lower;
          interval.upper = void 0;
        }
      } else {
        interval.lower = lower;
        interval.upper = lower;
      }
    } else if (this.check("STAR" /* STAR */)) {
      this.advance();
      interval.lower = 0;
      interval.upper = void 0;
      interval.upper_unbounded = true;
    } else {
      throw this.error("Expected multiplicity");
    }
    return interval;
  }
  isRmTypeIdentifier(value) {
    if (!/^[A-Z]/.test(value))
      return false;
    if (value.includes("_"))
      return true;
    return /^(HISTORY|COMPOSITION|OBSERVATION|EVALUATION|INSTRUCTION|ACTION|CLUSTER|EVENT|ELEMENT|ITEM|ACTIVITY|SECTION|ENTRY|ADMIN|DV|CODE|ISM|PARTY|LOCATABLE|ARCHETYPE|SLOT)/i.test(value);
  }
  rejectUnexpectedInMatches() {
    if (this.check("RBRACE" /* RBRACE */))
      return;
    throw this.error(`Unexpected token: ${this.peek().value}`);
  }
  /** ADL2 `before [code]` / `after [code]` ahead of a child object. */
  isSiblingOrder() {
    const word = this.peek();
    if (word.type !== "IDENTIFIER" /* IDENTIFIER */)
      return false;
    if (word.value !== "before" && word.value !== "after")
      return false;
    const code = this.peekAhead(2)?.type;
    return this.checkAhead("LBRACKET" /* LBRACKET */, 1) && (code === "ID_CODE" /* ID_CODE */ || code === "AT_CODE" /* AT_CODE */) && this.checkAhead("RBRACKET" /* RBRACKET */, 3);
  }
  parseOrderedChildObject() {
    const order = new SIBLING_ORDER();
    order.is_before = this.advance().value === "before";
    this.advance();
    order.sibling_node_id = this.advance().value;
    this.advance();
    const child = this.parseChildObject();
    if (!child)
      throw this.error("Expected an object constraint after sibling order");
    child.sibling_order = order;
    return child;
  }
  isUseNode() {
    return this.checkIdentifier("use_node");
  }
  parseUseNode() {
    this.advance();
    const proxy = new C_COMPLEX_OBJECT_PROXY();
    if (this.check("IDENTIFIER" /* IDENTIFIER */)) {
      proxy.rm_type_name = this.advance().value;
      if (this.check("LBRACKET" /* LBRACKET */)) {
        this.advance();
        const nodeIdToken = this.peek();
        if (nodeIdToken.type === "ID_CODE" /* ID_CODE */ || nodeIdToken.type === "AT_CODE" /* AT_CODE */) {
          proxy.node_id = this.advance().value;
        }
        this.consume("RBRACKET" /* RBRACKET */, "Expected ']' after use_node id");
      }
      if (this.check("OCCURRENCES" /* OCCURRENCES */))
        this.parseOccurrences(proxy);
    }
    proxy.target_path = this.consumeArchetypePath();
    return proxy;
  }
  consumeArchetypePath() {
    let path = "";
    let afterSlash = false;
    while (!this.isAtEnd()) {
      const t = this.peek();
      if (t.type === "SLASH" /* SLASH */) {
        path += this.advance().value;
        afterSlash = true;
      } else if (t.type === "IDENTIFIER" /* IDENTIFIER */ && afterSlash) {
        path += this.advance().value;
        afterSlash = false;
      } else if (t.type === "LBRACKET" /* LBRACKET */ && path && !afterSlash) {
        afterSlash = false;
        path += this.advance().value;
        while (!this.check("RBRACKET" /* RBRACKET */) && !this.isAtEnd()) {
          path += this.advance().value;
        }
        if (this.check("RBRACKET" /* RBRACKET */))
          path += this.advance().value;
      } else {
        break;
      }
    }
    if (!path)
      throw this.error("Expected archetype path after use_node");
    return path;
  }
  tryParseRegexConstraint() {
    if (!this.check("REGEX" /* REGEX */))
      return null;
    const prim = new C_PRIMITIVE_OBJECT();
    prim.rm_type_name = "STRING";
    const str = new C_STRING();
    str.pattern = this.advance().value;
    prim.item = str;
    while (this.check("COMMA" /* COMMA */) && this.checkAhead("REGEX" /* REGEX */, 1)) {
      this.advance();
      str.pattern += "|" + this.advance().value;
    }
    return prim;
  }
  tryParseLiteralPrimitiveConstraint() {
    const start = this.position;
    const next = this.peekAhead(1);
    if (this.check("IDENTIFIER" /* IDENTIFIER */) && (next?.type === "LBRACKET" /* LBRACKET */ || this.isUseNode() || this.isUseArchetype() || this.isAllowArchetype())) {
      return null;
    }
    const isoDateTail = next?.type === "INTEGER" /* INTEGER */ && String(next.value).startsWith("-");
    if (this.check("IDENTIFIER" /* IDENTIFIER */)) {
      const v = this.peek().value;
      if (this.isRmTypeIdentifier(v))
        return null;
      const isPattern = /^pt/i.test(v) || v.includes("-") || v.includes("?") || this.checkAhead("COLON" /* COLON */, 1);
      if (/^[a-z][a-z0-9_]*$/.test(v) && !isPattern) {
        return null;
      }
    }
    const canStart = this.check("IDENTIFIER" /* IDENTIFIER */) || this.check("INTEGER" /* INTEGER */) && (this.checkAhead("COLON" /* COLON */, 1) || isoDateTail);
    if (!canStart)
      return null;
    const parts = [];
    while (!this.isAtEnd()) {
      const t = this.peek();
      if (t.type === "RBRACE" /* RBRACE */ || t.type === "SEMICOLON" /* SEMICOLON */)
        break;
      if (t.type === "COMMA" /* COMMA */) {
        const n = this.peekAhead(1);
        if (n?.type === "INTEGER" /* INTEGER */ || n?.type === "REAL" /* REAL */ || n?.type === "STRING" /* STRING */ || n?.type === "REGEX" /* REGEX */ || n?.type === "IDENTIFIER" /* IDENTIFIER */) {
          break;
        }
      }
      if (t.type === "PIPE" /* PIPE */) {
        if (parts[parts.length - 1] !== "/")
          break;
        parts.push(this.advance().value);
        while (!this.check("PIPE" /* PIPE */) && !this.isAtEnd()) {
          parts.push(this.advance().value);
        }
        if (this.check("PIPE" /* PIPE */))
          parts.push(this.advance().value);
        break;
      }
      if (t.type === "IDENTIFIER" /* IDENTIFIER */ || t.type === "INTEGER" /* INTEGER */ || t.type === "REAL" /* REAL */ || t.type === "COLON" /* COLON */ || t.type === "COMMA" /* COMMA */ || t.type === "DOT" /* DOT */ || t.type === "SLASH" /* SLASH */) {
        const v = this.advance().value;
        if (t.type === "INTEGER" /* INTEGER */ && String(v).startsWith("-") && parts.length > 0) {
          parts[parts.length - 1] += v;
        } else {
          parts.push(v);
        }
        continue;
      }
      break;
    }
    if (!parts.length) {
      this.position = start;
      return null;
    }
    const joined = parts.join("");
    const dur = parseDurationPatternConstraint(joined);
    if (dur) {
      const prim2 = new C_PRIMITIVE_OBJECT();
      prim2.rm_type_name = "DURATION";
      const cDur = new C_DURATION();
      if (dur.pattern) {
        cDur.pattern = dur.pattern;
      }
      if (dur.rangeExpr) {
        const parsedRange = parseDurationConstraint(dur.rangeExpr);
        if (parsedRange) {
          const iv = new Multiplicity_interval();
          const ivRec = iv;
          if (parsedRange.lower !== void 0)
            ivRec.lower = parsedRange.lower;
          if (parsedRange.upper !== void 0)
            ivRec.upper = parsedRange.upper;
          iv.lower_included = parsedRange.lowerIncl;
          iv.upper_included = parsedRange.upperIncl;
          iv.lower_unbounded = parsedRange.lower === void 0;
          iv.upper_unbounded = parsedRange.upper === void 0;
          cDur.range = iv;
        }
      }
      prim2.item = cDur;
      return prim2;
    }
    const prim = new C_PRIMITIVE_OBJECT();
    prim.rm_type_name = "STRING";
    const str = new C_STRING();
    str.pattern = joined;
    prim.item = str;
    return prim;
  }
  tryParseNumericConstraint() {
    if (!this.check("INTEGER" /* INTEGER */) && !this.check("REAL" /* REAL */)) {
      return null;
    }
    const next = this.peekAhead(1);
    if (next && next.type !== "COMMA" /* COMMA */ && next.type !== "RBRACE" /* RBRACE */ && next.type !== "SEMICOLON" /* SEMICOLON */) {
      return null;
    }
    const prim = new C_PRIMITIVE_OBJECT();
    const isReal = this.check("REAL" /* REAL */);
    prim.rm_type_name = isReal ? "Real" : "Integer";
    const item = isReal ? new C_REAL() : new C_INTEGER();
    const values = [];
    for (; ; ) {
      const raw = this.advance().value;
      values.push(Number(raw));
      if (this.check("COMMA" /* COMMA */) && (this.checkAhead("INTEGER" /* INTEGER */, 1) || this.checkAhead("REAL" /* REAL */, 1))) {
        this.advance();
        continue;
      }
      break;
    }
    item.list = values;
    prim.item = item;
    return prim;
  }
  maybeApplyAssumedValueSuffix(prim) {
    if (!this.check("SEMICOLON" /* SEMICOLON */))
      return;
    this.advance();
    const item = prim.item;
    if (!item)
      return;
    const assumed = this.parseAssumedValueLiteral();
    if (assumed !== void 0) {
      item.assumed_value = assumed;
    }
  }
  parseAssumedValueLiteral() {
    if (this.check("STRING" /* STRING */)) {
      return this.advance().value;
    }
    if (this.check("REGEX" /* REGEX */)) {
      return this.advance().value;
    }
    if (this.check("IDENTIFIER" /* IDENTIFIER */) && /^(true|false)$/i.test(this.peek().value)) {
      return this.advance().value.toLowerCase() === "true";
    }
    if (this.check("PIPE" /* PIPE */)) {
      const intervalChild = this.tryParseIntervalConstraint();
      if (intervalChild?.item) {
        return intervalChild.item.pattern;
      }
      return void 0;
    }
    if (this.check(TokenType.MINUS) || this.check("INTEGER" /* INTEGER */) || this.check("REAL" /* REAL */) || this.check("IDENTIFIER" /* IDENTIFIER */)) {
      const parts = [];
      while (!this.isAtEnd()) {
        const t = this.peek();
        if (t.type === "RBRACE" /* RBRACE */ || t.type === "COMMA" /* COMMA */)
          break;
        if (t.type === TokenType.MINUS || t.type === "IDENTIFIER" /* IDENTIFIER */ || t.type === "INTEGER" /* INTEGER */ || t.type === "REAL" /* REAL */ || t.type === "COLON" /* COLON */ || t.type === "COMMA" /* COMMA */ || t.type === "DOT" /* DOT */ || t.type === "SLASH" /* SLASH */) {
          const v = this.advance().value;
          if (t.type === "INTEGER" /* INTEGER */ && String(v).startsWith("-") && parts.length > 0) {
            parts[parts.length - 1] += v;
          } else {
            parts.push(v);
          }
          continue;
        }
        break;
      }
      if (!parts.length)
        return void 0;
      const joined = parts.join("");
      if (/^-?\d+(\.\d+)?$/.test(joined))
        return Number(joined);
      return joined;
    }
    return void 0;
  }
  skipComments() {
    while (this.check("COMMENT" /* COMMENT */))
      this.advance();
  }
  checkKeyword(word) {
    if (!this.check("IDENTIFIER" /* IDENTIFIER */))
      return false;
    return this.peek().value.toLowerCase() === word.toLowerCase();
  }
  consumeKeyword(word) {
    if (!this.checkKeyword(word)) {
      throw this.error(`Expected keyword '${word}'`);
    }
    this.advance();
  }
  check(type) {
    if (this.isAtEnd())
      return false;
    return this.peek().type === type;
  }
  advance() {
    if (!this.isAtEnd())
      this.position++;
    return this.previous();
  }
  consume(type, message) {
    if (this.check(type))
      return this.advance();
    throw this.error(message);
  }
  peek() {
    return this.tokens[this.position];
  }
  peekAhead(offset) {
    const idx = this.position + offset;
    if (idx >= this.tokens.length)
      return void 0;
    return this.tokens[idx];
  }
  checkAhead(type, offset = 1) {
    const pos = this.position + offset;
    if (pos >= this.tokens.length)
      return false;
    return this.tokens[pos].type === type;
  }
  previous() {
    return this.tokens[this.position - 1];
  }
  isAtEnd() {
    return this.position >= this.tokens.length || this.peek().type === "EOF" /* EOF */;
  }
  error(message) {
    const token = this.peek();
    return new Error(
      `cADL parse error at line ${token.line}, column ${token.column}: ${message}`
    );
  }
};
function parseCadlIntervalPattern(expr) {
  const t = expr.trim();
  if (!t)
    return void 0;
  const interval = {};
  const range = /^(.+)\.\.(<)?(.+)$/.exec(t);
  if (range) {
    const lowerPart = range[1];
    const exclusiveUpper = range[2] === "<";
    const upperPart = range[3];
    if (lowerPart.startsWith(">")) {
      interval.lower_included = false;
      interval.lower = parseFloat(lowerPart.slice(1));
    } else {
      interval.lower_included = true;
      interval.lower = parseFloat(lowerPart);
    }
    if (exclusiveUpper || upperPart.startsWith("<")) {
      interval.upper_included = false;
      interval.upper = parseFloat(
        exclusiveUpper ? upperPart : upperPart.slice(1)
      );
    } else {
      interval.upper_included = true;
      interval.upper = parseFloat(upperPart);
    }
    return interval;
  }
  const ge = /^>=(.+)$/.exec(t);
  if (ge) {
    interval.lower = parseFloat(ge[1]);
    interval.lower_included = true;
    interval.upper_unbounded = true;
    return interval;
  }
  const gt = /^>(.+)$/.exec(t);
  if (gt) {
    interval.lower = parseFloat(gt[1]);
    interval.lower_included = false;
    interval.upper_unbounded = true;
    return interval;
  }
  const le = /^<=(.+)$/.exec(t);
  if (le) {
    interval.upper = parseFloat(le[1]);
    interval.upper_included = true;
    interval.lower_unbounded = true;
    return interval;
  }
  const lt = /^<(.+)$/.exec(t);
  if (lt) {
    interval.upper = parseFloat(lt[1]);
    interval.upper_included = false;
    interval.lower_unbounded = true;
    return interval;
  }
  const exact = /^-?\d+(?:\.\d+)?$/.exec(t);
  if (exact) {
    const n = parseFloat(exact[0]);
    interval.lower = n;
    interval.upper = n;
    interval.lower_included = true;
    interval.upper_included = true;
    return interval;
  }
  return void 0;
}
function asRmContainer(attribute, ownerRmType) {
  const name = attribute.rm_attribute_name;
  if (attribute instanceof C_MULTIPLE_ATTRIBUTE || !ownerRmType || !name || name.includes("/")) {
    return attribute;
  }
  const rm = attributesFor(ownerRmType).find((a) => a.name === name);
  const max = rm?.multiplicity.max;
  if (!rm || max !== null && max <= 1)
    return attribute;
  const multi = new C_MULTIPLE_ATTRIBUTE();
  multi.rm_attribute_name = name;
  const existence = attribute.existence;
  if (existence) {
    multi.existence = existence;
  }
  multi.children = attribute.children;
  return multi;
}

// parser/legacy/adl2_coding_system.ts
var DEFAULT_ADL2_CODING_SYSTEM = "at-coded";
var AT_CODED_ADL_VERSION = "2.4.0";
function resolveAdl2CodingSystem(options) {
  return options?.adl2CodingSystem ?? DEFAULT_ADL2_CODING_SYSTEM;
}
function opt14CodeMappingVersion(coding = DEFAULT_ADL2_CODING_SYSTEM) {
  return coding === "id-coded" ? "am2-archie-id" : "am24-at";
}
function adl2CodingSystemOf(artefact) {
  const rootId = artefact?.definition?.node_id?.trim();
  if (!rootId)
    return void 0;
  if (/^id\d/i.test(rootId))
    return "id-coded";
  if (/^at\d/i.test(rootId))
    return "at-coded";
  return void 0;
}
function adl2VersionFor(coding, idCodedVersion) {
  return coding === "at-coded" ? AT_CODED_ADL_VERSION : idCodedVersion;
}
function adl2CodingVersionWarning(artefact) {
  const version = artefact.adl_version?.trim();
  if (!version || adl2CodingSystemOf(artefact) !== "at-coded")
    return void 0;
  const m = /^2\.(\d+)/.exec(version);
  if (!m || Number(m[1]) >= 4)
    return void 0;
  return `at-coded ADL2 artefact has adl_version=${version}; ADL 2.0\u20132.3 tools read it as id-coded. at-coded ADL2 is ADL ${AT_CODED_ADL_VERSION}.`;
}
var SYNTHETIC_NODE_ID_KEY = "synthetic_node_id";
function markSyntheticNodeId(obj) {
  Object.defineProperty(obj, SYNTHETIC_NODE_ID_KEY, {
    value: true,
    enumerable: false,
    configurable: true,
    writable: true
  });
}

// parser/synthetic_node_annotations.ts
var SYNTHETIC_NODE_ID_ANNOTATION = "synthetic_node_id";
function walk(obj, path, formatId, visit) {
  for (const attr of obj.attributes ?? []) {
    for (const child of attr.children ?? []) {
      const id = child.node_id ? formatId(child.node_id) : "";
      const childPath = `${path}/${attr.rm_attribute_name}${id ? `[${id}]` : ""}`;
      visit(child, childPath);
      walk(child, childPath, formatId, visit);
    }
  }
}
function restoreSyntheticNodeIds(archetype) {
  const ann = archetype.annotations;
  const doc = ann?.documentation;
  if (!doc || !archetype.definition)
    return;
  const marked = /* @__PURE__ */ new Set();
  for (const [lang, byPath] of Object.entries(doc)) {
    if (!byPath || typeof byPath !== "object")
      continue;
    const paths = byPath;
    for (const [path, items] of Object.entries(paths)) {
      const bag = items;
      if (!bag || typeof bag !== "object" || !(SYNTHETIC_NODE_ID_ANNOTATION in bag))
        continue;
      if (String(bag[SYNTHETIC_NODE_ID_ANNOTATION]) === "true") {
        marked.add(path);
      }
      delete bag[SYNTHETIC_NODE_ID_ANNOTATION];
      if (Object.keys(bag).length === 0)
        delete paths[path];
    }
    if (Object.keys(paths).length === 0)
      delete doc[lang];
  }
  if (Object.keys(doc).length === 0) {
    delete archetype.annotations;
  }
  if (marked.size === 0)
    return;
  walk(archetype.definition, "", (id) => id, (obj, path) => {
    if (marked.has(path))
      markSyntheticNodeId(obj);
  });
}

// parser/rules_parser.ts
var RULE_TYPE_NAMES = /* @__PURE__ */ new Set([
  "Integer",
  "Real",
  "Boolean",
  "String",
  "Object_ref",
  "Date",
  "Time",
  "Date_time",
  "Duration"
]);
var RulesParser = class {
  tokens;
  position = 0;
  warnings = [];
  constructor(tokens) {
    this.tokens = tokens.filter(
      (t) => t.type !== "COMMENT" /* COMMENT */ && t.type !== "WHITESPACE" /* WHITESPACE */
    );
  }
  parse() {
    const source = this.tokensToSource();
    const lines = this.splitStatements(source);
    const assertions = [];
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("--"))
        continue;
      try {
        assertions.push(this.parseStatement(trimmed));
      } catch (e) {
        this.warnings.push(
          `Rules statement parse error: ${e instanceof Error ? e.message : String(e)} \u2014 stored as raw text`
        );
        const fallback = new ASSERTION();
        fallback.string_expression = trimmed;
        assertions.push(fallback);
      }
    }
    return { assertions, warnings: this.warnings };
  }
  /** Reconstruct source with newlines at token line boundaries. */
  tokensToSource() {
    const byLine = /* @__PURE__ */ new Map();
    for (const t of this.tokens) {
      if (t.type === "EOF" /* EOF */)
        break;
      const line = byLine.get(t.line) ?? [];
      line.push(t);
      byLine.set(t.line, line);
    }
    const lines = [];
    for (const lineNo of [...byLine.keys()].sort((a, b) => a - b)) {
      lines.push(this.joinLineTokens(byLine.get(lineNo)));
    }
    return lines.join("\n");
  }
  joinLineTokens(tokens) {
    let out = "";
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      if (i > 0 && this.needsSpaceBetween(tokens[i - 1], t)) {
        out += " ";
      }
      out += this.tokenText(t);
    }
    return out;
  }
  needsSpaceBetween(a, b) {
    const keywordAfterPath = /* @__PURE__ */ new Set([
      "IMPLIES" /* IMPLIES */,
      "FOR_ALL" /* FOR_ALL */,
      "THERE_EXISTS" /* THERE_EXISTS */,
      "EXISTS" /* EXISTS */,
      "AND" /* AND */,
      "OR" /* OR */,
      "XOR" /* XOR */,
      "NOT" /* NOT */
    ]);
    if (keywordAfterPath.has(b.type))
      return true;
    const pathGlue = /* @__PURE__ */ new Set([
      "LBRACKET" /* LBRACKET */,
      "RBRACKET" /* RBRACKET */,
      "SLASH" /* SLASH */,
      "DOT" /* DOT */
    ]);
    if (pathGlue.has(b.type))
      return false;
    if (a.type === "VARIABLE" /* VARIABLE */ && b.type === "COLON" /* COLON */)
      return false;
    if (a.type === "COLON" /* COLON */ && b.type === "ASSIGN" /* ASSIGN */)
      return false;
    if (a.type === "IDENTIFIER" /* IDENTIFIER */ && b.type === "LBRACKET" /* LBRACKET */) {
      return false;
    }
    if (a.type === "LBRACKET" /* LBRACKET */ && (b.type === "IDENTIFIER" /* IDENTIFIER */ || b.type === "INTEGER" /* INTEGER */)) {
      return false;
    }
    if (a.type === "IDENTIFIER" /* IDENTIFIER */ && b.type === "RBRACKET" /* RBRACKET */) {
      return false;
    }
    if (a.type === "RBRACKET" /* RBRACKET */ && b.type === "SLASH" /* SLASH */)
      return false;
    if (a.type === "SLASH" /* SLASH */ && (b.type === "IDENTIFIER" /* IDENTIFIER */ || b.type === "VARIABLE" /* VARIABLE */)) {
      return false;
    }
    if (pathGlue.has(a.type) && b.type !== "COLON" /* COLON */)
      return false;
    return true;
  }
  tokenText(t) {
    switch (t.type) {
      case "STRING" /* STRING */:
        return `"${t.value}"`;
      case "AT_CODE" /* AT_CODE */:
        return `[${t.value}]`;
      case "ASSIGN" /* ASSIGN */:
        return ":=";
      case "NOT_EQUALS" /* NOT_EQUALS */:
        return t.value;
      default:
        return t.value;
    }
  }
  /** Group physical lines into logical statements (handles indented continuations). */
  splitStatements(source) {
    const physical = source.split(/\r?\n/);
    const statements = [];
    let current = "";
    for (const raw of physical) {
      const line = raw.trim();
      if (!line || line.startsWith("--"))
        continue;
      if (this.isStatementStart(line) && current) {
        statements.push(current.trim());
        current = line;
      } else if (!current) {
        current = line;
      } else {
        current += " " + line;
      }
    }
    if (current.trim())
      statements.push(current.trim());
    return statements;
  }
  isStatementStart(line) {
    if (/^\$[A-Za-z_]\w*/.test(line))
      return true;
    if (/^for_all\b/i.test(line))
      return true;
    if (/^there_exists\b/i.test(line))
      return true;
    const tagged = /^([A-Za-z_][\w]*)\s*:/.exec(line);
    if (!tagged)
      return false;
    const after = line.slice(tagged[0].length).trim();
    const typeMatch = /^([A-Za-z_][\w]*)\s*:=/.exec(after);
    if (typeMatch && RULE_TYPE_NAMES.has(typeMatch[1]))
      return true;
    return true;
  }
  parseStatement(text) {
    const assertion = new ASSERTION();
    const varDecl = /^\$([A-Za-z_]\w*)\s*:\s*([A-Za-z_][\w.]*)\s*:=\s*(.+)$/i.exec(text);
    if (varDecl) {
      const v = new ASSERTION_VARIABLE();
      v.name = `$${varDecl[1]}`;
      v.definition = `${varDecl[2]} := ${varDecl[3].trim()}`;
      assertion.variables = [v];
      assertion.string_expression = text;
      return assertion;
    }
    const varAssign = /^\$([A-Za-z_]\w*)\s*:=\s*(.+)$/is.exec(text);
    if (varAssign) {
      assertion.string_expression = text;
      return assertion;
    }
    const quantified = /^(for_all|there_exists)\s*(.+?)\s+implies\s*(.+)$/is.exec(text.trim());
    if (quantified) {
      assertion.string_expression = text;
      assertion.expression = this.quantified(
        quantified[1].toLowerCase(),
        quantified[2],
        quantified[3]
      );
      return assertion;
    }
    const tagged = /^([A-Za-z_][\w]*)\s*:\s*(.+)$/is.exec(text);
    if (tagged && !RULE_TYPE_NAMES.has(tagged[1])) {
      assertion.tag = tagged[1];
      assertion.string_expression = tagged[2].trim();
      assertion.expression = this.parseExpression(assertion.string_expression);
      return assertion;
    }
    assertion.string_expression = text;
    assertion.expression = this.parseExpression(text);
    return assertion;
  }
  pathOrExprLeaf(path) {
    const ref = new EXPR_ARCHETYPE_REF();
    ref.reference_type = "attribute";
    ref.path = path;
    ref.item = path;
    return ref;
  }
  /**
   * Build a shallow expression tree for common operators; falls back to undefined.
   */
  parseExpression(text) {
    const trimmed = text.trim();
    const forAll = /^for_all\s*(.+?)\s+implies\s*(.+)$/is.exec(trimmed);
    if (forAll) {
      return this.quantified("for_all", forAll[1], forAll[2]);
    }
    const thereExists = /^there_exists\s*(.+?)\s+implies\s*(.+)$/is.exec(trimmed);
    if (thereExists) {
      return this.quantified("there_exists", thereExists[1], thereExists[2]);
    }
    if (trimmed.startsWith("(")) {
      const inner = this.stripOuterParens(trimmed);
      if (inner !== trimmed) {
        return this.parseExpression(inner);
      }
    }
    const impliesParts = this.splitOutsideParens(trimmed, "implies");
    if (impliesParts && impliesParts.length === 2) {
      return this.binary("implies", impliesParts[0], impliesParts[1]);
    }
    for (const op of [" or ", " xor ", " and "]) {
      const parts = this.splitOutsideParens(trimmed, op.trim());
      if (parts && parts.length >= 2) {
        return this.binary(op.trim(), parts[0], parts.slice(1).join(op));
      }
    }
    const eq = this.splitComparison(trimmed);
    if (eq) {
      return this.binary(eq.op, eq.left, eq.right);
    }
    if (/^exists\s+/i.test(trimmed)) {
      const path = trimmed.replace(/^exists\s+/i, "").trim();
      const leaf = this.pathOrExprLeaf(path);
      leaf.reference_type = "attribute";
      return leaf;
    }
    if (/^not\s+/i.test(trimmed)) {
      const inner = trimmed.replace(/^not\s+/i, "").trim();
      const unary = new EXPR_UNARY_OPERATOR();
      unary.operator = OPERATOR_KIND.from("not");
      unary.operand = this.parseExpression(inner) ?? this.pathOrExprLeaf(inner);
      return unary;
    }
    const memberOf = /^(.+?)\s+member_of\s+(.+)$/is.exec(trimmed);
    if (memberOf) {
      return this.binary("member_of", memberOf[1], memberOf[2]);
    }
    if (trimmed.startsWith("/") || trimmed.includes("/data[")) {
      return this.pathOrExprLeaf(trimmed);
    }
    if (/^\$[A-Za-z_]\w*$/.test(trimmed)) {
      return this.pathOrExprLeaf(trimmed);
    }
    return void 0;
  }
  stripOuterParens(text) {
    let e = text.trim();
    while (e.startsWith("(") && e.endsWith(")")) {
      let depth = 0;
      let wrapped = true;
      for (let i = 0; i < e.length; i++) {
        if (e[i] === "(")
          depth++;
        else if (e[i] === ")")
          depth--;
        if (depth === 0 && i < e.length - 1) {
          wrapped = false;
          break;
        }
      }
      if (!wrapped)
        break;
      e = e.slice(1, -1).trim();
    }
    return e;
  }
  quantified(op, collectionPath, condition) {
    const bin = new EXPR_BINARY_OPERATOR();
    bin.operator = OPERATOR_KIND.from(op);
    bin.left_operand = this.pathOrExprLeaf(collectionPath.trim());
    bin.right_operand = this.parseExpression(condition.trim()) ?? this.pathOrExprLeaf(condition.trim());
    return bin;
  }
  splitComparison(text) {
    for (const op of ["=", "/=", "!=", ">=", "<=", ">", "<"]) {
      const idx = this.findOperator(text, op);
      if (idx > 0) {
        return {
          op,
          left: text.slice(0, idx).trim(),
          right: text.slice(idx + op.length).trim()
        };
      }
    }
    return void 0;
  }
  findOperator(text, op) {
    let depth = 0;
    for (let i = 0; i <= text.length - op.length; i++) {
      const c = text[i];
      if (c === "(")
        depth++;
      else if (c === ")")
        depth--;
      else if (depth === 0 && text.slice(i, i + op.length) === op) {
        if (op === "=") {
          if (i > 0 && (text[i - 1] === ">" || text[i - 1] === "<" || text[i - 1] === "!")) {
            continue;
          }
          if (i + 1 < text.length && text[i + 1] === "=")
            continue;
        }
        return i;
      }
    }
    return -1;
  }
  splitOutsideParens(text, sep2) {
    const lower = text.toLowerCase();
    const needle = sep2.toLowerCase();
    let depth = 0;
    for (let i = 0; i <= text.length - needle.length; i++) {
      const c = text[i];
      if (c === "(")
        depth++;
      else if (c === ")")
        depth--;
      else if (depth === 0 && lower.slice(i, i + needle.length) === needle && (i === 0 || /\s/.test(text[i - 1])) && (i + needle.length >= text.length || /\s/.test(text[i + needle.length]))) {
        return [
          text.slice(0, i).trim(),
          text.slice(i + needle.length).trim()
        ];
      }
    }
    return void 0;
  }
  binary(op, leftText, rightText) {
    const bin = new EXPR_BINARY_OPERATOR();
    bin.operator = OPERATOR_KIND.from(op);
    bin.left_operand = this.parseExpression(leftText) ?? this.pathOrExprLeaf(leftText);
    bin.right_operand = this.parseExpression(rightText) ?? this.pathOrExprLeaf(rightText);
    return bin;
  }
};

// parser/aom_odin_sections.ts
function applyAnnotationsOdin(archetype, data) {
  const ann = new RESOURCE_ANNOTATIONS();
  const bag = ann;
  if (data.documentation !== void 0) {
    bag.documentation = data.documentation;
  } else if (Object.keys(data).length > 0) {
    bag.documentation = data;
  }
  archetype.annotations = ann;
}
function applyRmOverlayOdin(archetype, data) {
  const overlay = new RM_OVERLAY();
  const bag = overlay;
  if (data.rm_visibility !== void 0) {
    bag.rm_visibility = data.rm_visibility;
  } else if (Object.keys(data).length > 0) {
    bag.rm_visibility = data;
  }
  archetype.rm_overlay = overlay;
}
function getAnnotationsDocumentation(archetype) {
  const ann = archetype.annotations;
  if (!ann)
    return void 0;
  const doc = ann.documentation;
  return doc && typeof doc === "object" ? doc : void 0;
}
function getRmOverlayVisibility(archetype) {
  const overlay = archetype.rm_overlay;
  if (!overlay)
    return void 0;
  const vis = overlay.rm_visibility;
  return vis && typeof vis === "object" ? vis : void 0;
}

// parser/adl2_parser.ts
var ADL2Parser = class {
  tokens;
  position = 0;
  errors = [];
  warnings = [];
  constructor(tokens) {
    this.tokens = tokens;
  }
  /** Warn (not fail) on an at-coded artefact with an ADL 2.0–2.3 header. */
  warnCodingVersion(artefact) {
    const warning = adl2CodingVersionWarning(artefact);
    if (warning)
      this.warnings.push(warning);
  }
  /**
   * Parse ADL2 text from tokens
   */
  parse() {
    if (this.isAtEnd()) {
      throw this.error("Empty ADL2 input");
    }
    const keyword = this.peek().type;
    if (keyword === "TEMPLATE" /* TEMPLATE */) {
      const template = this.parseTemplate();
      this.warnCodingVersion(template);
      const overlays = [];
      while (this.check("TEMPLATE_OVERLAY" /* TEMPLATE_OVERLAY */)) {
        this.advance();
        const overlay = this.parseAuthoredArchetype(
          new TEMPLATE_OVERLAY()
        );
        overlay.adl_version ??= template.adl_version;
        overlay.rm_release ??= template.rm_release;
        overlays.push(overlay);
      }
      if (!this.isAtEnd()) {
        throw this.error(`Unexpected '${this.peek().value}' after template`);
      }
      if (overlays.length)
        template.overlays = overlays;
      return {
        kind: "template",
        template,
        ...overlays.length ? { overlays } : {},
        errors: this.errors,
        warnings: this.warnings
      };
    }
    if (keyword === "OPERATIONAL_TEMPLATE" /* OPERATIONAL_TEMPLATE */) {
      const operationalTemplate = this.parseOperationalTemplate();
      this.warnCodingVersion(operationalTemplate);
      applyOperationalTemplateTermScopes(
        operationalTemplate
      );
      restoreSyntheticNodeIds(operationalTemplate);
      const otherDetails = operationalTemplate.description?.other_details;
      if (typeof otherDetails?.template_id === "string") {
        operationalTemplate.template_id = otherDetails.template_id;
      }
      return {
        kind: "operational_template",
        operationalTemplate,
        errors: this.errors,
        warnings: this.warnings
      };
    }
    if (keyword === "TEMPLATE_OVERLAY" /* TEMPLATE_OVERLAY */) {
      this.advance();
      const archetype = this.parseAuthoredArchetype(
        new TEMPLATE_OVERLAY()
      );
      this.warnCodingVersion(archetype);
      return { kind: "archetype", archetype, errors: this.errors, warnings: this.warnings };
    }
    if (keyword === "ARCHETYPE" /* ARCHETYPE */) {
      const archetype = this.parseArchetype();
      this.warnCodingVersion(archetype);
      return { kind: "archetype", archetype, errors: this.errors, warnings: this.warnings };
    }
    throw this.error(
      `Expected 'archetype', 'template', 'template_overlay', or 'operational_template', got ${this.peek().value}`
    );
  }
  parseTemplate() {
    this.consumeKeyword("TEMPLATE" /* TEMPLATE */, "Expected 'template' keyword");
    return this.parseAuthoredArchetype(new TEMPLATE());
  }
  parseOperationalTemplate() {
    this.consumeKeyword(
      "OPERATIONAL_TEMPLATE" /* OPERATIONAL_TEMPLATE */,
      "Expected 'operational_template' keyword"
    );
    return this.parseAuthoredArchetype(new OPERATIONAL_TEMPLATE());
  }
  parseArchetype() {
    this.consumeKeyword("ARCHETYPE" /* ARCHETYPE */, "Expected 'archetype' keyword");
    return this.parseAuthoredArchetype(new ARCHETYPE());
  }
  parseAuthoredArchetype(archetype) {
    const metadata = this.parseMetadata();
    const archetypeId = this.parseArchetypeId();
    let parentId;
    if (this.check("SPECIALIZE" /* SPECIALIZE */)) {
      this.advance();
      parentId = this.parseArchetypeId();
    }
    archetype.archetype_id = new ARCHETYPE_ID();
    archetype.archetype_id.value = archetypeId;
    if (metadata.adl_version) {
      archetype.adl_version = metadata.adl_version;
    }
    if (metadata.rm_release) {
      archetype.rm_release = metadata.rm_release;
    }
    if (parentId) {
      archetype.parent_archetype_id = new ARCHETYPE_ID();
      archetype.parent_archetype_id.value = parentId;
    }
    while (!this.isAtEnd()) {
      if (this.check("LANGUAGE" /* LANGUAGE */)) {
        this.parseLanguageSection(archetype);
      } else if (this.check("DESCRIPTION" /* DESCRIPTION */)) {
        this.parseDescriptionSection(archetype);
      } else if (this.check("DEFINITION" /* DEFINITION */)) {
        this.parseDefinitionSection(archetype);
      } else if (this.check("RULES" /* RULES */)) {
        this.parseRulesSection(archetype);
      } else if (this.check("TERMINOLOGY" /* TERMINOLOGY */) || this.check("ONTOLOGY" /* ONTOLOGY */)) {
        this.parseTerminologySection(archetype);
      } else if (this.check("ANNOTATIONS" /* ANNOTATIONS */)) {
        this.parseAnnotationsSection(archetype);
      } else if (this.check("RM_OVERLAY" /* RM_OVERLAY */)) {
        this.parseRmOverlaySection(archetype);
      } else if (this.check("COMPONENT_TERMINOLOGIES" /* COMPONENT_TERMINOLOGIES */)) {
        if (archetype instanceof OPERATIONAL_TEMPLATE) {
          this.parseComponentTerminologiesSection(archetype);
        } else {
          this.skipToNextSection();
        }
      } else {
        break;
      }
    }
    return archetype;
  }
  parseMetadata() {
    const metadata = {};
    if (!this.check("LPAREN" /* LPAREN */)) {
      return metadata;
    }
    this.consume("LPAREN" /* LPAREN */, "Expected '(' for metadata");
    while (!this.check("RPAREN" /* RPAREN */) && !this.isAtEnd()) {
      const key = this.consume("IDENTIFIER" /* IDENTIFIER */, "Expected metadata key");
      let value;
      if (this.check("EQUALS" /* EQUALS */)) {
        this.advance();
        value = this.parseMetadataValue();
      } else {
        value = "true";
      }
      metadata[key.value] = value;
      if (this.check("SEMICOLON" /* SEMICOLON */) || this.check("COMMA" /* COMMA */)) {
        this.advance();
      }
    }
    this.consume("RPAREN" /* RPAREN */, "Expected ')' to close metadata");
    return metadata;
  }
  /**
   * Header metadata value. Quoted strings keep their decoded STRING token.
   * Any other value is the concatenation of tokens up to the next `;`, `,`
   * or `)`, so GUIDs such as `uid=ac331b21-...` are accepted even when the
   * lexer emits an at/ac/id code plus the rest of the identifier (#328).
   */
  parseMetadataValue() {
    if (this.check("STRING" /* STRING */)) {
      return this.advance().value;
    }
    if (this.isAtEnd() || this.check("SEMICOLON" /* SEMICOLON */) || this.check("COMMA" /* COMMA */) || this.check("RPAREN" /* RPAREN */)) {
      throw this.error("Expected metadata value");
    }
    let value = "";
    while (!this.isAtEnd() && !this.check("SEMICOLON" /* SEMICOLON */) && !this.check("COMMA" /* COMMA */) && !this.check("RPAREN" /* RPAREN */)) {
      value += this.advance().value;
    }
    return value;
  }
  parseArchetypeId() {
    let id = "";
    while (!this.isAtEnd()) {
      if (this.check("IDENTIFIER" /* IDENTIFIER */)) {
        id += this.advance().value;
      } else if (this.check("DOT" /* DOT */)) {
        id += this.advance().value;
      } else if (this.check("REAL" /* REAL */)) {
        id += this.advance().value;
      } else if (this.check("INTEGER" /* INTEGER */) && id.endsWith(".")) {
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
  parseLanguageSection(archetype) {
    this.consumeKeyword("LANGUAGE" /* LANGUAGE */, "Expected 'language' keyword");
    const odinTokens = this.collectOdinTokens();
    const odinParser = new OdinParser(odinTokens);
    const languageData = odinParser.parse();
    const lang = mapOriginalLanguage(languageData);
    if (lang)
      archetype.original_language = lang;
    if (languageData.translations !== void 0) {
      archetype.translations = languageData.translations;
    }
  }
  parseDescriptionSection(archetype) {
    this.consumeKeyword("DESCRIPTION" /* DESCRIPTION */, "Expected 'description' keyword");
    const odinTokens = this.collectOdinTokens();
    const odinParser = new OdinParser(odinTokens);
    const descriptionData = odinParser.parse();
    if (Object.keys(descriptionData).length > 0) {
      archetype.description = mapDescription(descriptionData);
    }
  }
  parseDefinitionSection(archetype) {
    this.consumeKeyword("DEFINITION" /* DEFINITION */, "Expected 'definition' keyword");
    const defTokens = this.collectDefinitionTokens();
    const cadlParser = new CadlParser(defTokens);
    try {
      const definition = cadlParser.parseComplexObject();
      archetype.definition = definition;
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      const fatal = `Definition section parsing error: ${message}`;
      this.errors.push(fatal);
      throw this.error(
        `Failed to parse definition section (fatal cADL error): ${message}`
      );
    }
  }
  collectDefinitionTokens() {
    const defTokens = [];
    let depth = 0;
    while (!this.isAtEnd()) {
      const token = this.peek();
      if (token.type === "LBRACE" /* LBRACE */) {
        depth++;
      } else if (token.type === "RBRACE" /* RBRACE */) {
        depth--;
      }
      if (depth === 0 && (token.type === "LANGUAGE" /* LANGUAGE */ || token.type === "DESCRIPTION" /* DESCRIPTION */ || token.type === "RULES" /* RULES */ || token.type === "TERMINOLOGY" /* TERMINOLOGY */ || token.type === "ONTOLOGY" /* ONTOLOGY */ || token.type === "ANNOTATIONS" /* ANNOTATIONS */ || token.type === "RM_OVERLAY" /* RM_OVERLAY */ || token.type === "TEMPLATE_OVERLAY" /* TEMPLATE_OVERLAY */)) {
        break;
      }
      defTokens.push(this.advance());
    }
    defTokens.push({
      type: "EOF" /* EOF */,
      value: "",
      line: this.peek().line,
      column: this.peek().column
    });
    return defTokens;
  }
  parseRulesSection(archetype) {
    this.consumeKeyword("RULES" /* RULES */, "Expected 'rules' keyword");
    const rulesTokens = this.collectRulesTokens();
    const { assertions, warnings } = new RulesParser(rulesTokens).parse();
    archetype.invariants = assertions.length > 0 ? assertions : void 0;
    this.warnings.push(...warnings);
  }
  collectRulesTokens() {
    const out = [];
    while (!this.isAtEnd()) {
      const token = this.peek();
      if (token.type === "TERMINOLOGY" /* TERMINOLOGY */ || token.type === "ANNOTATIONS" /* ANNOTATIONS */ || token.type === "RM_OVERLAY" /* RM_OVERLAY */ || token.type === "COMPONENT_TERMINOLOGIES" /* COMPONENT_TERMINOLOGIES */ || token.type === "TEMPLATE_OVERLAY" /* TEMPLATE_OVERLAY */) {
        break;
      }
      out.push(this.advance());
    }
    out.push({
      type: "EOF" /* EOF */,
      value: "",
      line: this.peek().line,
      column: this.peek().column
    });
    return out;
  }
  parseComponentTerminologiesSection(opt) {
    this.consumeKeyword(
      "COMPONENT_TERMINOLOGIES" /* COMPONENT_TERMINOLOGIES */,
      "Expected 'component_terminologies' keyword"
    );
    const odinTokens = this.collectOdinTokens();
    try {
      const odinParser = new OdinParser(odinTokens);
      const data = odinParser.parse();
      const scoped = opt;
      const index = {
        ...scoped.archetype_term_definitions ?? {}
      };
      for (const [archId, bag] of Object.entries(data)) {
        if (!bag || typeof bag !== "object" || Array.isArray(bag))
          continue;
        const rawBindings = bag.term_bindings;
        if (rawBindings && typeof rawBindings === "object" && !Array.isArray(rawBindings)) {
          const meta2 = opt;
          (meta2.archetype_term_bindings ??= {})[archId] = rawBindings;
        }
        const termDefs = bag.term_definitions;
        if (termDefs === void 0)
          continue;
        const table = mapTermDefinitions(termDefs);
        index[archId] = { ...index[archId] ?? {}, ...table };
      }
      scoped.archetype_term_definitions = index;
    } catch (e) {
      this.warnings.push(
        `component_terminologies section parse error: ${e instanceof Error ? e.message : String(e)}`
      );
    }
  }
  parseTerminologySection(archetype) {
    if (this.check("ONTOLOGY" /* ONTOLOGY */)) {
      this.advance();
    } else {
      this.consumeKeyword(
        "TERMINOLOGY" /* TERMINOLOGY */,
        "Expected 'terminology' keyword"
      );
    }
    const odinTokens = this.collectOdinTokens();
    try {
      const odinParser = new OdinParser(odinTokens);
      const terminologyData = odinParser.parse();
      applyTerminologyOdin(archetype, terminologyData);
    } catch (e) {
      this.warnings.push(
        `Terminology section parse error: ${e instanceof Error ? e.message : String(e)}`
      );
      archetype.ontology = archetype.ontology ?? new ARCHETYPE_ONTOLOGY();
    }
  }
  parseAnnotationsSection(archetype) {
    this.consumeKeyword(
      "ANNOTATIONS" /* ANNOTATIONS */,
      "Expected 'annotations' keyword"
    );
    const odinTokens = this.collectOdinTokens();
    try {
      const odinParser = new OdinParser(odinTokens);
      const data = odinParser.parse();
      applyAnnotationsOdin(archetype, data);
    } catch (e) {
      this.warnings.push(
        `Annotations section parse error: ${e instanceof Error ? e.message : String(e)}`
      );
    }
  }
  parseRmOverlaySection(archetype) {
    this.consumeKeyword(
      "RM_OVERLAY" /* RM_OVERLAY */,
      "Expected 'rm_overlay' keyword"
    );
    const odinTokens = this.collectOdinTokens();
    try {
      const odinParser = new OdinParser(odinTokens);
      const data = odinParser.parse();
      applyRmOverlayOdin(archetype, data);
    } catch (e) {
      this.warnings.push(
        `rm_overlay section parse error: ${e instanceof Error ? e.message : String(e)}`
      );
    }
  }
  collectOdinTokens() {
    const odinTokens = [];
    let depth = 0;
    let hasContent = false;
    while (!this.isAtEnd()) {
      const token = this.peek();
      if (token.type === "LANGLE" /* LANGLE */) {
        depth++;
        hasContent = true;
      } else if (token.type === "RANGLE" /* RANGLE */) {
        depth--;
      }
      if (depth === 0 && hasContent && (token.type === "LANGUAGE" /* LANGUAGE */ || token.type === "DESCRIPTION" /* DESCRIPTION */ || token.type === "DEFINITION" /* DEFINITION */ || token.type === "RULES" /* RULES */ || token.type === "TERMINOLOGY" /* TERMINOLOGY */ || token.type === "ONTOLOGY" /* ONTOLOGY */ || token.type === "ANNOTATIONS" /* ANNOTATIONS */ || token.type === "RM_OVERLAY" /* RM_OVERLAY */ || token.type === "COMPONENT_TERMINOLOGIES" /* COMPONENT_TERMINOLOGIES */ || token.type === "TEMPLATE_OVERLAY" /* TEMPLATE_OVERLAY */)) {
        break;
      }
      odinTokens.push(this.advance());
    }
    odinTokens.push({
      type: "EOF" /* EOF */,
      value: "",
      line: this.peek().line,
      column: this.peek().column
    });
    return odinTokens;
  }
  skipToNextSection() {
    let depth = 0;
    while (!this.isAtEnd()) {
      const token = this.peek();
      if (token.type === "LBRACE" /* LBRACE */) {
        depth++;
      } else if (token.type === "RBRACE" /* RBRACE */) {
        depth--;
      }
      if (depth === 0 && (token.type === "LANGUAGE" /* LANGUAGE */ || token.type === "DESCRIPTION" /* DESCRIPTION */ || token.type === "DEFINITION" /* DEFINITION */ || token.type === "RULES" /* RULES */ || token.type === "TERMINOLOGY" /* TERMINOLOGY */ || token.type === "ANNOTATIONS" /* ANNOTATIONS */ || token.type === "COMPONENT_TERMINOLOGIES" /* COMPONENT_TERMINOLOGIES */ || token.type === "RM_OVERLAY" /* RM_OVERLAY */ || token.type === "TEMPLATE_OVERLAY" /* TEMPLATE_OVERLAY */)) {
        break;
      }
      this.advance();
    }
  }
  // Token navigation helpers
  check(type) {
    if (this.isAtEnd())
      return false;
    return this.peek().type === type;
  }
  advance() {
    if (!this.isAtEnd())
      this.position++;
    return this.previous();
  }
  consume(type, message) {
    if (this.check(type))
      return this.advance();
    throw this.error(message);
  }
  consumeKeyword(type, message) {
    if (this.check(type))
      return this.advance();
    throw this.error(message);
  }
  peek() {
    return this.tokens[this.position];
  }
  previous() {
    return this.tokens[this.position - 1];
  }
  isAtEnd() {
    return this.position >= this.tokens.length || this.peek().type === "EOF" /* EOF */;
  }
  error(message) {
    const token = this.peek();
    return new Error(
      `Parse error at line ${token.line}, column ${token.column}: ${message}`
    );
  }
};

// parser/adl_version.ts
function hasSectionHeader(source, section) {
  return new RegExp(`^[ \\t]*${section}\\b`, "im").test(source);
}
function detectAdlVersion(source) {
  const head = source.slice(0, 1200);
  const meta2 = head.match(/adl_version\s*=\s*([\d.]+)/i);
  if (meta2) {
    const v = meta2[1];
    if (v.startsWith("2"))
      return "2.x";
    if (v.startsWith("1.4") || v.startsWith("1.5"))
      return "1.4";
  }
  const hasTerminology = hasSectionHeader(source, "terminology");
  const hasOntology = hasSectionHeader(source, "ontology");
  if (hasOntology && !hasTerminology)
    return "1.4";
  for (const name of [
    "constraint_definitions",
    "constraint_bindings",
    "terminologies_available"
  ]) {
    if (hasSectionHeader(source, name))
      return "1.4";
  }
  if (/\badl_version\s*=\s*2/i.test(head))
    return "2.x";
  if (hasTerminology)
    return "2.x";
  return "unknown";
}

// parser/legacy/opt14_code_mapping.ts
var OPT14_CODE_MAPPING_VERSION = opt14CodeMappingVersion(
  DEFAULT_ADL2_CODING_SYSTEM
);
var CODE_RE = /^(at|ac|id)(\d+)((?:\.\d+)*)$/i;
function isAdl14AtCode(code) {
  return !!code && /^at\d+(?:\.\d+)*$/i.test(code);
}
var Opt14CodeMapper = class {
  coding;
  constructor(coding = DEFAULT_ADL2_CODING_SYSTEM) {
    this.coding = coding;
  }
  /** ADL 1.4 node id → ADL2 node code for the chosen coding system. */
  nodeIdToAdl2(code) {
    if (!isAdl14AtCode(code))
      return code;
    if (this.coding === "at-coded")
      return code;
    return adl14AtToId(code);
  }
  /** ADL 1.4 value at-code → ADL2 value code. */
  valueCodeToAdl2(code) {
    if (!isAdl14AtCode(code))
      return code;
    if (this.coding === "at-coded")
      return code;
    return bumpFirstSegment("at", code);
  }
  /** ADL 1.4 value-set ac-code → ADL2 ac-code. */
  valueSetCodeToAdl2(code) {
    if (!/^ac\d+(?:\.\d+)*$/i.test(code))
      return code;
    if (this.coding === "at-coded")
      return code;
    return bumpFirstSegment("ac", code);
  }
  /** Replace node at-codes inside an archetype path. */
  pathToAdl2(path) {
    return path.replace(
      /\[(at\d+(?:\.\d+)*)(?=[\],\s])/gi,
      (_m, code) => `[${this.nodeIdToAdl2(code)}`
    );
  }
  terminologyKeyToAdl2(code, nodeIds, valueCodes) {
    if (/^ac\d+(?:\.\d+)*$/i.test(code)) {
      return this.valueSetCodeToAdl2(code);
    }
    if (!isAdl14AtCode(code))
      return code;
    if (valueCodes.has(code))
      return this.valueCodeToAdl2(code);
    if (nodeIds.has(code))
      return this.nodeIdToAdl2(code);
    return this.nodeIdToAdl2(code);
  }
  createMinter() {
    return new Opt14CodeMinter(this.coding);
  }
};
function opt14CodeMapper(options) {
  return new Opt14CodeMapper(resolveAdl2CodingSystem(options));
}
function bumpFirstSegment(prefix, code) {
  const m = CODE_RE.exec(code);
  if (!m)
    return code;
  const first = m[2];
  const rest = m[3] ?? "";
  if (/^0+$/.test(first) && rest)
    return `${prefix}0${rest}`;
  return `${prefix}${parseInt(first, 10) + 1}${rest}`;
}
function topLevelCodeNumber(code) {
  if (!code)
    return 0;
  const m = CODE_RE.exec(code);
  if (!m || m[3])
    return 0;
  return parseInt(m[2], 10);
}
function mintAtNodeCode(n) {
  if (n < 1e3)
    return `at${String(n).padStart(4, "0")}`;
  return `at${n}`;
}
var MINTED_NODE_CODE_START = 9e3;
var Opt14CodeMinter = class {
  nodeCounter = 0;
  acCounter = 0;
  coding;
  constructor(coding = DEFAULT_ADL2_CODING_SYSTEM) {
    this.coding = coding;
  }
  /** Record an existing ADL2 code so minted codes never collide with it. */
  seen(code) {
    if (!code)
      return;
    const m = CODE_RE.exec(code);
    if (!m)
      return;
    const n = topLevelCodeNumber(code);
    const p = m[1].toLowerCase();
    if (this.coding === "at-coded") {
      if (p === "at")
        this.nodeCounter = Math.max(this.nodeCounter, n);
    } else {
      if (p === "id" || p === "at") {
        this.nodeCounter = Math.max(this.nodeCounter, n);
      }
    }
    if (p === "ac")
      this.acCounter = Math.max(this.acCounter, n);
  }
  /** Mint a new node id (id-code or at-code depending on coding system). */
  nextNodeId() {
    this.nodeCounter = Math.max(this.nodeCounter + 1, MINTED_NODE_CODE_START);
    if (this.coding === "at-coded")
      return mintAtNodeCode(this.nodeCounter);
    return `id${this.nodeCounter}`;
  }
  /** @deprecated Use {@link nextNodeId}. */
  nextId() {
    return this.nextNodeId();
  }
  nextAc() {
    this.acCounter += 1;
    return `ac${this.acCounter}`;
  }
};
function collectAdl14NodeAndValueCodes(definitionOrRules) {
  const nodeIds = /* @__PURE__ */ new Set();
  const allAt = /* @__PURE__ */ new Set();
  for (const m of definitionOrRules.matchAll(
    /\b[A-Z][A-Z0-9_]*\[(at\d+(?:\.\d+)*)\]/gi
  )) {
    nodeIds.add(m[1]);
  }
  for (const m of definitionOrRules.matchAll(/\[(at\d+(?:\.\d+)*)\]/gi)) {
    allAt.add(m[1]);
  }
  const valueCodes = /* @__PURE__ */ new Set();
  for (const code of allAt) {
    if (!nodeIds.has(code))
      valueCodes.add(code);
  }
  return { nodeIds, valueCodes };
}
function opt14TerminologyKeyToAdl2(code, nodeIds, valueCodes, options) {
  return opt14CodeMapper(options).terminologyKeyToAdl2(
    code,
    nodeIds,
    valueCodes
  );
}

// parser/adl14_to_adl2_converter.ts
var DEFAULT_OPTS = {
  rmRelease: "1.0.4",
  markGenerated: true
};
function convertAdl14ToAdl2(source, options) {
  const opts = {
    ...DEFAULT_OPTS,
    ...options,
    targetAdlVersion: options?.targetAdlVersion ?? adl2VersionFor(resolveAdl2CodingSystem(options), "2.0.6")
  };
  const warnings = [];
  const version = detectAdlVersion(source);
  if (version === "2.x") {
    return { adl2Text: source, converted: false, warnings };
  }
  if (version === "unknown") {
    warnings.push(
      "ADL version not detected; applying light ADL 1.4 normalisation heuristics."
    );
  }
  let text = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  text = normalizeArchetypeHeader(text, opts, warnings);
  text = removeStandaloneSections(text, ["concept", "revision"], warnings);
  text = renameSectionKeyword(text, "ontology", "terminology");
  text = renameSectionKeyword(text, "constraint_bindings", "term_bindings");
  text = stripTerminologiesAvailable(text);
  text = flattenTermDefinitionItemsWrappers(text);
  const coding = resolveAdl2CodingSystem(options);
  const codeScopes = collectAdl14NodeAndValueCodesFromArchetype(text);
  text = convertTerminologyAcCodes(text, warnings, codeScopes, options);
  text = mergeConstraintDefinitionsIntoTermDefinitions(text, warnings, codeScopes);
  text = migrateValueSetsSection(text, warnings, codeScopes, options);
  if (coding === "id-coded") {
    text = convertDefinitionNodeIds(text);
  }
  text = convertAdl14DomainTypeBlocks(text, warnings, codeScopes, options);
  text = stripDeprecatedMatchesAny(text);
  text = normalizeArchetypeHridVersion(text, warnings);
  return { adl2Text: text, converted: true, warnings };
}
function normalizeArchetypeHeader(text, opts, warnings) {
  const lines = text.split("\n");
  const out = [];
  let headerDone = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!headerDone && /^archetype\b/i.test(trimmed)) {
      if (trimmed.includes("(") && /adl_version/i.test(trimmed)) {
        if (!/adl_version\s*=\s*2/i.test(trimmed)) {
          warnings.push("Updated adl_version in header to ADL 2.x.");
          out.push(
            line.replace(
              /adl_version\s*=\s*[^;)]+/i,
              `adl_version=${opts.targetAdlVersion}`
            )
          );
        } else {
          out.push(line);
        }
        headerDone = true;
        continue;
      }
      const meta2 = [
        `adl_version=${opts.targetAdlVersion}`,
        `rm_release=${opts.rmRelease}`
      ];
      if (opts.markGenerated)
        meta2.push("generated");
      out.push(`archetype (${meta2.join("; ")})`);
      warnings.push("Inserted ADL 2 metadata on archetype header.");
      headerDone = true;
      continue;
    }
    out.push(line);
  }
  return out.join("\n");
}
function removeStandaloneSections(text, sectionNames, warnings) {
  let result = text;
  for (const name of sectionNames) {
    const re = new RegExp(
      `^(${name})[ \\t]*\\n([\\s\\S]*?)(?=^(?:language|description|definition|ontology|terminology|rules|annotations|rm_overlay|concept|revision|archetype|template|operational_template)\\b|\\Z)`,
      "gim"
    );
    if (re.test(result)) {
      warnings.push(`Removed ADL 1.4 '${name}' section.`);
      result = result.replace(re, "");
    }
  }
  return result;
}
function renameSectionKeyword(text, from, to) {
  return text.replace(
    new RegExp(`^([ \\t]*)${from}\\b`, "gim"),
    `$1${to}`
  );
}
function stripTerminologiesAvailable(text) {
  return text.replace(
    /^[ \t]*terminologies_available\s*=\s*<[^>]*>\s*\n?/gim,
    ""
  );
}
function flattenTermDefinitionItemsWrappers(text) {
  return text.replace(
    /^([ \t]*)items\s*=\s*<\s*\n([\s\S]*?)^\1>/gm,
    (_match, indent, body) => {
      const inner = body.split("\n").map((l) => `${indent}    ${l.trimStart()}`);
      return inner.join("\n") + "\n";
    }
  );
}
function collectAdl14NodeAndValueCodesFromArchetype(text) {
  const nodeIds = /* @__PURE__ */ new Set();
  const valueCodes = /* @__PURE__ */ new Set();
  const sections = splitTopLevelSections(text);
  for (const sec of sections) {
    const header = sec.header.trim().toLowerCase();
    if (header !== "definition" && header !== "rules")
      continue;
    const part = collectAdl14NodeAndValueCodes(sec.body);
    part.nodeIds.forEach((c) => nodeIds.add(c));
    part.valueCodes.forEach((c) => valueCodes.add(c));
    if (header === "definition") {
      const stripped = stripCommentsAndStringsForScan(sec.body);
      for (const m of stripped.matchAll(
        /[+-]?\d+\s*\|\s*\[local::(at\d+(?:\.\d+)*)\]/gi
      )) {
        if (!nodeIds.has(m[1]))
          valueCodes.add(m[1]);
      }
    }
  }
  return { nodeIds, valueCodes };
}
function stripCommentsAndStringsForScan(body) {
  let out = "";
  let pos = 0;
  const len = body.length;
  while (pos < len) {
    const ch = body[pos];
    if (ch === "-" && body[pos + 1] === "-") {
      const nl = body.indexOf("\n", pos);
      const end = nl === -1 ? len : nl + 1;
      out += "\n";
      pos = end;
      continue;
    }
    if (ch === '"') {
      const end = skipQuotedString(body, pos);
      out += " ";
      pos = end;
      continue;
    }
    out += ch;
    pos++;
  }
  return out;
}
function convertTerminologyAcCodes(text, warnings, codeScopes, options) {
  const sections = splitTopLevelSections(text);
  let changed = false;
  const converted = sections.map((sec) => {
    const header = sec.header.trim().toLowerCase();
    if (header !== "ontology" && header !== "terminology")
      return sec.raw;
    const body = convertAcCodeKeysInTerminologyBody(
      sec.body,
      codeScopes.nodeIds,
      codeScopes.valueCodes,
      options
    );
    if (body !== sec.body)
      changed = true;
    return sec.header + "\n" + body;
  });
  if (changed && resolveAdl2CodingSystem(options) === "id-coded") {
    warnings.push(
      "Converted ADL 1.4 at-codes in terminology to ADL2 id-codes (at0000 \u2192 id1)."
    );
  } else if (changed) {
    warnings.push(
      "Normalised ADL 1.4 terminology keys for at-coded ADL2."
    );
  }
  return converted.join("\n");
}
function convertAcCodeKeysInTerminologyBody(body, nodeIds, valueCodes, options) {
  const mapKey = (code) => opt14TerminologyKeyToAdl2(code, nodeIds, valueCodes, options);
  return body.replace(
    /\["(at\d+(?:\.\d+)*|ac[\d.]+)"\]/gi,
    (_m, code) => `["${mapKey(code)}"]`
  ).replace(
    /\[(at\d+(?:\.\d+)*|ac[\d.]+)\]/gi,
    (_m, code) => `[${mapKey(code)}]`
  );
}
function adl14AtToId(code) {
  const m = /^at(\d+)((?:\.\d+)*)$/i.exec(code);
  if (!m)
    return code;
  if (/^at0\./i.test(code))
    return `id0${m[2]}`;
  return `id${parseInt(m[1], 10) + 1}${m[2] ?? ""}`;
}
function parseTermTableEntries(block) {
  const entries = [];
  const re = /\["([^"]+)"\]\s*=\s*</g;
  let m;
  while ((m = re.exec(block)) !== null) {
    const open = block.indexOf("<", m.index);
    let depth = 0;
    let close = open;
    for (let i = open; i < block.length; i++) {
      if (block[i] === "<")
        depth++;
      else if (block[i] === ">") {
        depth--;
        if (depth === 0) {
          close = i;
          break;
        }
      }
    }
    const body = block.slice(open + 1, close).trim();
    entries.push({
      code: m[1],
      lines: body ? body.split("\n").map((l) => l.trimEnd()) : []
    });
  }
  return entries;
}
function mergeTermEntryLines(existing, incoming) {
  const map = /* @__PURE__ */ new Map();
  for (const line of existing) {
    const kv = /^(\w+)\s*=/.exec(line.trim());
    if (kv)
      map.set(kv[1], line);
  }
  for (const line of incoming) {
    const kv = /^(\w+)\s*=/.exec(line.trim());
    if (kv)
      map.set(kv[1], line);
    else if (line.trim())
      map.set(`__${map.size}`, line);
  }
  return [...map.values()];
}
function parseLanguageBlocks(block) {
  const langs = /* @__PURE__ */ new Map();
  const re = /\["([^"]+)"\]\s*=\s*</g;
  let m;
  while ((m = re.exec(block)) !== null) {
    const open = block.indexOf("<", m.index);
    let depth = 0;
    for (let i = open; i < block.length; i++) {
      if (block[i] === "<")
        depth++;
      else if (block[i] === ">") {
        depth--;
        if (depth === 0) {
          langs.set(m[1], block.slice(open + 1, i));
          break;
        }
      }
    }
  }
  return langs;
}
function mergeLanguageTermBlocks(termDefsBlock, constraintDefsBlock, codeScopes) {
  const termLangs = parseLanguageBlocks(termDefsBlock);
  const constraintLangs = parseLanguageBlocks(constraintDefsBlock);
  for (const [lang, constraintInner] of constraintLangs) {
    const termInner = termLangs.get(lang) ?? "";
    const termEntries = parseTermTableEntries(termInner);
    const constraintEntries = parseTermTableEntries(constraintInner);
    const byCode = new Map(termEntries.map((e) => [e.code, e]));
    for (const ce of constraintEntries) {
      const idCode = opt14TerminologyKeyToAdl2(
        ce.code,
        codeScopes.nodeIds,
        codeScopes.valueCodes
      );
      const existing = byCode.get(idCode) ?? byCode.get(ce.code);
      if (existing) {
        existing.lines = mergeTermEntryLines(existing.lines, ce.lines);
        byCode.set(existing.code, existing);
      } else {
        byCode.set(idCode, { code: idCode, lines: ce.lines });
      }
    }
    const mergedEntries = [...byCode.values()].map((e) => {
      const inner = e.lines.map((l) => `            ${l.trim()}`).join("\n");
      return `        ["${e.code}"] = <
${inner}
        >`;
    }).join("\n");
    termLangs.set(lang, mergedEntries || termInner.trim());
  }
  return [...termLangs.entries()].map(([lang, inner]) => {
    const body = inner.includes('["') ? inner : inner.trim();
    return `    ["${lang}"] = <
${body}
    >`;
  }).join("\n");
}
function extractOdinAssignmentBlock(text, key) {
  const re = new RegExp(`\\b${key}\\s*=\\s*<`, "i");
  const match = re.exec(text);
  if (!match)
    return void 0;
  const open = text.indexOf("<", match.index);
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "<")
      depth++;
    else if (text[i] === ">") {
      depth--;
      if (depth === 0)
        return text.slice(open + 1, i);
    }
  }
  return void 0;
}
function mergeConstraintDefinitionsIntoTermDefinitions(text, warnings, codeScopes) {
  const termBody = extractOdinAssignmentBlock(text, "term_definitions");
  const constraintBody = extractOdinAssignmentBlock(text, "constraint_definitions");
  if (!termBody || !constraintBody) {
    return text.replace(/\s*constraint_definitions\s*=\s*<[\s\S]*?>\s*/gi, "");
  }
  warnings.push(
    "constraint_definitions merged into term_definitions by code (ADL 1.4 \u2192 2)."
  );
  const merged = mergeLanguageTermBlocks(termBody, constraintBody, codeScopes);
  const termStart = text.search(/\bterm_definitions\s*=/i);
  const termOpen = text.indexOf("<", termStart);
  let depth = 0;
  let termClose = -1;
  for (let i = termOpen; i < text.length; i++) {
    if (text[i] === "<")
      depth++;
    else if (text[i] === ">") {
      depth--;
      if (depth === 0) {
        termClose = i;
        break;
      }
    }
  }
  const before = text.slice(0, termOpen + 1);
  const after = text.slice(termClose);
  const withoutConstraint = after.replace(
    /\s*constraint_definitions\s*=\s*<[\s\S]*?>\s*/i,
    ""
  );
  return `${before}
${merged}
    ${withoutConstraint}`;
}
function migrateValueSetsSection(text, warnings, codeScopes, options) {
  const re = /^([ \t]*)value_sets\s*=\s*<\s*\n([\s\S]*?)^\1>/gim;
  if (!re.test(text))
    return text;
  warnings.push("Normalised value_sets block under terminology.");
  const mapKey = (code) => opt14TerminologyKeyToAdl2(code, codeScopes.nodeIds, codeScopes.valueCodes, options);
  return text.replace(re, (_full, indent, body) => {
    const inner = body.replace(
      /\[(at\d+|ac[\d.]+)\]/gi,
      (_m, code) => `[${mapKey(code)}]`
    );
    return `${indent}value_sets = <
${inner}${indent}>`;
  });
}
function convertAdl14DomainTypeBlocks(text, warnings, codeScopes, options) {
  const sections = splitTopLevelSections(text);
  let quantityCount = 0;
  let ordinalCount = 0;
  const updated = sections.map((sec) => {
    if (!/^definition\b/i.test(sec.header.trim()))
      return sec.raw;
    const qty = convertCDvQuantityBlocksInBody(sec.body);
    quantityCount += qty.count;
    const ord = convertOrdinalShorthandInBody(qty.body, codeScopes, options);
    ordinalCount += ord.count;
    const changed = qty.count > 0 || ord.count > 0;
    return changed ? sec.header + "\n" + ord.body : sec.raw;
  });
  if (quantityCount > 0) {
    warnings.push(
      `Converted ${quantityCount} ADL 1.4 C_DV_QUANTITY block(s) to ADL2 DV_QUANTITY tuple form.`
    );
  }
  if (ordinalCount > 0) {
    warnings.push(
      `Converted ${ordinalCount} ADL 1.4 DV_ORDINAL shorthand block(s) to ADL2 DV_ORDINAL tuple form.`
    );
  }
  return updated.join("\n");
}
function convertCDvQuantityBlocksInBody(body) {
  let out = "";
  let pos = 0;
  let count = 0;
  const len = body.length;
  while (pos < len) {
    const ch = body[pos];
    if (ch === "-" && body[pos + 1] === "-") {
      const nl = body.indexOf("\n", pos);
      const end = nl === -1 ? len : nl + 1;
      out += body.slice(pos, end);
      pos = end;
      continue;
    }
    if (ch === '"') {
      const end = skipQuotedString(body, pos);
      out += body.slice(pos, end);
      pos = end;
      continue;
    }
    if (body.startsWith("C_DV_QUANTITY", pos) && (pos === 0 || !/[A-Za-z0-9_]/.test(body[pos - 1])) && (pos + 13 >= len || !/[A-Za-z0-9_]/.test(body[pos + 13]))) {
      let cursor = pos + 13;
      while (cursor < len && /\s/.test(body[cursor]))
        cursor++;
      if (body[cursor] === "<") {
        const closeIdx = findMatchingOdinAngleClose(body, cursor);
        if (closeIdx > cursor) {
          const inner = body.slice(cursor + 1, closeIdx);
          const lineStart = body.lastIndexOf("\n", pos - 1) + 1;
          const linePrefix = body.slice(lineStart, pos);
          const baseIndent = /^[ \t]*$/.test(linePrefix) ? linePrefix : /^[ \t]*/.exec(linePrefix)?.[0] ?? "";
          const parsed = parseAdl14CDvQuantityOdin(inner);
          out += formatAdl2DvQuantity(parsed, baseIndent);
          pos = closeIdx + 1;
          count++;
          continue;
        }
      }
    }
    out += ch;
    pos++;
  }
  return { body: out, count };
}
function skipWsAndLineComments(text, idx) {
  let i = idx;
  while (i < text.length) {
    if (/\s/.test(text[i])) {
      i++;
    } else if (text[i] === "-" && text[i + 1] === "-") {
      const nl = text.indexOf("\n", i);
      i = nl === -1 ? text.length : nl + 1;
    } else {
      break;
    }
  }
  return i;
}
function convertOrdinalShorthandInBody(body, codeScopes, options) {
  let out = "";
  let pos = 0;
  let count = 0;
  const len = body.length;
  const itemRe = /([+-]?\d+)\s*\|\s*\[([^:\]]+)::([^\]]+)\]/y;
  const assumedRe = /([+-]?\d+)/y;
  while (pos < len) {
    const ch = body[pos];
    if (ch === "-" && body[pos + 1] === "-") {
      const nl = body.indexOf("\n", pos);
      const end = nl === -1 ? len : nl + 1;
      out += body.slice(pos, end);
      pos = end;
      continue;
    }
    if (ch === '"') {
      const end = skipQuotedString(body, pos);
      out += body.slice(pos, end);
      pos = end;
      continue;
    }
    if (ch === "{" && body[pos + 1] === "/") {
      let end = pos + 2;
      while (end < len) {
        if (body[end] === "\\") {
          end += 2;
          continue;
        }
        if (body[end] === "/") {
          end++;
          break;
        }
        end++;
      }
      out += body.slice(pos, end);
      pos = end;
      continue;
    }
    const validBoundary = pos === 0 || /[\s{,]/.test(body[pos - 1]);
    if (validBoundary && (ch === "+" || ch === "-" || ch >= "0" && ch <= "9")) {
      itemRe.lastIndex = pos;
      const first = itemRe.exec(body);
      if (first) {
        const items = [{
          value: first[1].replace(/^\+/, ""),
          terminology: first[2].trim(),
          code: first[3].trim()
        }];
        let lastEnd = itemRe.lastIndex;
        while (true) {
          let scan = skipWsAndLineComments(body, lastEnd);
          if (body[scan] !== ",")
            break;
          scan = skipWsAndLineComments(body, scan + 1);
          itemRe.lastIndex = scan;
          const next = itemRe.exec(body);
          if (!next)
            break;
          items.push({
            value: next[1].replace(/^\+/, ""),
            terminology: next[2].trim(),
            code: next[3].trim()
          });
          lastEnd = itemRe.lastIndex;
        }
        let assumedValue;
        let assumedScan = skipWsAndLineComments(body, lastEnd);
        if (body[assumedScan] === ";") {
          assumedScan = skipWsAndLineComments(body, assumedScan + 1);
          assumedRe.lastIndex = assumedScan;
          const am = assumedRe.exec(body);
          if (am) {
            const after = assumedRe.lastIndex;
            const tailChar = body[after];
            const isDecimalOrWord = tailChar !== void 0 && /[A-Za-z0-9_.]/.test(tailChar);
            const afterWs = skipWsAndLineComments(body, after);
            const isNextOrdinal = body[afterWs] === "|";
            if (!isDecimalOrWord && !isNextOrdinal) {
              assumedValue = am[1].replace(/^\+/, "");
              lastEnd = after;
            }
          }
        }
        const lineStart = body.lastIndexOf("\n", pos - 1) + 1;
        const linePrefix = body.slice(lineStart, pos);
        const baseIndent = /^[ \t]*$/.test(linePrefix) ? linePrefix : /^[ \t]*/.exec(linePrefix)?.[0] ?? "";
        const step = baseIndent.includes("	") ? "	" : "    ";
        const innerIndent = baseIndent + step;
        const rowIndent = innerIndent + step;
        let assumedUsed = false;
        const formattedRows = items.map((item) => {
          let symbolCode;
          if (item.terminology.toLowerCase() === "local") {
            const mapped = opt14TerminologyKeyToAdl2(
              item.code,
              codeScopes.nodeIds,
              codeScopes.valueCodes,
              options
            );
            symbolCode = `[${mapped}]`;
          } else {
            symbolCode = `[${item.terminology}::${item.code}]`;
          }
          let valueCell = `{${item.value}}`;
          if (assumedValue !== void 0 && !assumedUsed && Number(item.value) === Number(assumedValue)) {
            valueCell = `{${item.value}; ${item.value}}`;
            assumedUsed = true;
          }
          return `${rowIndent}[${valueCell}, {${symbolCode}}]`;
        });
        out += `DV_ORDINAL matches {
${innerIndent}[value, symbol] matches {
${formattedRows.join(",\n")}
${innerIndent}}
${baseIndent}}`;
        pos = lastEnd;
        count++;
        continue;
      }
    }
    out += ch;
    pos++;
  }
  return { body: out, count };
}
function skipQuotedString(text, openQuoteIdx) {
  let i = openQuoteIdx + 1;
  while (i < text.length) {
    if (text[i] === "\\") {
      i += 2;
      continue;
    }
    if (text[i] === '"')
      return i + 1;
    i++;
  }
  return text.length;
}
function findMatchingOdinAngleClose(text, openIdx) {
  let depth = 0;
  let i = openIdx;
  while (i < text.length) {
    const ch = text[i];
    if (ch === "-" && text[i + 1] === "-") {
      const nl = text.indexOf("\n", i);
      i = nl === -1 ? text.length : nl + 1;
      continue;
    }
    if (ch === '"') {
      i = skipQuotedString(text, i);
      continue;
    }
    if (ch === "|") {
      const closePipe = text.indexOf("|", i + 1);
      if (closePipe !== -1) {
        i = closePipe + 1;
        continue;
      }
    }
    if (ch === "<")
      depth++;
    else if (ch === ">") {
      depth--;
      if (depth === 0)
        return i;
    }
    i++;
  }
  return -1;
}
function parseOdinBlockEntries(inner) {
  const entries = [];
  let i = 0;
  const len = inner.length;
  const skipWsAndComments = () => {
    while (i < len) {
      if (/\s/.test(inner[i])) {
        i++;
      } else if (inner[i] === "-" && inner[i + 1] === "-") {
        const nl = inner.indexOf("\n", i);
        i = nl === -1 ? len : nl + 1;
      } else {
        break;
      }
    }
  };
  while (i < len) {
    skipWsAndComments();
    if (i >= len)
      break;
    let key = "";
    let keyed = false;
    if (inner[i] === "[") {
      keyed = true;
      const closeBracket = inner.indexOf("]", i + 1);
      if (closeBracket === -1)
        break;
      key = inner.slice(i + 1, closeBracket).trim().replace(/^["']|["']$/g, "");
      i = closeBracket + 1;
    } else if (/[A-Za-z_]/.test(inner[i])) {
      const start = i;
      while (i < len && /[A-Za-z0-9_]/.test(inner[i]))
        i++;
      key = inner.slice(start, i);
    } else {
      i++;
      continue;
    }
    skipWsAndComments();
    if (inner[i] !== "=")
      continue;
    i++;
    skipWsAndComments();
    if (inner[i] !== "<")
      continue;
    const closeIdx = findMatchingOdinAngleClose(inner, i);
    if (closeIdx === -1)
      break;
    entries.push({
      key,
      keyed,
      body: inner.slice(i + 1, closeIdx)
    });
    i = closeIdx + 1;
  }
  return entries;
}
function unquoteOdinString(raw) {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    }
  }
  return void 0;
}
function extractOdinInterval(raw) {
  const trimmed = raw.trim();
  const m = /^\|([\s\S]*)\|$/.exec(trimmed);
  if (m)
    return m[1].trim();
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed))
    return trimmed;
  return void 0;
}
function extractOdinNumberLiteral(raw) {
  const trimmed = raw.trim();
  if (/^-?\d+(?:\.\d+)?$/.test(trimmed))
    return trimmed;
  return void 0;
}
function parseAdl14CDvQuantityOdin(inner) {
  const parsed = { list: [] };
  for (const entry of parseOdinBlockEntries(inner)) {
    const key = entry.key.toLowerCase();
    if (key === "property") {
      const trimmed = entry.body.trim();
      if (trimmed)
        parsed.property = trimmed;
    } else if (key === "list") {
      for (const listEntry of parseOdinBlockEntries(entry.body)) {
        const item = {};
        for (const field of parseOdinBlockEntries(listEntry.body)) {
          const fk = field.key.toLowerCase();
          if (fk === "units") {
            const u = unquoteOdinString(field.body);
            if (u !== void 0)
              item.units = u;
          } else if (fk === "magnitude") {
            const mag = extractOdinInterval(field.body);
            if (mag !== void 0)
              item.magnitude = mag;
          } else if (fk === "precision") {
            const prc = extractOdinInterval(field.body);
            if (prc !== void 0)
              item.precision = prc;
          }
        }
        if (item.units !== void 0 || item.magnitude !== void 0 || item.precision !== void 0) {
          parsed.list.push(item);
        }
      }
    } else if (key === "assumed_value") {
      const av = {};
      for (const field of parseOdinBlockEntries(entry.body)) {
        const fk = field.key.toLowerCase();
        if (fk === "units") {
          const u = unquoteOdinString(field.body);
          if (u !== void 0)
            av.units = u;
        } else if (fk === "magnitude") {
          const mag = extractOdinNumberLiteral(field.body);
          if (mag !== void 0)
            av.magnitude = mag;
        } else if (fk === "precision") {
          const prc = extractOdinNumberLiteral(field.body);
          if (prc !== void 0)
            av.precision = prc;
        }
      }
      if (av.units !== void 0 || av.magnitude !== void 0 || av.precision !== void 0) {
        parsed.assumedValue = av;
      }
    }
  }
  return parsed;
}
function formatAdl2DvQuantity(parsed, baseIndent) {
  const step = baseIndent.includes("	") ? "	" : "    ";
  const innerIndent = baseIndent + step;
  const rowIndent = innerIndent + step;
  const lines = [];
  if (parsed.property) {
    lines.push(`${innerIndent}property matches {${parsed.property}}`);
  }
  const av = parsed.assumedValue;
  const rowsSource = parsed.list.length > 0 ? parsed.list : av ? [{}] : [];
  if (rowsSource.length > 0) {
    const columns = [];
    if (rowsSource.some((i) => i.units !== void 0) || av?.units !== void 0) {
      columns.push("units");
    }
    if (rowsSource.some((i) => i.magnitude !== void 0) || av?.magnitude !== void 0) {
      columns.push("magnitude");
    }
    if (rowsSource.some((i) => i.precision !== void 0) || av?.precision !== void 0) {
      columns.push("precision");
    }
    if (columns.length > 0) {
      let assumedIdx = -1;
      if (av) {
        if (av.units !== void 0) {
          assumedIdx = rowsSource.findIndex((i) => i.units === av.units);
        }
        if (assumedIdx < 0)
          assumedIdx = 0;
      }
      const formattedRows = rowsSource.map((item, idx) => {
        const isAssumed = idx === assumedIdx;
        const cells = columns.map((col) => {
          if (col === "units") {
            const base2 = item.units !== void 0 ? JSON.stringify(item.units) : "*";
            const suffix2 = isAssumed && av?.units !== void 0 ? `; ${JSON.stringify(av.units)}` : "";
            return `{${base2}${suffix2}}`;
          }
          if (col === "magnitude") {
            const base2 = item.magnitude !== void 0 ? `|${item.magnitude}|` : "*";
            const suffix2 = isAssumed && av?.magnitude !== void 0 ? `; ${av.magnitude}` : "";
            return `{${base2}${suffix2}}`;
          }
          const base = item.precision !== void 0 ? `|${item.precision}|` : "*";
          const suffix = isAssumed && av?.precision !== void 0 ? `; ${av.precision}` : "";
          return `{${base}${suffix}}`;
        });
        return `${rowIndent}[${cells.join(", ")}]`;
      });
      lines.push(
        `${innerIndent}[${columns.join(", ")}] matches {
${formattedRows.join(",\n")}
${innerIndent}}`
      );
    }
  }
  if (lines.length === 0) {
    return "DV_QUANTITY";
  }
  return `DV_QUANTITY matches {
${lines.join("\n")}
${baseIndent}}`;
}
function convertDefinitionNodeIds(text) {
  const sections = splitTopLevelSections(text);
  const converted = sections.map((sec) => {
    if (!/^(definition|rules)\b/i.test(sec.header.trim()))
      return sec.raw;
    return sec.header + "\n" + convertAtNodeIdsInBody(sec.body);
  });
  return converted.join("\n");
}
function convertAtNodeIdsInBody(body) {
  return body.replace(
    /\[(at\d+(?:\.\d+)*)\]/gi,
    (_m, code) => `[${adl14AtToId(code)}]`
  );
}
function stripDeprecatedMatchesAny(text) {
  return text.replace(/\s+matches\s*\{\s*\*\s*\}/g, "");
}
function normalizeArchetypeHridVersion(text, warnings) {
  const updated = text.replace(
    /^([ \t]+)(openEHR-[^\s]+)\.v(\d+)\s*$/gim,
    (_line, indent, base, major) => {
      warnings.push(`Normalised HRID version v${major} \u2192 v${major}.0.0.`);
      return `${indent}${base}.v${major}.0.0`;
    }
  );
  return updated;
}
function splitTopLevelSections(text) {
  const lines = text.split("\n");
  const slices = [];
  let currentHeader = "";
  let currentBody = [];
  let startIdx = 0;
  const preamble = [];
  const isSectionStart = (line) => /^(archetype|template|operational_template|language|description|definition|ontology|terminology|rules|annotations|rm_overlay)\b/i.test(line.replace(/^\uFEFF/, ""));
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (isSectionStart(line)) {
      if (currentHeader || currentBody.length) {
        const raw = lines.slice(startIdx, i).join("\n");
        slices.push({
          header: currentHeader,
          body: currentBody.join("\n"),
          raw
        });
      }
      currentHeader = lines[i];
      currentBody = [];
      startIdx = i;
    } else if (currentHeader) {
      currentBody.push(lines[i]);
    } else {
      preamble.push(line);
    }
  }
  if (currentHeader || currentBody.length) {
    slices.push({
      header: currentHeader,
      body: currentBody.join("\n"),
      raw: lines.slice(startIdx).join("\n")
    });
  }
  if (slices.length === 0) {
    return [{ header: "", body: text, raw: text }];
  }
  if (preamble.some((l) => l.trim() !== "")) {
    const raw = preamble.join("\n");
    slices.unshift({ header: "", body: "", raw });
  }
  return slices;
}

// parser/parse_adl.ts
function parseAdl(source, options) {
  const convert = options?.convertAdl14 !== false;
  const detectedVersion = detectAdlVersion(source);
  let adl2Source = source;
  let convertedFrom14 = false;
  let conversionWarnings = [];
  if (convert && detectedVersion === "1.4") {
    const conv = convertAdl14ToAdl2(source, options);
    adl2Source = conv.adl2Text;
    convertedFrom14 = conv.converted;
    conversionWarnings = conv.warnings;
  }
  const tokenizer = new ADL2Tokenizer(adl2Source);
  let parseResult;
  try {
    parseResult = new ADL2Parser(tokenizer.tokenize()).parse();
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    throw new Error(message, { cause: e });
  }
  if (parseResult.errors.length > 0) {
    throw new Error(parseResult.errors.join("; "));
  }
  return {
    ...parseResult,
    errors: [...parseResult.errors],
    warnings: [...conversionWarnings, ...parseResult.warnings],
    detectedVersion,
    convertedFrom14,
    conversionWarnings,
    adl2Source
  };
}

// ../../.cache/deno/deno_esbuild/fast-xml-parser@5.12.1/node_modules/fast-xml-parser/src/util.js
var nameStartChar = ":A-Za-z_\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u037D\\u037F-\\u1FFF\\u200C-\\u200D\\u2070-\\u218F\\u2C00-\\u2FEF\\u3001-\\uD7FF\\uF900-\\uFDCF\\uFDF0-\\uFFFD";
var nameChar = nameStartChar + "\\-.\\d\\u00B7\\u0300-\\u036F\\u203F-\\u2040";
var nameRegexp = "[" + nameStartChar + "][" + nameChar + "]*";
var regexName = new RegExp("^" + nameRegexp + "$");
function getAllMatches(string, regex) {
  const matches = [];
  let match = regex.exec(string);
  while (match) {
    const allmatches = [];
    allmatches.startIndex = regex.lastIndex - match[0].length;
    const len = match.length;
    for (let index = 0; index < len; index++) {
      allmatches.push(match[index]);
    }
    matches.push(allmatches);
    match = regex.exec(string);
  }
  return matches;
}
var isName = function(string) {
  const match = regexName.exec(string);
  return !(match === null || typeof match === "undefined");
};
function isExist(v) {
  return typeof v !== "undefined";
}
var DANGEROUS_PROPERTY_NAMES = [
  // '__proto__',
  // 'constructor',
  // 'prototype',
  "hasOwnProperty",
  "toString",
  "valueOf",
  "__defineGetter__",
  "__defineSetter__",
  "__lookupGetter__",
  "__lookupSetter__"
];
var criticalProperties = ["__proto__", "constructor", "prototype"];

// ../../.cache/deno/deno_esbuild/fast-xml-parser@5.12.1/node_modules/fast-xml-parser/src/validator.js
var defaultOptions = {
  allowBooleanAttributes: false,
  //A tag can have attributes without any value
  unpairedTags: []
};
function validate(xmlData, options) {
  options = Object.assign({}, defaultOptions, options);
  const tags = [];
  let tagFound = false;
  let reachedRoot = false;
  if (xmlData[0] === "\uFEFF") {
    xmlData = xmlData.substr(1);
  }
  for (let i = 0; i < xmlData.length; i++) {
    if (xmlData[i] === "<" && xmlData[i + 1] === "?") {
      i += 2;
      i = readPI(xmlData, i);
      if (i.err)
        return i;
    } else if (xmlData[i] === "<") {
      let tagStartPos = i;
      i++;
      if (xmlData[i] === "!") {
        i = readCommentAndCDATA(xmlData, i);
        continue;
      } else {
        let closingTag = false;
        if (xmlData[i] === "/") {
          closingTag = true;
          i++;
        }
        let tagName = "";
        for (; i < xmlData.length && xmlData[i] !== ">" && xmlData[i] !== " " && xmlData[i] !== "	" && xmlData[i] !== "\n" && xmlData[i] !== "\r"; i++) {
          tagName += xmlData[i];
        }
        tagName = tagName.trim();
        if (tagName[tagName.length - 1] === "/") {
          tagName = tagName.substring(0, tagName.length - 1);
          i--;
        }
        if (!validateTagName(tagName)) {
          let msg;
          if (tagName.trim().length === 0) {
            msg = "Invalid space after '<'.";
          } else {
            msg = "Tag '" + tagName + "' is an invalid name.";
          }
          return getErrorObject("InvalidTag", msg, getLineNumberForPosition(xmlData, i));
        }
        const result = readAttributeStr(xmlData, i);
        if (result === false) {
          return getErrorObject("InvalidAttr", "Attributes for '" + tagName + "' have open quote.", getLineNumberForPosition(xmlData, i));
        }
        let attrStr = result.value;
        i = result.index;
        if (attrStr[attrStr.length - 1] === "/") {
          const attrStrStart = i - attrStr.length;
          attrStr = attrStr.substring(0, attrStr.length - 1);
          const isValid = validateAttributeString(attrStr, options);
          if (isValid === true) {
            tagFound = true;
          } else {
            return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, attrStrStart + isValid.err.line));
          }
        } else if (closingTag) {
          if (!result.tagClosed) {
            return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' doesn't have proper closing.", getLineNumberForPosition(xmlData, i));
          } else if (attrStr.trim().length > 0) {
            return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' can't have attributes or invalid starting.", getLineNumberForPosition(xmlData, tagStartPos));
          } else if (tags.length === 0) {
            return getErrorObject("InvalidTag", "Closing tag '" + tagName + "' has not been opened.", getLineNumberForPosition(xmlData, tagStartPos));
          } else {
            const otg = tags.pop();
            if (tagName !== otg.tagName) {
              let openPos = getLineNumberForPosition(xmlData, otg.tagStartPos);
              return getErrorObject(
                "InvalidTag",
                "Expected closing tag '" + otg.tagName + "' (opened in line " + openPos.line + ", col " + openPos.col + ") instead of closing tag '" + tagName + "'.",
                getLineNumberForPosition(xmlData, tagStartPos)
              );
            }
            if (tags.length == 0) {
              reachedRoot = true;
            }
          }
        } else {
          const isValid = validateAttributeString(attrStr, options);
          if (isValid !== true) {
            return getErrorObject(isValid.err.code, isValid.err.msg, getLineNumberForPosition(xmlData, i - attrStr.length + isValid.err.line));
          }
          if (reachedRoot === true) {
            return getErrorObject("InvalidXml", "Multiple possible root nodes found.", getLineNumberForPosition(xmlData, i));
          } else if (options.unpairedTags.indexOf(tagName) !== -1) {
          } else {
            tags.push({ tagName, tagStartPos });
          }
          tagFound = true;
        }
        for (i++; i < xmlData.length; i++) {
          if (xmlData[i] === "<") {
            if (xmlData[i + 1] === "!") {
              i++;
              i = readCommentAndCDATA(xmlData, i);
              continue;
            } else if (xmlData[i + 1] === "?") {
              i = readPI(xmlData, ++i);
              if (i.err)
                return i;
            } else {
              break;
            }
          } else if (xmlData[i] === "&") {
            const afterAmp = validateAmpersand(xmlData, i);
            if (afterAmp == -1)
              return getErrorObject("InvalidChar", "char '&' is not expected.", getLineNumberForPosition(xmlData, i));
            i = afterAmp;
          } else {
            if (reachedRoot === true && !isWhiteSpace(xmlData[i])) {
              return getErrorObject("InvalidXml", "Extra text at the end", getLineNumberForPosition(xmlData, i));
            }
          }
        }
        if (xmlData[i] === "<") {
          i--;
        }
      }
    } else {
      if (isWhiteSpace(xmlData[i])) {
        continue;
      }
      return getErrorObject("InvalidChar", "char '" + xmlData[i] + "' is not expected.", getLineNumberForPosition(xmlData, i));
    }
  }
  if (!tagFound) {
    return getErrorObject("InvalidXml", "Start tag expected.", 1);
  } else if (tags.length == 1) {
    return getErrorObject("InvalidTag", "Unclosed tag '" + tags[0].tagName + "'.", getLineNumberForPosition(xmlData, tags[0].tagStartPos));
  } else if (tags.length > 0) {
    return getErrorObject("InvalidXml", "Invalid '" + JSON.stringify(tags.map((t) => t.tagName), null, 4).replace(/\r?\n/g, "") + "' found.", { line: 1, col: 1 });
  }
  return true;
}
function isWhiteSpace(char) {
  return char === " " || char === "	" || char === "\n" || char === "\r";
}
function readPI(xmlData, i) {
  const start = i;
  for (; i < xmlData.length; i++) {
    if (xmlData[i] == "?" || xmlData[i] == " ") {
      const tagname = xmlData.substr(start, i - start);
      if (i > 5 && tagname === "xml") {
        return getErrorObject("InvalidXml", "XML declaration allowed only at the start of the document.", getLineNumberForPosition(xmlData, i));
      } else if (xmlData[i] == "?" && xmlData[i + 1] == ">") {
        i++;
        break;
      } else {
        continue;
      }
    }
  }
  return i;
}
function readCommentAndCDATA(xmlData, i) {
  if (xmlData.length > i + 5 && xmlData[i + 1] === "-" && xmlData[i + 2] === "-") {
    for (i += 3; i < xmlData.length; i++) {
      if (xmlData[i] === "-" && xmlData[i + 1] === "-" && xmlData[i + 2] === ">") {
        i += 2;
        break;
      }
    }
  } else if (xmlData.length > i + 8 && xmlData[i + 1] === "D" && xmlData[i + 2] === "O" && xmlData[i + 3] === "C" && xmlData[i + 4] === "T" && xmlData[i + 5] === "Y" && xmlData[i + 6] === "P" && xmlData[i + 7] === "E") {
    let angleBracketsCount = 1;
    for (i += 8; i < xmlData.length; i++) {
      if (xmlData[i] === "<") {
        angleBracketsCount++;
      } else if (xmlData[i] === ">") {
        angleBracketsCount--;
        if (angleBracketsCount === 0) {
          break;
        }
      }
    }
  } else if (xmlData.length > i + 9 && xmlData[i + 1] === "[" && xmlData[i + 2] === "C" && xmlData[i + 3] === "D" && xmlData[i + 4] === "A" && xmlData[i + 5] === "T" && xmlData[i + 6] === "A" && xmlData[i + 7] === "[") {
    for (i += 8; i < xmlData.length; i++) {
      if (xmlData[i] === "]" && xmlData[i + 1] === "]" && xmlData[i + 2] === ">") {
        i += 2;
        break;
      }
    }
  }
  return i;
}
var doubleQuote = '"';
var singleQuote = "'";
function readAttributeStr(xmlData, i) {
  let attrStr = "";
  let startChar = "";
  let tagClosed = false;
  for (; i < xmlData.length; i++) {
    if (xmlData[i] === doubleQuote || xmlData[i] === singleQuote) {
      if (startChar === "") {
        startChar = xmlData[i];
      } else if (startChar !== xmlData[i]) {
      } else {
        startChar = "";
      }
    } else if (xmlData[i] === ">") {
      if (startChar === "") {
        tagClosed = true;
        break;
      }
    }
    attrStr += xmlData[i];
  }
  if (startChar !== "") {
    return false;
  }
  return {
    value: attrStr,
    index: i,
    tagClosed
  };
}
function scanAttributeTokens(attrStr) {
  const tokens = [];
  const len = attrStr.length;
  let i = 0;
  while (i < len) {
    const tokenStart = i;
    while (i < len && isWhiteSpace(attrStr[i]))
      i++;
    if (i >= len)
      break;
    if (attrStr[i] === "=") {
      i++;
      continue;
    }
    const leadingWs = attrStr.slice(tokenStart, i);
    const nameStart = i;
    while (i < len && !isWhiteSpace(attrStr[i]) && attrStr[i] !== "=")
      i++;
    const name = attrStr.slice(nameStart, i);
    let equalsGroup;
    let j = i;
    while (j < len && isWhiteSpace(attrStr[j]))
      j++;
    if (j < len && attrStr[j] === "=") {
      equalsGroup = attrStr.slice(i, j + 1);
      i = j + 1;
    }
    let quoteChar;
    let value;
    let k = i;
    while (k < len && isWhiteSpace(attrStr[k]))
      k++;
    if (k < len && (attrStr[k] === '"' || attrStr[k] === "'")) {
      const valueStart = k + 1;
      const closeIdx = attrStr.indexOf(attrStr[k], valueStart);
      if (closeIdx !== -1) {
        quoteChar = attrStr[k];
        value = attrStr.slice(valueStart, closeIdx);
        i = closeIdx + 1;
      }
    }
    const token = { startIndex: tokenStart };
    token[1] = leadingWs;
    token[2] = name;
    token[3] = equalsGroup;
    token[4] = quoteChar !== void 0 ? true : void 0;
    token[5] = quoteChar;
    token[6] = value;
    tokens.push(token);
  }
  return tokens;
}
function validateAttributeString(attrStr, options) {
  const matches = scanAttributeTokens(attrStr);
  const attrNames = {};
  for (let i = 0; i < matches.length; i++) {
    if (matches[i][1].length === 0) {
      return getErrorObject("InvalidAttr", "Attribute '" + matches[i][2] + "' has no space in starting.", getPositionFromMatch(matches[i]));
    } else if (matches[i][3] !== void 0 && matches[i][4] === void 0) {
      return getErrorObject("InvalidAttr", "Attribute '" + matches[i][2] + "' is without value.", getPositionFromMatch(matches[i]));
    } else if (matches[i][3] === void 0 && !options.allowBooleanAttributes) {
      return getErrorObject("InvalidAttr", "boolean attribute '" + matches[i][2] + "' is not allowed.", getPositionFromMatch(matches[i]));
    }
    const attrName = matches[i][2];
    if (!validateAttrName(attrName)) {
      return getErrorObject("InvalidAttr", "Attribute '" + attrName + "' is an invalid name.", getPositionFromMatch(matches[i]));
    }
    if (!Object.prototype.hasOwnProperty.call(attrNames, attrName)) {
      attrNames[attrName] = 1;
    } else {
      return getErrorObject("InvalidAttr", "Attribute '" + attrName + "' is repeated.", getPositionFromMatch(matches[i]));
    }
  }
  return true;
}
function validateNumberAmpersand(xmlData, i) {
  let re = /\d/;
  if (xmlData[i] === "x") {
    i++;
    re = /[\da-fA-F]/;
  }
  for (; i < xmlData.length; i++) {
    if (xmlData[i] === ";")
      return i;
    if (!xmlData[i].match(re))
      break;
  }
  return -1;
}
function validateAmpersand(xmlData, i) {
  i++;
  if (xmlData[i] === ";")
    return -1;
  if (xmlData[i] === "#") {
    i++;
    return validateNumberAmpersand(xmlData, i);
  }
  let count = 0;
  for (; i < xmlData.length; i++, count++) {
    if (xmlData[i].match(/\w/) && count < 20)
      continue;
    if (xmlData[i] === ";")
      break;
    return -1;
  }
  return i;
}
function getErrorObject(code, message, lineNumber) {
  return {
    err: {
      code,
      msg: message,
      line: lineNumber.line || lineNumber,
      col: lineNumber.col
    }
  };
}
function validateAttrName(attrName) {
  return isName(attrName);
}
function validateTagName(tagname) {
  return isName(tagname);
}
function getLineNumberForPosition(xmlData, index) {
  const lines = xmlData.substring(0, index).split(/\r?\n/);
  return {
    line: lines.length,
    // column number is last line's length + 1, because column numbering starts at 1:
    col: lines[lines.length - 1].length + 1
  };
}
function getPositionFromMatch(match) {
  return match.startIndex + match[1].length;
}

// ../../.cache/deno/deno_esbuild/@nodable/entities@3.1.0/node_modules/@nodable/entities/src/entities.js
var CURRENCY = {
  cent: "\xA2",
  pound: "\xA3",
  curren: "\xA4",
  yen: "\xA5",
  euro: "\u20AC",
  dollar: "$",
  fnof: "\u0192",
  inr: "\u20B9",
  af: "\u060B",
  birr: "\u1265\u122D",
  peso: "\u20B1",
  rub: "\u20BD",
  won: "\u20A9",
  yuan: "\xA5",
  cedil: "\xB8"
};
var XML = {
  amp: "&",
  apos: "'",
  gt: ">",
  lt: "<",
  quot: '"'
};
var COMMON_HTML = {
  nbsp: "\xA0",
  copy: "\xA9",
  reg: "\xAE",
  trade: "\u2122",
  mdash: "\u2014",
  ndash: "\u2013",
  hellip: "\u2026",
  laquo: "\xAB",
  raquo: "\xBB",
  lsquo: "\u2018",
  rsquo: "\u2019",
  ldquo: "\u201C",
  rdquo: "\u201D",
  bull: "\u2022",
  para: "\xB6",
  sect: "\xA7",
  deg: "\xB0",
  frac12: "\xBD",
  frac14: "\xBC",
  frac34: "\xBE"
};

// ../../.cache/deno/deno_esbuild/@nodable/entities@3.1.0/node_modules/@nodable/entities/src/EntityDecoder.js
var ENTITY_ACTION = Object.freeze({
  /** Resolve and expand the entity normally. */
  ALLOW: "allow",
  /** Silently skip this entity — it will not be registered. */
  BLOCK: "block",
  /** Throw an error, aborting entity registration entirely. */
  THROW: "throw"
});
var SPECIAL_CHARS = new Set("!?\\\\/[]$%{}^&*()<>|+");
function validateEntityName(name) {
  if (name[0] === "#") {
    throw new Error(`[EntityReplacer] Invalid character '#' in entity name: "${name}"`);
  }
  for (const ch of name) {
    if (SPECIAL_CHARS.has(ch)) {
      throw new Error(`[EntityReplacer] Invalid character '${ch}' in entity name: "${name}"`);
    }
  }
  return name;
}
function mergeEntityMaps(...maps) {
  const out = /* @__PURE__ */ Object.create(null);
  for (const map of maps) {
    if (!map)
      continue;
    for (const key of Object.keys(map)) {
      const raw = map[key];
      if (typeof raw === "string") {
        out[key] = raw;
      } else if (raw && typeof raw === "object" && raw.val !== void 0) {
        const val = raw.val;
        if (typeof val === "string") {
          out[key] = val;
        }
      }
    }
  }
  return out;
}
var LIMIT_TIER_EXTERNAL = "external";
var LIMIT_TIER_BASE = "base";
var LIMIT_TIER_ALL = "all";
function parseLimitTiers(raw) {
  if (!raw || raw === LIMIT_TIER_EXTERNAL)
    return /* @__PURE__ */ new Set([LIMIT_TIER_EXTERNAL]);
  if (raw === LIMIT_TIER_ALL)
    return /* @__PURE__ */ new Set([LIMIT_TIER_ALL]);
  if (raw === LIMIT_TIER_BASE)
    return /* @__PURE__ */ new Set([LIMIT_TIER_BASE]);
  if (Array.isArray(raw))
    return new Set(raw);
  return /* @__PURE__ */ new Set([LIMIT_TIER_EXTERNAL]);
}
var NCR_LEVEL = Object.freeze({ allow: 0, leave: 1, remove: 2, throw: 3 });
var XML10_ALLOWED_C0 = /* @__PURE__ */ new Set([9, 10, 13]);
function parseNCRConfig(ncr) {
  if (!ncr) {
    return { xmlVersion: 1, onLevel: NCR_LEVEL.allow, nullLevel: NCR_LEVEL.remove };
  }
  const xmlVersion = ncr.xmlVersion === 1.1 ? 1.1 : 1;
  const onLevel = NCR_LEVEL[ncr.onNCR] ?? NCR_LEVEL.allow;
  const nullLevel = NCR_LEVEL[ncr.nullNCR] ?? NCR_LEVEL.remove;
  const clampedNull = Math.max(nullLevel, NCR_LEVEL.remove);
  return { xmlVersion, onLevel, nullLevel: clampedNull };
}
var EntityDecoder = class {
  /**
   * @param {object} [options]
   * @param {object|null}  [options.namedEntities]        — extra named entities merged into base map
   * @param {object}  [options.limit]                 — security limits
   * @param {number}       [options.limit.maxTotalExpansions=0]  — 0 = unlimited
   * @param {number}       [options.limit.maxExpandedLength=0]   — 0 = unlimited
   * @param {'external'|'base'|'all'|string[]} [options.limit.applyLimitsTo='external']
   *   Which entity tiers count against the security limits:
   *   - 'external' (default) — only input/runtime + persistent external entities
   *   - 'base'               — only DEFAULT_XML_ENTITIES + namedEntities
   *   - 'all'                — every entity regardless of tier
   *   - string[]             — explicit combination, e.g. ['external', 'base']
   * @param {((resolved: string, original: string) => string)|null} [options.postCheck=null]
   * @param {string[]} [options.remove=[]] — entity names (e.g. ['nbsp', '#13']) to delete (replace with empty string)
   * @param {string[]} [options.leave=[]]  — entity names to keep as literal (unchanged in output)
   * @param {object}   [options.ncr]       — Numeric Character Reference controls
   * @param {1.0|1.1}  [options.ncr.xmlVersion=1.0]
   *   XML version governing which codepoint ranges are restricted:
   *   - 1.0 — C0 controls U+0001–U+001F (except U+0009/000A/000D) are prohibited
   *   - 1.1 — C0 controls are allowed when written as NCRs; C1 (U+007F–U+009F) decoded as-is
   * @param {'allow'|'leave'|'remove'|'throw'} [options.ncr.onNCR='allow']
   *   Base action for numeric references. Severity order: allow < leave < remove < throw.
   *   For codepoint ranges that carry a minimum level (surrogates → remove, XML 1.0 C0 → remove),
   *   the effective action is max(onNCR, rangeMinimum).
   * @param {'remove'|'throw'} [options.ncr.nullNCR='remove']
   *   Action for U+0000 (null). 'allow' and 'leave' are clamped to 'remove' since null is never safe.
   * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} [options.onExternalEntity=null]
   *   Hook called when an external entity is registered via `setExternalEntities()` or
   *   `addExternalEntity()`. Return `ENTITY_ACTION.ALLOW` to accept the entity,
   *   `ENTITY_ACTION.BLOCK` to silently skip it, or `ENTITY_ACTION.THROW` to abort with an error.
   * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} [options.onInputEntity=null]
   *   Hook called when an input entity is registered via `addInputEntities()`. Return
   *   `ENTITY_ACTION.ALLOW` to accept, `ENTITY_ACTION.BLOCK` to silently skip, or
   *   `ENTITY_ACTION.THROW` to abort with an error.
   */
  constructor(options = {}) {
    this._limit = options.limit || {};
    this._maxTotalExpansions = this._limit.maxTotalExpansions || 0;
    this._maxExpandedLength = this._limit.maxExpandedLength || 0;
    this._postCheck = typeof options.postCheck === "function" ? options.postCheck : (r) => r;
    this._limitTiers = parseLimitTiers(this._limit.applyLimitsTo ?? LIMIT_TIER_EXTERNAL);
    this._numericAllowed = options.numericAllowed ?? true;
    this._baseMap = mergeEntityMaps(XML, options.namedEntities || null);
    this._externalMap = /* @__PURE__ */ Object.create(null);
    this._inputMap = /* @__PURE__ */ Object.create(null);
    this._totalExpansions = 0;
    this._expandedLength = 0;
    this._removeSet = new Set(options.remove && Array.isArray(options.remove) ? options.remove : []);
    this._leaveSet = new Set(options.leave && Array.isArray(options.leave) ? options.leave : []);
    const ncrCfg = parseNCRConfig(options.ncr);
    this._ncrXmlVersion = ncrCfg.xmlVersion;
    this._ncrOnLevel = ncrCfg.onLevel;
    this._ncrNullLevel = ncrCfg.nullLevel;
    this._onExternalEntity = typeof options.onExternalEntity === "function" ? options.onExternalEntity : null;
    this._onInputEntity = typeof options.onInputEntity === "function" ? options.onInputEntity : null;
  }
  // -------------------------------------------------------------------------
  // Private: registration hook dispatch
  // -------------------------------------------------------------------------
  /**
   * Invoke a registration hook for a single entity name/value pair.
   * Returns true when the entity should be accepted, false when it should be
   * silently skipped (BLOCK), and throws when the hook returns THROW.
   *
   * @param {((name: string, value: string) => 'allow'|'block'|'throw')|null} hook
   * @param {string} name
   * @param {string} value
   * @param {string} context  — used in error messages ('external' | 'input')
   * @returns {boolean}  true = accept, false = skip
   */
  _applyRegistrationHook(hook, name, value, context) {
    if (!hook)
      return true;
    const action = hook(name, value);
    if (action === ENTITY_ACTION.BLOCK)
      return false;
    if (action === ENTITY_ACTION.THROW) {
      throw new Error(
        `[EntityDecoder] Registration of ${context} entity "&${name};" was rejected by hook`
      );
    }
    return true;
  }
  // -------------------------------------------------------------------------
  // Persistent external entity registration
  // -------------------------------------------------------------------------
  /**
   * Replace the full set of persistent external entities.
   * All keys are validated — throws on invalid characters.
   * If `onExternalEntity` is set, it is called once per entry; entries that
   * return `ENTITY_ACTION.BLOCK` are silently omitted, `ENTITY_ACTION.THROW`
   * aborts the whole call.
   * @param {Record<string, string | { regex?: RegExp, val: string }>} map
   */
  setExternalEntities(map) {
    if (map) {
      for (const key of Object.keys(map)) {
        validateEntityName(key);
      }
    }
    if (!this._onExternalEntity) {
      this._externalMap = mergeEntityMaps(map);
      return;
    }
    const flat = mergeEntityMaps(map);
    const filtered = /* @__PURE__ */ Object.create(null);
    for (const [name, value] of Object.entries(flat)) {
      if (this._applyRegistrationHook(this._onExternalEntity, name, value, "external")) {
        filtered[name] = value;
      }
    }
    this._externalMap = filtered;
  }
  /**
   * Add a single persistent external entity.
   * If `onExternalEntity` is set it is called before the entity is stored;
   * `ENTITY_ACTION.BLOCK` silently skips storage, `ENTITY_ACTION.THROW` raises.
   * @param {string} key
   * @param {string} value
   */
  addExternalEntity(key, value) {
    validateEntityName(key);
    if (typeof value === "string" && value.indexOf("&") === -1) {
      if (this._applyRegistrationHook(this._onExternalEntity, key, value, "external")) {
        this._externalMap[key] = value;
      }
    }
  }
  // -------------------------------------------------------------------------
  // Input / runtime entity registration (per document)
  // -------------------------------------------------------------------------
  /**
   * Inject DOCTYPE entities for the current document.
   * Also resets per-document expansion counters.
   * If `onInputEntity` is set it is called once per entry; entries returning
   * `ENTITY_ACTION.BLOCK` are silently omitted, `ENTITY_ACTION.THROW` aborts.
   * @param {Record<string, string | { regx?: RegExp, regex?: RegExp, val: string }>} map
   */
  addInputEntities(map) {
    this._totalExpansions = 0;
    this._expandedLength = 0;
    if (!this._onInputEntity) {
      this._inputMap = mergeEntityMaps(map);
      return;
    }
    const flat = mergeEntityMaps(map);
    const filtered = /* @__PURE__ */ Object.create(null);
    for (const [name, value] of Object.entries(flat)) {
      if (this._applyRegistrationHook(this._onInputEntity, name, value, "input")) {
        filtered[name] = value;
      }
    }
    this._inputMap = filtered;
  }
  // -------------------------------------------------------------------------
  // Per-document reset
  // -------------------------------------------------------------------------
  /**
   * Wipe input/runtime entities and reset counters.
   * Call this before processing each new document.
   * @returns {this}
   */
  reset() {
    this._inputMap = /* @__PURE__ */ Object.create(null);
    this._totalExpansions = 0;
    this._expandedLength = 0;
    return this;
  }
  // -------------------------------------------------------------------------
  // XML version (can be set after construction, e.g. once parser reads <?xml?>)
  // -------------------------------------------------------------------------
  /**
   * Update the XML version used for NCR classification.
   * Call this as soon as the document's `<?xml version="...">` declaration is parsed.
   * @param {1.0|1.1|number} version
   */
  setXmlVersion(version) {
    this._ncrXmlVersion = version === 1.1 ? 1.1 : 1;
  }
  // -------------------------------------------------------------------------
  // Primary API
  // -------------------------------------------------------------------------
  /**
   * Replace all entity references in `str` in a single pass.
   *
   * @param {string} str
   * @returns {string}
   */
  decode(str) {
    if (typeof str !== "string" || str.length === 0)
      return str;
    if (str.indexOf("&") === -1)
      return str;
    const original = str;
    const chunks = [];
    const len = str.length;
    let last = 0;
    let i = 0;
    const limitExpansions = this._maxTotalExpansions > 0;
    const limitLength = this._maxExpandedLength > 0;
    const checkLimits = limitExpansions || limitLength;
    while (i < len) {
      if (str.charCodeAt(i) !== 38) {
        i++;
        continue;
      }
      let j = i + 1;
      while (j < len && str.charCodeAt(j) !== 59 && j - i <= 32)
        j++;
      if (j >= len || str.charCodeAt(j) !== 59) {
        i++;
        continue;
      }
      const token = str.slice(i + 1, j);
      if (token.length === 0) {
        i++;
        continue;
      }
      let replacement;
      let tier;
      if (this._removeSet.has(token)) {
        replacement = "";
        if (tier === void 0) {
          tier = LIMIT_TIER_EXTERNAL;
        }
      } else if (this._leaveSet.has(token)) {
        i++;
        continue;
      } else if (token.charCodeAt(0) === 35) {
        const ncrResult = this._resolveNCR(token);
        if (ncrResult === void 0) {
          i++;
          continue;
        }
        replacement = ncrResult;
        tier = LIMIT_TIER_BASE;
      } else {
        const resolved = this._resolveName(token);
        replacement = resolved?.value;
        tier = resolved?.tier;
      }
      if (replacement === void 0) {
        i++;
        continue;
      }
      if (i > last)
        chunks.push(str.slice(last, i));
      chunks.push(replacement);
      last = j + 1;
      i = last;
      if (checkLimits && this._tierCounts(tier)) {
        if (limitExpansions) {
          this._totalExpansions++;
          if (this._totalExpansions > this._maxTotalExpansions) {
            throw new Error(
              `[EntityReplacer] Entity expansion count limit exceeded: ${this._totalExpansions} > ${this._maxTotalExpansions}`
            );
          }
        }
        if (limitLength) {
          const delta = replacement.length - (token.length + 2);
          if (delta > 0) {
            this._expandedLength += delta;
            if (this._expandedLength > this._maxExpandedLength) {
              throw new Error(
                `[EntityReplacer] Expanded content length limit exceeded: ${this._expandedLength} > ${this._maxExpandedLength}`
              );
            }
          }
        }
      }
    }
    if (last < len)
      chunks.push(str.slice(last));
    const result = chunks.length === 0 ? str : chunks.join("");
    return this._postCheck(result, original);
  }
  // -------------------------------------------------------------------------
  // Private: limit tier check
  // -------------------------------------------------------------------------
  /**
   * Returns true if a resolved entity of the given tier should count
   * against the expansion/length limits.
   * @param {string} tier  — LIMIT_TIER_EXTERNAL | LIMIT_TIER_BASE
   * @returns {boolean}
   */
  _tierCounts(tier) {
    if (this._limitTiers.has(LIMIT_TIER_ALL))
      return true;
    return this._limitTiers.has(tier);
  }
  // -------------------------------------------------------------------------
  // Private: entity resolution
  // -------------------------------------------------------------------------
  /**
   * Resolve a named entity token (without & and ;).
   * Priority: inputMap > externalMap > baseMap
   * Returns the resolved value tagged with its limit tier.
   *
   * @param {string} name
   * @returns {{ value: string, tier: string }|undefined}
   */
  _resolveName(name) {
    if (name in this._inputMap)
      return { value: this._inputMap[name], tier: LIMIT_TIER_EXTERNAL };
    if (name in this._externalMap)
      return { value: this._externalMap[name], tier: LIMIT_TIER_EXTERNAL };
    if (name in this._baseMap)
      return { value: this._baseMap[name], tier: LIMIT_TIER_BASE };
    return void 0;
  }
  /**
   * Classify a codepoint and return the minimum action level that must be applied.
   * Returns -1 when no minimum is imposed (normal allow path).
   *
   * Ranges checked (in priority order):
   *   1. U+0000            — null, governed by nullNCR (always ≥ remove)
   *   2. U+D800–U+DFFF     — surrogates, always prohibited (min: remove)
   *   3. U+0001–U+001F \ {0x09,0x0A,0x0D}  — XML 1.0 restricted C0 (min: remove)
   *      (skipped in XML 1.1 — C0 controls are allowed when written as NCRs)
   *
   * @param {number} cp  — codepoint
   * @returns {number}   — minimum NCR_LEVEL value, or -1 for no restriction
   */
  _classifyNCR(cp) {
    if (cp === 0)
      return this._ncrNullLevel;
    if (cp >= 55296 && cp <= 57343)
      return NCR_LEVEL.remove;
    if (this._ncrXmlVersion === 1) {
      if (cp >= 1 && cp <= 31 && !XML10_ALLOWED_C0.has(cp))
        return NCR_LEVEL.remove;
    }
    return -1;
  }
  /**
   * Execute a resolved NCR action.
   *
   * @param {number} action   — NCR_LEVEL value
   * @param {string} token    — raw token (e.g. '#38') for error messages
   * @param {number} cp       — codepoint, used only for error messages
   * @returns {string|undefined}
   *   - decoded character string  → 'allow'
   *   - ''                        → 'remove'
   *   - undefined                 → 'leave' (caller must skip past '&' only)
   *   - throws Error              → 'throw'
   */
  _applyNCRAction(action, token, cp) {
    switch (action) {
      case NCR_LEVEL.allow:
        return String.fromCodePoint(cp);
      case NCR_LEVEL.remove:
        return "";
      case NCR_LEVEL.leave:
        return void 0;
      case NCR_LEVEL.throw:
        throw new Error(
          `[EntityDecoder] Prohibited numeric character reference &${token}; (U+${cp.toString(16).toUpperCase().padStart(4, "0")})`
        );
      default:
        return String.fromCodePoint(cp);
    }
  }
  /**
   * Full NCR resolution pipeline for a numeric token.
   *
   * Steps:
   *   1. Parse the codepoint (decimal or hex).
   *   2. Validate the raw codepoint range (NaN, <0, >0x10FFFF).
   *   3. If numericAllowed is false and no minimum restriction applies → leave as-is.
   *   4. Classify the codepoint to find the minimum required action level.
   *   5. Resolve effective action = max(onNCR, minimum).
   *   6. Apply and return.
   *
   * @param {string} token  — e.g. '#38', '#x26', '#X26'
   * @returns {string|undefined}
   *   - string (incl. '')  — replacement ('' = remove)
   *   - undefined          — leave original &token; as-is
   */
  _resolveNCR(token) {
    const second = token.charCodeAt(1);
    let cp;
    if (second === 120 || second === 88) {
      cp = parseInt(token.slice(2), 16);
    } else {
      cp = parseInt(token.slice(1), 10);
    }
    if (Number.isNaN(cp) || cp < 0 || cp > 1114111)
      return void 0;
    const minimum = this._classifyNCR(cp);
    if (!this._numericAllowed && minimum < NCR_LEVEL.remove)
      return void 0;
    const effective = minimum === -1 ? this._ncrOnLevel : Math.max(this._ncrOnLevel, minimum);
    return this._applyNCRAction(effective, token, cp);
  }
};

// ../../.cache/deno/deno_esbuild/fast-xml-parser@5.12.1/node_modules/fast-xml-parser/src/xmlparser/OptionsBuilder.js
var defaultOnDangerousProperty = (name) => {
  if (DANGEROUS_PROPERTY_NAMES.includes(name)) {
    return "__" + name;
  }
  return name;
};
var defaultOptions2 = {
  preserveOrder: false,
  attributeNamePrefix: "@_",
  attributesGroupName: false,
  textNodeName: "#text",
  ignoreAttributes: true,
  removeNSPrefix: false,
  // remove NS from tag name or attribute name if true
  allowBooleanAttributes: false,
  //a tag can have attributes without any value
  //ignoreRootElement : false,
  parseTagValue: true,
  parseAttributeValue: false,
  trimValues: true,
  //Trim string values of tag and attributes
  cdataPropName: false,
  numberParseOptions: {
    hex: true,
    leadingZeros: true,
    eNotation: true,
    unicode: false
  },
  tagValueProcessor: function(tagName, val) {
    return val;
  },
  attributeValueProcessor: function(attrName, val) {
    return val;
  },
  stopNodes: [],
  //nested tags will not be parsed even for errors
  alwaysCreateTextNode: false,
  isArray: () => false,
  commentPropName: false,
  unpairedTags: [],
  processEntities: true,
  htmlEntities: false,
  entityDecoder: null,
  ignoreDeclaration: false,
  ignorePiTags: false,
  transformTagName: false,
  transformAttributeName: false,
  updateTag: function(tagName, jPath, attrs) {
    return tagName;
  },
  // skipEmptyListItem: false
  captureMetaData: false,
  maxNestedTags: 100,
  strictReservedNames: true,
  jPath: true,
  // if true, pass jPath string to callbacks; if false, pass matcher instance
  onDangerousProperty: defaultOnDangerousProperty
};
function validatePropertyName(propertyName, optionName) {
  if (typeof propertyName !== "string") {
    return;
  }
  const normalized = propertyName.toLowerCase();
  if (DANGEROUS_PROPERTY_NAMES.some((dangerous) => normalized === dangerous.toLowerCase())) {
    throw new Error(
      `[SECURITY] Invalid ${optionName}: "${propertyName}" is a reserved JavaScript keyword that could cause prototype pollution`
    );
  }
  if (criticalProperties.some((dangerous) => normalized === dangerous.toLowerCase())) {
    throw new Error(
      `[SECURITY] Invalid ${optionName}: "${propertyName}" is a reserved JavaScript keyword that could cause prototype pollution`
    );
  }
}
function normalizeProcessEntities(value, htmlEntities) {
  if (typeof value === "boolean") {
    return {
      enabled: value,
      // true or false
      maxEntitySize: 1e4,
      maxExpansionDepth: 1e4,
      maxTotalExpansions: Infinity,
      maxExpandedLength: 1e5,
      maxEntityCount: 1e3,
      allowedTags: null,
      tagFilter: null,
      appliesTo: "all"
    };
  }
  if (typeof value === "object" && value !== null) {
    return {
      enabled: value.enabled !== false,
      maxEntitySize: Math.max(1, value.maxEntitySize ?? 1e4),
      maxExpansionDepth: Math.max(1, value.maxExpansionDepth ?? 1e4),
      maxTotalExpansions: Math.max(1, value.maxTotalExpansions ?? Infinity),
      maxExpandedLength: Math.max(1, value.maxExpandedLength ?? 1e5),
      maxEntityCount: Math.max(1, value.maxEntityCount ?? 1e3),
      allowedTags: value.allowedTags ?? null,
      tagFilter: value.tagFilter ?? null,
      appliesTo: value.appliesTo ?? "all"
    };
  }
  return normalizeProcessEntities(true);
}
var buildOptions = function(options) {
  const built = Object.assign({}, defaultOptions2, options);
  const propertyNameOptions = [
    { value: built.attributeNamePrefix, name: "attributeNamePrefix" },
    { value: built.attributesGroupName, name: "attributesGroupName" },
    { value: built.textNodeName, name: "textNodeName" },
    { value: built.cdataPropName, name: "cdataPropName" },
    { value: built.commentPropName, name: "commentPropName" }
  ];
  for (const { value, name } of propertyNameOptions) {
    if (value) {
      validatePropertyName(value, name);
    }
  }
  if (built.onDangerousProperty === null) {
    built.onDangerousProperty = defaultOnDangerousProperty;
  }
  built.processEntities = normalizeProcessEntities(built.processEntities, built.htmlEntities);
  built.unpairedTagsSet = new Set(built.unpairedTags);
  if (built.stopNodes && Array.isArray(built.stopNodes)) {
    built.stopNodes = built.stopNodes.map((node) => {
      if (typeof node === "string" && node.startsWith("*.")) {
        return ".." + node.substring(2);
      }
      return node;
    });
  }
  return built;
};

// ../../.cache/deno/deno_esbuild/fast-xml-parser@5.12.1/node_modules/fast-xml-parser/src/xmlparser/xmlNode.js
var METADATA_SYMBOL;
if (typeof Symbol !== "function") {
  METADATA_SYMBOL = "@@xmlMetadata";
} else {
  METADATA_SYMBOL = Symbol("XML Node Metadata");
}
var XmlNode = class {
  constructor(tagname) {
    this.tagname = tagname;
    this.child = [];
    this[":@"] = /* @__PURE__ */ Object.create(null);
  }
  add(key, val) {
    if (key === "__proto__")
      key = "#__proto__";
    this.child.push({ [key]: val });
  }
  addChild(node, startIndex) {
    if (node.tagname === "__proto__")
      node.tagname = "#__proto__";
    if (node[":@"] && Object.keys(node[":@"]).length > 0) {
      this.child.push({ [node.tagname]: node.child, [":@"]: node[":@"] });
    } else {
      this.child.push({ [node.tagname]: node.child });
    }
    this.addStartIndex(startIndex);
  }
  addStartIndex(startIndex) {
    if (startIndex !== void 0) {
      this.child[this.child.length - 1][METADATA_SYMBOL] = { startIndex };
    }
  }
  addEndIndex(endIndex) {
    const lastChild = this.child[this.child.length - 1];
    if (lastChild !== void 0 && lastChild[METADATA_SYMBOL] !== void 0 && lastChild[METADATA_SYMBOL].endIndex === void 0) {
      lastChild[METADATA_SYMBOL].endIndex = endIndex;
    }
  }
  /** symbol used for metadata */
  static getMetaDataSymbol() {
    return METADATA_SYMBOL;
  }
};

// ../../.cache/deno/deno_esbuild/xml-naming@0.3.1/node_modules/xml-naming/src/index.js
var nameStartChar10 = ":A-Za-z_\xC0-\xD6\xD8-\xF6\xF8-\u02FF\u0370-\u037D\u037F-\u0486\u0488-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD";
var nameChar10 = nameStartChar10 + "\\-\\.\\d\xB7\u0300-\u036F\u203F-\u2040";
var nameStartChar11 = ":A-Za-z_\xC0-\u02FF\u0370-\u037D\u037F-\u0486\u0488-\u1FFF\u200C-\u200D\u2070-\u218F\u2C00-\u2FEF\u3001-\uD7FF\uF900-\uFDCF\uFDF0-\uFFFD\u{10000}-\u{EFFFF}";
var nameChar11 = nameStartChar11 + "\\-\\.\\d\xB7\u0300-\u036F\u0487\u203F-\u2040";
var XML_WS = "\\x20\\x09\\x0D\\x0A";
var buildRegexes = (startChar, char, flags = "") => {
  const ncStart = startChar.replace(":", "");
  const ncChar = char.replace(":", "");
  const ncNamePat = `[${ncStart}][${ncChar}]*`;
  return {
    name: new RegExp(`^[${startChar}][${char}]*$`, flags),
    ncName: new RegExp(`^${ncNamePat}$`, flags),
    qName: new RegExp(`^${ncNamePat}(?::${ncNamePat})?$`, flags),
    nmToken: new RegExp(`^[${char}]+$`, flags),
    nmTokens: new RegExp(`^[${char}]+(?:[${XML_WS}]+[${char}]+)*$`, flags)
  };
};
var regexes10 = buildRegexes(nameStartChar10, nameChar10);
var regexes11 = buildRegexes(nameStartChar11, nameChar11, "u");
var nameStartCharAscii = ":A-Za-z_";
var nameCharAscii = nameStartCharAscii + "\\-\\.\\d";
var regexesAscii = buildRegexes(nameStartCharAscii, nameCharAscii);
var getRegexes = (xmlVersion = "1.0", asciiOnly = false) => {
  if (asciiOnly)
    return regexesAscii;
  return xmlVersion === "1.1" ? regexes11 : regexes10;
};
var qName = (str, { xmlVersion = "1.0", asciiOnly = false } = {}) => typeof str === "string" && getRegexes(xmlVersion, asciiOnly).qName.test(str);

// ../../.cache/deno/deno_esbuild/fast-xml-parser@5.12.1/node_modules/fast-xml-parser/src/xmlparser/DocTypeReader.js
var DocTypeReader = class {
  constructor(options, xmlVersion) {
    this.suppressValidationErr = !options;
    this.options = options;
    this.xmlVersion = xmlVersion || 1;
  }
  setXmlVersion(xmlVersion = 1) {
    this.xmlVersion = xmlVersion;
  }
  readDocType(xmlData, i) {
    const entities = /* @__PURE__ */ Object.create(null);
    let entityCount = 0;
    if (xmlData[i + 3] === "O" && xmlData[i + 4] === "C" && xmlData[i + 5] === "T" && xmlData[i + 6] === "Y" && xmlData[i + 7] === "P" && xmlData[i + 8] === "E") {
      i = i + 9;
      let angleBracketsCount = 1;
      let hasBody = false, comment = false;
      let quoteChar = null;
      let exp = "";
      for (; i < xmlData.length; i++) {
        if (quoteChar !== null) {
          if (xmlData[i] === quoteChar)
            quoteChar = null;
          exp += xmlData[i];
          continue;
        }
        if (!hasBody && !comment && (xmlData[i] === '"' || xmlData[i] === "'")) {
          quoteChar = xmlData[i];
          exp += xmlData[i];
          continue;
        }
        if (xmlData[i] === "<" && !comment) {
          if (hasBody && hasSeq(xmlData, "!ENTITY", i)) {
            i += 7;
            let entityName, val;
            [entityName, val, i] = this.readEntityExp(xmlData, i + 1, this.suppressValidationErr);
            if (val.indexOf("&") === -1) {
              if (this.options.enabled !== false && this.options.maxEntityCount != null && entityCount >= this.options.maxEntityCount) {
                throw new Error(
                  `Entity count (${entityCount + 1}) exceeds maximum allowed (${this.options.maxEntityCount})`
                );
              }
              entities[entityName] = val;
              entityCount++;
            }
          } else if (hasBody && hasSeq(xmlData, "!ELEMENT", i)) {
            i += 8;
            const { index } = this.readElementExp(xmlData, i + 1);
            i = index;
          } else if (hasBody && hasSeq(xmlData, "!ATTLIST", i)) {
            i += 8;
          } else if (hasBody && hasSeq(xmlData, "!NOTATION", i)) {
            i += 9;
            const { index } = this.readNotationExp(xmlData, i + 1, this.suppressValidationErr);
            i = index;
          } else if (hasSeq(xmlData, "!--", i))
            comment = true;
          else
            throw new Error(`Invalid DOCTYPE`);
          angleBracketsCount++;
          exp = "";
        } else if (xmlData[i] === ">") {
          if (comment) {
            if (xmlData[i - 1] === "-" && xmlData[i - 2] === "-") {
              comment = false;
              angleBracketsCount--;
            }
          } else {
            angleBracketsCount--;
          }
          if (angleBracketsCount === 0) {
            break;
          }
        } else if (xmlData[i] === "[") {
          hasBody = true;
        } else {
          exp += xmlData[i];
        }
      }
      if (quoteChar !== null || angleBracketsCount !== 0) {
        throw new Error(`Unclosed DOCTYPE`);
      }
    } else {
      throw new Error(`Invalid Tag instead of DOCTYPE`);
    }
    return { entities, i };
  }
  readEntityExp(xmlData, i) {
    i = skipWhitespace(xmlData, i);
    const startIndex = i;
    while (i < xmlData.length && !/\s/.test(xmlData[i]) && xmlData[i] !== '"' && xmlData[i] !== "'") {
      i++;
    }
    let entityName = xmlData.substring(startIndex, i);
    validateEntityName2(entityName, { xmlVersion: this.xmlVersion });
    i = skipWhitespace(xmlData, i);
    if (!this.suppressValidationErr) {
      if (xmlData.substring(i, i + 6).toUpperCase() === "SYSTEM") {
        throw new Error("External entities are not supported");
      } else if (xmlData[i] === "%") {
        throw new Error("Parameter entities are not supported");
      }
    }
    let entityValue = "";
    [i, entityValue] = this.readIdentifierVal(xmlData, i, "entity");
    if (this.options.enabled !== false && this.options.maxEntitySize != null && entityValue.length > this.options.maxEntitySize) {
      throw new Error(
        `Entity "${entityName}" size (${entityValue.length}) exceeds maximum allowed size (${this.options.maxEntitySize})`
      );
    }
    i--;
    return [entityName, entityValue, i];
  }
  readNotationExp(xmlData, i) {
    i = skipWhitespace(xmlData, i);
    const startIndex = i;
    while (i < xmlData.length && !/\s/.test(xmlData[i])) {
      i++;
    }
    let notationName = xmlData.substring(startIndex, i);
    !this.suppressValidationErr && validateEntityName2(notationName, { xmlVersion: this.xmlVersion });
    i = skipWhitespace(xmlData, i);
    const identifierType = xmlData.substring(i, i + 6).toUpperCase();
    if (!this.suppressValidationErr && identifierType !== "SYSTEM" && identifierType !== "PUBLIC") {
      throw new Error(`Expected SYSTEM or PUBLIC, found "${identifierType}"`);
    }
    i += identifierType.length;
    i = skipWhitespace(xmlData, i);
    let publicIdentifier = null;
    let systemIdentifier = null;
    if (identifierType === "PUBLIC") {
      [i, publicIdentifier] = this.readIdentifierVal(xmlData, i, "publicIdentifier");
      i = skipWhitespace(xmlData, i);
      if (xmlData[i] === '"' || xmlData[i] === "'") {
        [i, systemIdentifier] = this.readIdentifierVal(xmlData, i, "systemIdentifier");
      }
    } else if (identifierType === "SYSTEM") {
      [i, systemIdentifier] = this.readIdentifierVal(xmlData, i, "systemIdentifier");
      if (!this.suppressValidationErr && !systemIdentifier) {
        throw new Error("Missing mandatory system identifier for SYSTEM notation");
      }
    }
    return { notationName, publicIdentifier, systemIdentifier, index: --i };
  }
  readIdentifierVal(xmlData, i, type) {
    let identifierVal = "";
    const startChar = xmlData[i];
    if (startChar !== '"' && startChar !== "'") {
      throw new Error(`Expected quoted string, found "${startChar}"`);
    }
    i++;
    const startIndex = i;
    while (i < xmlData.length && xmlData[i] !== startChar) {
      i++;
    }
    identifierVal = xmlData.substring(startIndex, i);
    if (xmlData[i] !== startChar) {
      throw new Error(`Unterminated ${type} value`);
    }
    i++;
    return [i, identifierVal];
  }
  readElementExp(xmlData, i) {
    i = skipWhitespace(xmlData, i);
    const startIndex = i;
    while (i < xmlData.length && !/\s/.test(xmlData[i])) {
      i++;
    }
    let elementName = xmlData.substring(startIndex, i);
    if (!this.suppressValidationErr && !qName(elementName, { xmlVersion: this.xmlVersion })) {
      throw new Error(`Invalid element name: "${elementName}"`);
    }
    i = skipWhitespace(xmlData, i);
    let contentModel = "";
    if (xmlData[i] === "E" && hasSeq(xmlData, "MPTY", i))
      i += 4;
    else if (xmlData[i] === "A" && hasSeq(xmlData, "NY", i))
      i += 2;
    else if (xmlData[i] === "(") {
      i++;
      const startIndex2 = i;
      while (i < xmlData.length && xmlData[i] !== ")") {
        i++;
      }
      contentModel = xmlData.substring(startIndex2, i);
      if (xmlData[i] !== ")") {
        throw new Error("Unterminated content model");
      }
    } else if (!this.suppressValidationErr) {
      throw new Error(`Invalid Element Expression, found "${xmlData[i]}"`);
    }
    return {
      elementName,
      contentModel: contentModel.trim(),
      index: i
    };
  }
  readAttlistExp(xmlData, i) {
    i = skipWhitespace(xmlData, i);
    let startIndex = i;
    while (i < xmlData.length && !/\s/.test(xmlData[i])) {
      i++;
    }
    let elementName = xmlData.substring(startIndex, i);
    validateEntityName2(elementName, { xmlVersion: this.xmlVersion });
    i = skipWhitespace(xmlData, i);
    startIndex = i;
    while (i < xmlData.length && !/\s/.test(xmlData[i])) {
      i++;
    }
    let attributeName = xmlData.substring(startIndex, i);
    if (!validateEntityName2(attributeName, { xmlVersion: this.xmlVersion })) {
      throw new Error(`Invalid attribute name: "${attributeName}"`);
    }
    i = skipWhitespace(xmlData, i);
    let attributeType = "";
    if (xmlData.substring(i, i + 8).toUpperCase() === "NOTATION") {
      attributeType = "NOTATION";
      i += 8;
      i = skipWhitespace(xmlData, i);
      if (xmlData[i] !== "(") {
        throw new Error(`Expected '(', found "${xmlData[i]}"`);
      }
      i++;
      let allowedNotations = [];
      while (i < xmlData.length && xmlData[i] !== ")") {
        const startIndex2 = i;
        while (i < xmlData.length && xmlData[i] !== "|" && xmlData[i] !== ")") {
          i++;
        }
        let notation = xmlData.substring(startIndex2, i);
        notation = notation.trim();
        if (!validateEntityName2(notation, { xmlVersion: this.xmlVersion })) {
          throw new Error(`Invalid notation name: "${notation}"`);
        }
        allowedNotations.push(notation);
        if (xmlData[i] === "|") {
          i++;
          i = skipWhitespace(xmlData, i);
        }
      }
      if (xmlData[i] !== ")") {
        throw new Error("Unterminated list of notations");
      }
      i++;
      attributeType += " (" + allowedNotations.join("|") + ")";
    } else {
      const startIndex2 = i;
      while (i < xmlData.length && !/\s/.test(xmlData[i])) {
        i++;
      }
      attributeType += xmlData.substring(startIndex2, i);
      const validTypes = ["CDATA", "ID", "IDREF", "IDREFS", "ENTITY", "ENTITIES", "NMTOKEN", "NMTOKENS"];
      if (!this.suppressValidationErr && !validTypes.includes(attributeType.toUpperCase())) {
        throw new Error(`Invalid attribute type: "${attributeType}"`);
      }
    }
    i = skipWhitespace(xmlData, i);
    let defaultValue = "";
    if (xmlData.substring(i, i + 8).toUpperCase() === "#REQUIRED") {
      defaultValue = "#REQUIRED";
      i += 8;
    } else if (xmlData.substring(i, i + 7).toUpperCase() === "#IMPLIED") {
      defaultValue = "#IMPLIED";
      i += 7;
    } else {
      [i, defaultValue] = this.readIdentifierVal(xmlData, i, "ATTLIST");
    }
    return {
      elementName,
      attributeName,
      attributeType,
      defaultValue,
      index: i
    };
  }
};
var skipWhitespace = (data, index) => {
  while (index < data.length && /\s/.test(data[index])) {
    index++;
  }
  return index;
};
function hasSeq(data, seq, i) {
  for (let j = 0; j < seq.length; j++) {
    if (seq[j] !== data[i + j + 1])
      return false;
  }
  return true;
}
function validateEntityName2(name, xmlVersion) {
  if (qName(name, { xmlVersion }))
    return name;
  else
    throw new Error(`Invalid entity name ${name}`);
}

// ../../.cache/deno/deno_esbuild/anynum@1.0.1/node_modules/anynum/digitTable.js
var SCRIPT_ZEROS = [
  // Basic Latin (ASCII) — included for completeness / pass-through
  48,
  // 0-9
  // Arabic scripts
  1632,
  // Arabic-Indic ٠١٢٣٤٥٦٧٨٩
  1776,
  // Extended Arabic-Indic (Urdu/Persian/Sindhi) ۰۱۲۳
  // Indic scripts
  2406,
  // Devanagari ०१२३४५६७८९
  2534,
  // Bengali ০১২৩৪৫৬৭৮৯
  2662,
  // Gurmukhi ੦੧੨੩੪੫੬੭੮੯
  2790,
  // Gujarati ૦૧૨૩૪૫૬૭૮૯
  2918,
  // Odia ୦୧୨୩୪୫୬୭୮୯
  3046,
  // Tamil ௦௧௨௩௪௫௬௭௮௯
  3174,
  // Telugu ౦౧౨౩౪౫౬౭౮౯
  3302,
  // Kannada ೦೧೨೩೪೫೬೭೮೯
  3430,
  // Malayalam ൦൧൨൩൪൫൬൭൮൯
  3558,
  // Sinhala Archaic ෦෧෨෩෪෫෬෭෮෯
  // Southeast Asian scripts
  3664,
  // Thai ๐๑๒๓๔๕๖๗๘๙
  3792,
  // Lao ໐໑໒໓໔໕໖໗໘໙
  3872,
  // Tibetan ༠༡༢༣༤༥༦༧༨༩
  4160,
  // Myanmar ၀၁၂၃၄၅၆၇၈၉
  4240,
  // Myanmar Shan ႐႑႒႓႔႕႖႗႘႙
  6112,
  // Khmer ០១២៣៤៥៦៧៨៩
  6160,
  // Mongolian ᠐᠑᠒᠓᠔᠕᠖᠗᠘᠙
  6470,
  // Limbu ᥆᥇᥈᥉᥊᥋᥌᥍᥎᥏
  6608,
  // New Tai Lue ᧐᧑᧒᧓᧔᧕᧖᧗᧘᧙
  6784,
  // Tai Tham Hora ᪀᪁᪂᪃᪄᪅᪆᪇᪈᪉
  6800,
  // Tai Tham Tham ᪐᪑᪒᪓᪔᪕᪖᪗᪘᪙
  6992,
  // Balinese ᭐᭑᭒᭓᭔᭕᭖᭗᭘᭙
  7088,
  // Sundanese ᮰᮱᮲᮳᮴᮵᮶᮷᮸᮹
  7232,
  // Lepcha ᱀᱁᱂᱃᱄᱅᱆᱇᱈᱉
  7248,
  // Ol Chiki ᱐᱑᱒᱓᱔᱕᱖᱗᱘᱙
  // Fullwidth (CJK context)
  65296,
  // Fullwidth ０１２３４５６７８９
  // Mathematical digit variants (Unicode math block)
  120782,
  // Mathematical Bold
  120792,
  // Mathematical Double-Struck
  120802,
  // Mathematical Sans-Serif
  120812,
  // Mathematical Sans-Serif Bold
  120822,
  // Mathematical Monospace
  // Other scripts
  66720,
  // Osmanya 𐒠𐒡𐒢𐒣𐒤𐒥𐒦𐒧𐒨𐒩
  68912,
  // Hanifi Rohingya 𐴰𐴱𐴲𐴳𐴴𐴵𐴶𐴷𐴸𐴹
  69734,
  // Brahmi 𑁦𑁧𑁨𑁩𑁪𑁫𑁬𑁭𑁮𑁯
  69872,
  // Sora Sompeng 𑃰𑃱𑃲𑃳𑃴𑃵𑃶𑃷𑃸𑃹
  69942,
  // Chakma 𑄶𑄷𑄸𑄹𑄺𑄻𑄼𑄽𑄾𑄿
  70096,
  // Sharada 𑇐𑇑𑇒𑇓𑇔𑇕𑇖𑇗𑇘𑇙
  70384,
  // Khudawadi 𑋰𑋱𑋲𑋳𑋴𑋵𑋶𑋷𑋸𑋹
  70736,
  // Newa 𑑐𑑑𑑒𑑓𑑔𑑕𑑖𑑗𑑘𑑙
  70864,
  // Tirhuta 𑓐𑓑𑓒𑓓𑓔𑓕𑓖𑓗𑓘𑓙
  71248,
  // Modi 𑙐𑙑𑙒𑙓𑙔𑙕𑙖𑙗𑙘𑙙
  71360,
  // Takri 𑛀𑛁𑛂𑛃𑛄𑛅𑛆𑛇𑛈𑛉
  71472,
  // Ahom 𑜰𑜱𑜲𑜳𑜴𑜵𑜶𑜷𑜸𑜹
  71904,
  // Warang Citi 𑣠𑣡𑣢𑣣𑣤𑣥𑣦𑣧𑣨𑣩
  72016,
  // Dives Akuru 𑥐𑥑𑥒𑥓𑥔𑥕𑥖𑥗𑥘𑥙
  72688,
  // Khitan Small Script 𑯰𑯱𑯲𑯳𑯴𑯵𑯶𑯷𑯸𑯹
  72784,
  // Bhaiksuki 𑱐𑱑𑱒𑱓𑱔𑱕𑱖𑱗𑱘𑱙
  73040,
  // Masaram Gondi 𑵐𑵑𑵒𑵓𑵔𑵕𑵖𑵗𑵘𑵙
  73120,
  // Gunjala Gondi 𑶠𑶡𑶢𑶣𑶤𑶥𑶦𑶧𑶨𑶩
  73552,
  // Kawi 𑽐𑽑𑽒𑽓𑽔𑽕𑽖𑽗𑽘𑽙
  92768,
  // Mro 𖩠𖩡𖩢𖩣𖩤𖩥𖩦𖩧𖩨𖩩
  92864,
  // Tangsa 𖫀𖫁𖫂𖫃𖫄𖫅𖫆𖫇𖫈𖫉
  93008,
  // Pahawh Hmong 𖭐𖭑𖭒𖭓𖭔𖭕𖭖𖭗𖭘𖭙
  123200,
  // Nyiakeng Puachue Hmong 𞅀𞅁𞅂𞅃𞅄𞅅𞅆𞅇𞅈𞅉
  123632,
  // Wancho 𞋰𞋱𞋲𞋳𞋴𞋵𞋶𞋷𞋸𞋹
  124144,
  // Nag Mundari 𞓰𞓱𞓲𞓳𞓴𞓵𞓶𞓷𞓸𞓹
  125264,
  // Adlam 𞥐𞥑𞥒𞥓𞥔𞥕𞥖𞥗𞥘𞥙
  130032
  // Segmented digit symbols 🯰🯱🯲🯳🯴🯵🯶🯷🯸🯹
];
var NOT_DIGIT = 255;
var HIGH_MAP = /* @__PURE__ */ new Map();
var LOW_MAX = 65535;
var LOW_MIN = 1632;
var TABLE_OFFSET = LOW_MIN;
var TABLE_SIZE = LOW_MAX - LOW_MIN + 1;
var TABLE = new Uint8Array(TABLE_SIZE).fill(NOT_DIGIT);
for (const zero of SCRIPT_ZEROS) {
  for (let d = 0; d < 10; d++) {
    const cp = zero + d;
    if (cp <= LOW_MAX) {
      TABLE[cp - TABLE_OFFSET] = d;
    } else {
      HIGH_MAP.set(cp, d);
    }
  }
}

// ../../.cache/deno/deno_esbuild/anynum@1.0.1/node_modules/anynum/anynum.js
var CHAR_0 = 48;
var CHAR_9 = 57;
var CHAR_MINUS = 45;
var MINUS_SET = /* @__PURE__ */ new Set([8722, 65293, 65123]);
function anynum(str) {
  if (typeof str !== "string")
    return str;
  const len = str.length;
  if (len === 0)
    return str;
  let firstHit = -1;
  for (let i = 0; i < len; i++) {
    const cc = str.charCodeAt(i);
    if (cc >= CHAR_0 && cc <= CHAR_9 || cc === CHAR_MINUS)
      continue;
    if (cc < TABLE_OFFSET) {
      if (MINUS_SET.has(cc)) {
        firstHit = i;
        break;
      }
      continue;
    }
    if (cc >= 55296 && cc <= 56319) {
      if (i + 1 < len) {
        const low = str.charCodeAt(i + 1);
        if (low >= 56320 && low <= 57343) {
          const cp = 65536 + (cc - 55296 << 10) + (low - 56320);
          if (HIGH_MAP.has(cp)) {
            firstHit = i;
            break;
          }
        }
      }
      continue;
    }
    if (TABLE[cc - TABLE_OFFSET] !== NOT_DIGIT || MINUS_SET.has(cc)) {
      firstHit = i;
      break;
    }
  }
  if (firstHit === -1)
    return str;
  const chars = [];
  if (firstHit > 0)
    chars.push(str.slice(0, firstHit));
  for (let i = firstHit; i < len; i++) {
    const cc = str.charCodeAt(i);
    if (cc >= CHAR_0 && cc <= CHAR_9 || cc === CHAR_MINUS) {
      chars.push(str[i]);
      continue;
    }
    if (cc < TABLE_OFFSET) {
      chars.push(MINUS_SET.has(cc) ? "-" : str[i]);
      continue;
    }
    if (cc >= 55296 && cc <= 56319) {
      if (i + 1 < len) {
        const low = str.charCodeAt(i + 1);
        if (low >= 56320 && low <= 57343) {
          const cp = 65536 + (cc - 55296 << 10) + (low - 56320);
          const d2 = HIGH_MAP.get(cp);
          if (d2 !== void 0) {
            chars.push(String.fromCharCode(d2 + 48));
            i++;
            continue;
          }
        }
      }
      chars.push(str[i]);
      continue;
    }
    if (MINUS_SET.has(cc)) {
      chars.push("-");
      continue;
    }
    const d = TABLE[cc - TABLE_OFFSET];
    chars.push(d !== NOT_DIGIT ? String.fromCharCode(d + 48) : str[i]);
  }
  return chars.join("");
}
var anynum_default = anynum;

// ../../.cache/deno/deno_esbuild/strnum@2.5.1/node_modules/strnum/strnum.js
var hexRegex = /^[-+]?0x[a-fA-F0-9]+$/;
var binRegex = /^0b[01]+$/;
var octRegex = /^0o[0-7]+$/;
var numRegex = /^([\-\+])?(0*)([0-9]*(\.[0-9]*)?)$/;
var consider = {
  hex: true,
  binary: false,
  octal: false,
  leadingZeros: true,
  decimalPoint: ".",
  eNotation: true,
  //skipLike: /regex/,
  infinity: "original",
  // "null", "infinity" (Infinity type), "string" ("Infinity" (the string literal))
  unicode: false
};
function toNumber(str, options = {}) {
  options = Object.assign({}, consider, options);
  if (!str || typeof str !== "string")
    return str;
  let trimmedStr = str.trim();
  if (trimmedStr.length === 0)
    return str;
  else if (options.skipLike !== void 0 && options.skipLike.test(trimmedStr))
    return str;
  else if (trimmedStr === "0")
    return 0;
  if (options.unicode) {
    trimmedStr = anynum_default(trimmedStr);
    if (trimmedStr === "0")
      return 0;
  }
  if (options.hex && hexRegex.test(trimmedStr)) {
    return parse_int(trimmedStr, 16);
  } else if (options.binary && binRegex.test(trimmedStr)) {
    return parse_int(trimmedStr, 2);
  } else if (options.octal && octRegex.test(trimmedStr)) {
    return parse_int(trimmedStr, 8);
  } else if (!isFinite(trimmedStr)) {
    const num = Number(trimmedStr);
    if (Number.isNaN(num))
      return str;
    return handleInfinity(str, num, options);
  } else if (trimmedStr.includes("e") || trimmedStr.includes("E")) {
    return resolveEnotation(str, trimmedStr, options);
  } else {
    const match = numRegex.exec(trimmedStr);
    if (match) {
      const sign = match[1] || "";
      const leadingZeros = match[2];
      let numTrimmedByZeros = trimZeros(match[3]);
      const decimalAdjacentToLeadingZeros = sign ? (
        // 0., -00., 000.
        trimmedStr[leadingZeros.length + 1] === "."
      ) : trimmedStr[leadingZeros.length] === ".";
      if (!options.leadingZeros && (leadingZeros.length > 1 || leadingZeros.length === 1 && !decimalAdjacentToLeadingZeros)) {
        return str;
      } else {
        const num = Number(trimmedStr);
        const parsedStr = String(num);
        if (num === 0)
          return num;
        if (parsedStr.search(/[eE]/) !== -1) {
          if (options.eNotation)
            return num;
          else
            return str;
        } else if (trimmedStr.indexOf(".") !== -1) {
          if (parsedStr === "0")
            return num;
          else if (parsedStr === numTrimmedByZeros)
            return num;
          else if (parsedStr === `${sign}${numTrimmedByZeros}`)
            return num;
          else
            return str;
        }
        let n = leadingZeros ? numTrimmedByZeros : trimmedStr;
        if (leadingZeros) {
          return n === parsedStr || sign + n === parsedStr ? num : str;
        } else {
          return n === parsedStr || n === sign + parsedStr ? num : str;
        }
      }
    } else {
      return str;
    }
  }
}
var eNotationRegx = /^([-+])?(0*)(\d*(\.\d*)?[eE][-\+]?\d+)$/;
function resolveEnotation(str, trimmedStr, options) {
  if (!options.eNotation)
    return str;
  const notation = trimmedStr.match(eNotationRegx);
  if (notation) {
    let sign = notation[1] || "";
    const eChar = notation[3].indexOf("e") === -1 ? "E" : "e";
    const leadingZeros = notation[2];
    const eAdjacentToLeadingZeros = sign ? (
      // 0E.
      trimmedStr[leadingZeros.length + 1] === eChar
    ) : trimmedStr[leadingZeros.length] === eChar;
    if (leadingZeros.length > 1 && eAdjacentToLeadingZeros)
      return str;
    else if (leadingZeros.length === 1 && (notation[3].startsWith(`.${eChar}`) || notation[3][0] === eChar)) {
      return Number(trimmedStr);
    } else if (leadingZeros.length > 0) {
      if (options.leadingZeros && !eAdjacentToLeadingZeros) {
        return Number(trimmedStr);
      } else
        return str;
    } else {
      return Number(trimmedStr);
    }
  } else {
    return str;
  }
}
function trimZeros(numStr) {
  if (numStr && numStr.indexOf(".") !== -1) {
    let end = numStr.length;
    while (end > 0 && numStr.charCodeAt(end - 1) === 48)
      end--;
    numStr = numStr.slice(0, end);
    if (numStr === ".")
      numStr = "0";
    else if (numStr[0] === ".")
      numStr = "0" + numStr;
    else if (numStr[numStr.length - 1] === ".")
      numStr = numStr.substring(0, numStr.length - 1);
    return numStr;
  }
  return numStr;
}
function parse_int(numStr, base) {
  const str = numStr.trim();
  if (base === 2 || base === 8)
    numStr = str.substring(2);
  if (parseInt)
    return parseInt(numStr, base);
  else if (Number.parseInt)
    return Number.parseInt(numStr, base);
  else if (window && window.parseInt)
    return window.parseInt(numStr, base);
  else
    throw new Error("parseInt, Number.parseInt, window.parseInt are not supported");
}
function handleInfinity(str, num, options) {
  const isPositive = num === Infinity;
  switch (options.infinity.toLowerCase()) {
    case "null":
      return null;
    case "infinity":
      return num;
    case "string":
      return isPositive ? "Infinity" : "-Infinity";
    case "original":
    default:
      return str;
  }
}

// ../../.cache/deno/deno_esbuild/fast-xml-parser@5.12.1/node_modules/fast-xml-parser/src/ignoreAttributes.js
function getIgnoreAttributesFn(ignoreAttributes) {
  if (typeof ignoreAttributes === "function") {
    return ignoreAttributes;
  }
  if (Array.isArray(ignoreAttributes)) {
    return (attrName) => {
      for (const pattern of ignoreAttributes) {
        if (typeof pattern === "string" && attrName === pattern) {
          return true;
        }
        if (pattern instanceof RegExp && pattern.test(attrName)) {
          return true;
        }
      }
    };
  }
  return () => false;
}

// ../../.cache/deno/deno_esbuild/path-expression-matcher@1.6.2/node_modules/path-expression-matcher/src/Expression.js
var Expression = class {
  /**
   * Create a new Expression
   * @param {string} pattern - Pattern string (e.g., "root.users.user", "..user[id]")
   * @param {Object} options - Configuration options
   * @param {string} options.separator - Path separator (default: '.')
   */
  constructor(pattern, options = {}, data) {
    this.pattern = pattern;
    this.separator = options.separator || ".";
    this.segments = this._parse(pattern);
    this.data = data;
    this._hasDeepWildcard = this.segments.some((seg) => seg.type === "deep-wildcard");
    this._hasAttributeCondition = this.segments.some((seg) => seg.attrName !== void 0);
    this._hasPositionSelector = this.segments.some((seg) => seg.position !== void 0);
  }
  /**
   * Parse pattern string into segments
   * @private
   * @param {string} pattern - Pattern to parse
   * @returns {Array} Array of segment objects
   */
  _parse(pattern) {
    const segments = [];
    let i = 0;
    let currentPart = "";
    while (i < pattern.length) {
      if (pattern[i] === this.separator) {
        if (i + 1 < pattern.length && pattern[i + 1] === this.separator) {
          if (currentPart.trim()) {
            segments.push(this._parseSegment(currentPart.trim()));
            currentPart = "";
          }
          segments.push({ type: "deep-wildcard" });
          i += 2;
        } else {
          if (currentPart.trim()) {
            segments.push(this._parseSegment(currentPart.trim()));
          }
          currentPart = "";
          i++;
        }
      } else {
        currentPart += pattern[i];
        i++;
      }
    }
    if (currentPart.trim()) {
      segments.push(this._parseSegment(currentPart.trim()));
    }
    return segments;
  }
  /**
   * Parse a single segment
   * @private
   * @param {string} part - Segment string (e.g., "user", "ns::user", "user[id]", "ns::user:first")
   * @returns {Object} Segment object
   */
  _parseSegment(part) {
    const segment = { type: "tag" };
    let bracketContent = null;
    let withoutBrackets = part;
    const bracketMatch = part.match(/^([^\[]+)(\[[^\]]*\])(.*)$/);
    if (bracketMatch) {
      withoutBrackets = bracketMatch[1] + bracketMatch[3];
      if (bracketMatch[2]) {
        const content = bracketMatch[2].slice(1, -1);
        if (content) {
          bracketContent = content;
        }
      }
    }
    let namespace = void 0;
    let tagAndPosition = withoutBrackets;
    if (withoutBrackets.includes("::")) {
      const nsIndex = withoutBrackets.indexOf("::");
      namespace = withoutBrackets.substring(0, nsIndex).trim();
      tagAndPosition = withoutBrackets.substring(nsIndex + 2).trim();
      if (!namespace) {
        throw new Error(`Invalid namespace in pattern: ${part}`);
      }
    }
    let tag = void 0;
    let positionMatch = null;
    if (tagAndPosition.includes(":")) {
      const colonIndex = tagAndPosition.lastIndexOf(":");
      const tagPart = tagAndPosition.substring(0, colonIndex).trim();
      const posPart = tagAndPosition.substring(colonIndex + 1).trim();
      const isPositionKeyword = ["first", "last", "odd", "even"].includes(posPart) || /^nth\(\d+\)$/.test(posPart);
      if (isPositionKeyword) {
        tag = tagPart;
        positionMatch = posPart;
      } else {
        tag = tagAndPosition;
      }
    } else {
      tag = tagAndPosition;
    }
    if (!tag) {
      throw new Error(`Invalid segment pattern: ${part}`);
    }
    segment.tag = tag;
    if (namespace) {
      segment.namespace = namespace;
    }
    if (bracketContent) {
      if (bracketContent.includes("=")) {
        const eqIndex = bracketContent.indexOf("=");
        segment.attrName = bracketContent.substring(0, eqIndex).trim();
        segment.attrValue = bracketContent.substring(eqIndex + 1).trim();
      } else {
        segment.attrName = bracketContent.trim();
      }
    }
    if (positionMatch) {
      const nthMatch = positionMatch.match(/^nth\((\d+)\)$/);
      if (nthMatch) {
        segment.position = "nth";
        segment.positionValue = parseInt(nthMatch[1], 10);
      } else {
        segment.position = positionMatch;
      }
    }
    return segment;
  }
  /**
   * Get the number of segments
   * @returns {number}
   */
  get length() {
    return this.segments.length;
  }
  /**
   * Check if expression contains deep wildcard
   * @returns {boolean}
   */
  hasDeepWildcard() {
    return this._hasDeepWildcard;
  }
  /**
   * Check if expression has attribute conditions
   * @returns {boolean}
   */
  hasAttributeCondition() {
    return this._hasAttributeCondition;
  }
  /**
   * Check if expression has position selectors
   * @returns {boolean}
   */
  hasPositionSelector() {
    return this._hasPositionSelector;
  }
  /**
   * Get string representation
   * @returns {string}
   */
  toString() {
    return this.pattern;
  }
};

// ../../.cache/deno/deno_esbuild/path-expression-matcher@1.6.2/node_modules/path-expression-matcher/src/ExpressionSet.js
var ExpressionSet = class {
  constructor() {
    this._byDepthAndTag = /* @__PURE__ */ new Map();
    this._wildcardByDepth = /* @__PURE__ */ new Map();
    this._deepWildcards = [];
    this._deepByTerminalTag = /* @__PURE__ */ new Map();
    this._patterns = /* @__PURE__ */ new Set();
    this._sealed = false;
  }
  /**
   * Add an Expression to the set.
   * Duplicate patterns (same pattern string) are silently ignored.
   *
   * @param {import('./Expression.js').default} expression - A pre-constructed Expression instance
   * @returns {this} for chaining
   * @throws {TypeError} if called after seal()
   *
   * @example
   * set.add(new Expression('root.users.user'));
   * set.add(new Expression('..script'));
   */
  add(expression) {
    if (this._sealed) {
      throw new TypeError(
        "ExpressionSet is sealed. Create a new ExpressionSet to add more expressions."
      );
    }
    if (this._patterns.has(expression.pattern))
      return this;
    this._patterns.add(expression.pattern);
    if (expression.hasDeepWildcard()) {
      const lastSeg2 = expression.segments[expression.segments.length - 1];
      if (lastSeg2 && lastSeg2.type !== "deep-wildcard" && lastSeg2.tag !== "*") {
        const tag2 = lastSeg2.tag;
        if (!this._deepByTerminalTag.has(tag2))
          this._deepByTerminalTag.set(tag2, []);
        this._deepByTerminalTag.get(tag2).push(expression);
      } else {
        this._deepWildcards.push(expression);
      }
      return this;
    }
    const depth = expression.length;
    const lastSeg = expression.segments[expression.segments.length - 1];
    const tag = lastSeg?.tag;
    if (!tag || tag === "*") {
      if (!this._wildcardByDepth.has(depth))
        this._wildcardByDepth.set(depth, []);
      this._wildcardByDepth.get(depth).push(expression);
    } else {
      const key = `${depth}:${tag}`;
      if (!this._byDepthAndTag.has(key))
        this._byDepthAndTag.set(key, []);
      this._byDepthAndTag.get(key).push(expression);
    }
    return this;
  }
  /**
   * Add multiple expressions at once.
   *
   * @param {import('./Expression.js').default[]} expressions - Array of Expression instances
   * @returns {this} for chaining
   *
   * @example
   * set.addAll([
   *   new Expression('root.users.user'),
   *   new Expression('root.config.setting'),
   * ]);
   */
  addAll(expressions) {
    for (const expr of expressions)
      this.add(expr);
    return this;
  }
  /**
   * Check whether a pattern string is already present in the set.
   *
   * @param {import('./Expression.js').default} expression
   * @returns {boolean}
   */
  has(expression) {
    return this._patterns.has(expression.pattern);
  }
  /**
   * Number of expressions in the set.
   * @type {number}
   */
  get size() {
    return this._patterns.size;
  }
  /**
   * Seal the set against further modifications.
   * Useful to prevent accidental mutations after config is built.
   * Calling add() or addAll() on a sealed set throws a TypeError.
   *
   * @returns {this}
   */
  seal() {
    this._sealed = true;
    return this;
  }
  /**
   * Whether the set has been sealed.
   * @type {boolean}
   */
  get isSealed() {
    return this._sealed;
  }
  /**
   * Test whether the matcher's current path matches any expression in the set.
   *
   * Evaluation order (cheapest → most expensive):
   *  1. Exact depth + tag bucket  — O(1) lookup, typically 0–2 expressions
   *  2. Depth-only wildcard bucket — O(1) lookup, rare
   *  3. Deep-wildcard list         — always checked, but usually small
   *
   * @param {import('./Matcher.js').default} matcher - Matcher instance (or readOnly view)
   * @returns {boolean} true if any expression matches the current path
   *
   * @example
   * if (stopNodes.matchesAny(matcher)) {
   *   // handle stop node
   * }
   */
  matchesAny(matcher) {
    return this.findMatch(matcher) !== null;
  }
  /**
  * Find and return the first Expression that matches the matcher's current path.
  *
  * Uses the same evaluation order as matchesAny (cheapest → most expensive):
  *  1. Exact depth + tag bucket
  *  2. Depth-only wildcard bucket
  *  3. Deep-wildcard list
  *
  * @param {import('./Matcher.js').default} matcher - Matcher instance (or readOnly view)
  * @returns {import('./Expression.js').default | null} the first matching Expression, or null
  *
  * @example
  * const expr = stopNodes.findMatch(matcher);
  * if (expr) {
  *   // access expr.config, expr.pattern, etc.
  * }
  */
  findMatch(matcher) {
    const depth = matcher.getDepth();
    const tag = matcher.getCurrentTag();
    const exactKey = `${depth}:${tag}`;
    const exactBucket = this._byDepthAndTag.get(exactKey);
    if (exactBucket) {
      for (let i = 0; i < exactBucket.length; i++) {
        if (matcher.matches(exactBucket[i]))
          return exactBucket[i];
      }
    }
    const wildcardBucket = this._wildcardByDepth.get(depth);
    if (wildcardBucket) {
      for (let i = 0; i < wildcardBucket.length; i++) {
        if (matcher.matches(wildcardBucket[i]))
          return wildcardBucket[i];
      }
    }
    const deepBucket = this._deepByTerminalTag.get(tag);
    if (deepBucket) {
      for (let i = 0; i < deepBucket.length; i++) {
        if (matcher.matches(deepBucket[i]))
          return deepBucket[i];
      }
    }
    for (let i = 0; i < this._deepWildcards.length; i++) {
      if (matcher.matches(this._deepWildcards[i]))
        return this._deepWildcards[i];
    }
    return null;
  }
};

// ../../.cache/deno/deno_esbuild/path-expression-matcher@1.6.2/node_modules/path-expression-matcher/src/Matcher.js
var MatcherView = class {
  /**
   * @param {Matcher} matcher - The parent Matcher instance to read from.
   */
  constructor(matcher) {
    this._matcher = matcher;
  }
  /**
   * Get the path separator used by the parent matcher.
   * @returns {string}
   */
  get separator() {
    return this._matcher.separator;
  }
  /**
   * Get current tag name.
   * @returns {string|undefined}
   */
  getCurrentTag() {
    const path = this._matcher.path;
    return path.length > 0 ? path[path.length - 1].tag : void 0;
  }
  /**
   * Get current namespace.
   * @returns {string|undefined}
   */
  getCurrentNamespace() {
    const path = this._matcher.path;
    return path.length > 0 ? path[path.length - 1].namespace : void 0;
  }
  /**
   * Get current node's attribute value.
   * @param {string} attrName
   * @returns {*}
   */
  getAttrValue(attrName) {
    const path = this._matcher.path;
    if (path.length === 0)
      return void 0;
    return path[path.length - 1].values?.[attrName];
  }
  /**
   * Check if current node has an attribute.
   * @param {string} attrName
   * @returns {boolean}
   */
  hasAttr(attrName) {
    const path = this._matcher.path;
    if (path.length === 0)
      return false;
    const current = path[path.length - 1];
    return current.values !== void 0 && attrName in current.values;
  }
  /**
   * Get the value of a "kept" attribute from the nearest ancestor (or
   * current node) that declared it via `push(tag, attrs, ns, { keep: [...] })`.
   * @param {string} attrName
   * @returns {*}
   */
  getAnyParentAttr(attrName) {
    return this._matcher.getAnyParentAttr(attrName);
  }
  /**
   * Check whether any ancestor (or the current node) kept the given
   * attribute via `push(tag, attrs, ns, { keep: [...] })`.
   * @param {string} attrName
   * @returns {boolean}
   */
  hasAnyParentAttr(attrName) {
    return this._matcher.hasAnyParentAttr(attrName);
  }
  /**
   * Get current node's sibling position (child index in parent).
   * @returns {number}
   */
  getPosition() {
    const path = this._matcher.path;
    if (path.length === 0)
      return -1;
    return path[path.length - 1].position ?? 0;
  }
  /**
   * Get current node's repeat counter (occurrence count of this tag name).
   * @returns {number}
   */
  getCounter() {
    const path = this._matcher.path;
    if (path.length === 0)
      return -1;
    return path[path.length - 1].counter ?? 0;
  }
  /**
   * Get current node's sibling index (alias for getPosition).
   * @returns {number}
   * @deprecated Use getPosition() or getCounter() instead
   */
  getIndex() {
    return this.getPosition();
  }
  /**
   * Get current path depth.
   * @returns {number}
   */
  getDepth() {
    return this._matcher.path.length;
  }
  /**
   * Get path as string.
   * @param {string} [separator] - Optional separator (uses default if not provided)
   * @param {boolean} [includeNamespace=true]
   * @returns {string}
   */
  toString(separator, includeNamespace = true) {
    return this._matcher.toString(separator, includeNamespace);
  }
  /**
   * Get path as array of tag names.
   * @returns {string[]}
   */
  toArray() {
    return this._matcher.path.map((n) => n.tag);
  }
  /**
   * Match current path against an Expression.
   * @param {Expression} expression
   * @returns {boolean}
   */
  matches(expression) {
    return this._matcher.matches(expression);
  }
  /**
   * Match any expression in the given set against the current path.
   * @param {ExpressionSet} exprSet
   * @returns {boolean}
   */
  matchesAny(exprSet) {
    return exprSet.matchesAny(this._matcher);
  }
};
var Matcher = class {
  /**
   * Create a new Matcher.
   * @param {Object} [options={}]
   * @param {string} [options.separator='.'] - Default path separator
   */
  constructor(options = {}) {
    this.separator = options.separator || ".";
    this.path = [];
    this.siblingStacks = [];
    this._pathStringCache = null;
    this._view = new MatcherView(this);
    this._keptAttrs = [];
  }
  /**
   * Push a new tag onto the path.
   * @param {string} tagName
   * @param {Object|null} [attrValues=null]
   * @param {string|null} [namespace=null]
   * @param {Object|null} [options=null]
   * @param {string[]} [options.keep] - Names of attributes (from attrValues)
   */
  push(tagName, attrValues = null, namespace = null, options = null) {
    this._pathStringCache = null;
    if (this.path.length > 0) {
      this.path[this.path.length - 1].values = void 0;
    }
    const currentLevel = this.path.length;
    let level = this.siblingStacks[currentLevel];
    if (!level) {
      level = { counts: /* @__PURE__ */ new Map(), total: 0 };
      this.siblingStacks[currentLevel] = level;
    }
    const siblingKey = namespace ? `${namespace}:${tagName}` : tagName;
    const counter = level.counts.get(siblingKey) || 0;
    const position = level.total;
    level.counts.set(siblingKey, counter + 1);
    level.total++;
    const node = {
      tag: tagName,
      position,
      counter
    };
    if (namespace !== null && namespace !== void 0) {
      node.namespace = namespace;
    }
    if (attrValues !== null && attrValues !== void 0) {
      node.values = attrValues;
    }
    this.path.push(node);
    const depth = this.path.length;
    const keep = options !== null ? options.keep : null;
    if (keep !== null && keep !== void 0 && keep.length > 0 && attrValues) {
      for (let i = 0; i < keep.length; i++) {
        const name = keep[i];
        if (attrValues[name] !== void 0) {
          this._keptAttrs.push({ depth, name, value: attrValues[name] });
        }
      }
    }
  }
  /**
   * Pop the last tag from the path.
   * @returns {Object|undefined} The popped node
   */
  pop() {
    if (this.path.length === 0)
      return void 0;
    this._pathStringCache = null;
    const node = this.path.pop();
    if (this.siblingStacks.length > this.path.length + 1) {
      this.siblingStacks.length = this.path.length + 1;
    }
    const poppedDepth = this.path.length + 1;
    while (this._keptAttrs.length > 0 && this._keptAttrs[this._keptAttrs.length - 1].depth >= poppedDepth) {
      this._keptAttrs.pop();
    }
    return node;
  }
  /**
   * Update current node's attribute values.
   * Useful when attributes are parsed after push.
   * @param {Object} attrValues
   */
  updateCurrent(attrValues) {
    if (this.path.length > 0) {
      const current = this.path[this.path.length - 1];
      if (attrValues !== null && attrValues !== void 0) {
        current.values = attrValues;
      }
    }
  }
  /**
   * Get current tag name.
   * @returns {string|undefined}
   */
  getCurrentTag() {
    return this.path.length > 0 ? this.path[this.path.length - 1].tag : void 0;
  }
  /**
   * Get current namespace.
   * @returns {string|undefined}
   */
  getCurrentNamespace() {
    return this.path.length > 0 ? this.path[this.path.length - 1].namespace : void 0;
  }
  /**
   * Get current node's attribute value.
   * @param {string} attrName
   * @returns {*}
   */
  getAttrValue(attrName) {
    if (this.path.length === 0)
      return void 0;
    return this.path[this.path.length - 1].values?.[attrName];
  }
  /**
   * Check if current node has an attribute.
   * @param {string} attrName
   * @returns {boolean}
   */
  hasAttr(attrName) {
    if (this.path.length === 0)
      return false;
    const current = this.path[this.path.length - 1];
    return current.values !== void 0 && attrName in current.values;
  }
  /**
   * Get the value of a "kept" attribute from the nearest ancestor (or
   * current node) that declared it via `push(tag, attrs, ns, { keep: [...] })`.
   * Unlike getAttrValue(), this works regardless of how deep the path has
   * gone since the attribute was pushed — but only for attribute names that
   * were explicitly marked with `keep` at push time. Cost is proportional to
   * the number of currently-kept attributes (typically 0-3), not path depth.
   * @param {string} attrName
   * @returns {*} the value, or undefined if no ancestor kept this attribute
   */
  getAnyParentAttr(attrName) {
    const kept = this._keptAttrs;
    for (let i = kept.length - 1; i >= 0; i--) {
      if (kept[i].name === attrName)
        return kept[i].value;
    }
    return void 0;
  }
  /**
   * Check whether any ancestor (or the current node) kept the given
   * attribute via `push(tag, attrs, ns, { keep: [...] })`.
   * @param {string} attrName
   * @returns {boolean}
   */
  hasAnyParentAttr(attrName) {
    const kept = this._keptAttrs;
    for (let i = kept.length - 1; i >= 0; i--) {
      if (kept[i].name === attrName)
        return true;
    }
    return false;
  }
  /**
   * Get current node's sibling position (child index in parent).
   * @returns {number}
   */
  getPosition() {
    if (this.path.length === 0)
      return -1;
    return this.path[this.path.length - 1].position ?? 0;
  }
  /**
   * Get current node's repeat counter (occurrence count of this tag name).
   * @returns {number}
   */
  getCounter() {
    if (this.path.length === 0)
      return -1;
    return this.path[this.path.length - 1].counter ?? 0;
  }
  /**
   * Get current node's sibling index (alias for getPosition).
   * @returns {number}
   * @deprecated Use getPosition() or getCounter() instead
   */
  getIndex() {
    return this.getPosition();
  }
  /**
   * Get current path depth.
   * @returns {number}
   */
  getDepth() {
    return this.path.length;
  }
  /**
   * Get path as string.
   * @param {string} [separator] - Optional separator (uses default if not provided)
   * @param {boolean} [includeNamespace=true]
   * @returns {string}
   */
  toString(separator, includeNamespace = true) {
    const sep2 = separator || this.separator;
    const isDefault = sep2 === this.separator && includeNamespace === true;
    if (isDefault) {
      if (this._pathStringCache !== null) {
        return this._pathStringCache;
      }
      const result = this.path.map(
        (n) => n.namespace ? `${n.namespace}:${n.tag}` : n.tag
      ).join(sep2);
      this._pathStringCache = result;
      return result;
    }
    return this.path.map(
      (n) => includeNamespace && n.namespace ? `${n.namespace}:${n.tag}` : n.tag
    ).join(sep2);
  }
  /**
   * Get path as array of tag names.
   * @returns {string[]}
   */
  toArray() {
    return this.path.map((n) => n.tag);
  }
  /**
   * Reset the path to empty.
   */
  reset() {
    this._pathStringCache = null;
    this.path = [];
    this.siblingStacks = [];
    this._keptAttrs = [];
  }
  /**
   * Match current path against an Expression.
   * @param {Expression} expression
   * @returns {boolean}
   */
  matches(expression) {
    const segments = expression.segments;
    if (segments.length === 0) {
      return false;
    }
    if (expression.hasDeepWildcard()) {
      return this._matchWithDeepWildcard(segments);
    }
    return this._matchSimple(segments);
  }
  /**
   * @private
   */
  _matchSimple(segments) {
    if (this.path.length !== segments.length) {
      return false;
    }
    for (let i = 0; i < segments.length; i++) {
      if (!this._matchSegment(segments[i], this.path[i], i === this.path.length - 1)) {
        return false;
      }
    }
    return true;
  }
  /**
   * @private
   */
  _matchWithDeepWildcard(segments) {
    let pathIdx = this.path.length - 1;
    let segIdx = segments.length - 1;
    while (segIdx >= 0 && pathIdx >= 0) {
      const segment = segments[segIdx];
      if (segment.type === "deep-wildcard") {
        segIdx--;
        if (segIdx < 0) {
          return true;
        }
        const nextSeg = segments[segIdx];
        let found = false;
        for (let i = pathIdx; i >= 0; i--) {
          if (this._matchSegment(nextSeg, this.path[i], i === this.path.length - 1)) {
            pathIdx = i - 1;
            segIdx--;
            found = true;
            break;
          }
        }
        if (!found) {
          return false;
        }
      } else {
        if (!this._matchSegment(segment, this.path[pathIdx], pathIdx === this.path.length - 1)) {
          return false;
        }
        pathIdx--;
        segIdx--;
      }
    }
    return segIdx < 0;
  }
  /**
   * @private
   */
  _matchSegment(segment, node, isCurrentNode) {
    if (segment.tag !== "*" && segment.tag !== node.tag) {
      return false;
    }
    if (segment.namespace !== void 0) {
      if (segment.namespace !== "*" && segment.namespace !== node.namespace) {
        return false;
      }
    }
    if (segment.attrName !== void 0) {
      if (!isCurrentNode) {
        return false;
      }
      if (!node.values || !(segment.attrName in node.values)) {
        return false;
      }
      if (segment.attrValue !== void 0) {
        if (String(node.values[segment.attrName]) !== String(segment.attrValue)) {
          return false;
        }
      }
    }
    if (segment.position !== void 0) {
      if (!isCurrentNode) {
        return false;
      }
      const counter = node.counter ?? 0;
      if (segment.position === "first" && counter !== 0) {
        return false;
      } else if (segment.position === "odd" && counter % 2 !== 1) {
        return false;
      } else if (segment.position === "even" && counter % 2 !== 0) {
        return false;
      } else if (segment.position === "nth" && counter !== segment.positionValue) {
        return false;
      }
    }
    return true;
  }
  /**
   * Match any expression in the given set against the current path.
   * @param {ExpressionSet} exprSet
   * @returns {boolean}
   */
  matchesAny(exprSet) {
    return exprSet.matchesAny(this);
  }
  /**
   * Create a snapshot of current state.
   * @returns {Object}
   */
  snapshot() {
    return {
      path: this.path.map((node) => ({ ...node })),
      siblingStacks: this.siblingStacks.map((level) => level ? { counts: new Map(level.counts), total: level.total } : level),
      keptAttrs: this._keptAttrs.map((entry) => ({ ...entry }))
    };
  }
  /**
   * Restore state from snapshot.
   * @param {Object} snapshot
   */
  restore(snapshot) {
    this._pathStringCache = null;
    this.path = snapshot.path.map((node) => ({ ...node }));
    this.siblingStacks = snapshot.siblingStacks.map((level) => level ? { counts: new Map(level.counts), total: level.total } : level);
    this._keptAttrs = (snapshot.keptAttrs || []).map((entry) => ({ ...entry }));
  }
  /**
   * Return the read-only {@link MatcherView} for this matcher.
   *
   * The same instance is returned on every call — no allocation occurs.
   * It always reflects the current parser state and is safe to pass to
   * user callbacks without risk of accidental mutation.
   *
   * @returns {MatcherView}
   *
   * @example
   * const view = matcher.readOnly();
   * // pass view to callbacks — it stays in sync automatically
   * view.matches(expr);       // ✓
   * view.getCurrentTag();     // ✓
   * // view.push(...)         // ✗ method does not exist — caught by TypeScript
   */
  readOnly() {
    return this._view;
  }
};

// ../../.cache/deno/deno_esbuild/is-unsafe@2.0.3/node_modules/is-unsafe/src/contexts/html.js
var HTML_PATTERNS = [
  {
    id: "html-script-open",
    description: "<script opening tag",
    pattern: /<script[\s>/]/i
  },
  {
    id: "html-script-close",
    description: "<\/script closing tag",
    pattern: /<\/script[\s>]/i
  },
  {
    id: "html-javascript-protocol",
    description: "javascript: URI scheme (with optional whitespace/encoding)",
    // Handles j&#x61;vascript:, j\u0061vascript:, and whitespace variants
    pattern: /j[\t\n\r ]*a[\t\n\r ]*v[\t\n\r ]*a[\t\n\r ]*s[\t\n\r ]*c[\t\n\r ]*r[\t\n\r ]*i[\t\n\r ]*p[\t\n\r ]*t[\t\n\r ]*:/i
  },
  {
    id: "html-vbscript-protocol",
    description: "vbscript: URI scheme",
    pattern: /vbscript[\t\n\r ]*:/i
  },
  {
    id: "html-data-html",
    description: "data:text/html URI \u2014 can execute scripts in browsers",
    pattern: /data[\t\n\r ]*:[\t\n\r ]*text\/html/i
  },
  {
    id: "html-data-xhtml",
    description: "data:application/xhtml+xml URI",
    pattern: /data[\t\n\r ]*:[\t\n\r ]*application\/xhtml/i
  },
  {
    id: "html-data-svg",
    description: "data:image/svg+xml URI \u2014 can execute scripts",
    pattern: /data[\t\n\r ]*:[\t\n\r ]*image\/svg\+xml/i
  },
  {
    id: "html-inline-event-handler",
    description: "Inline event handler attributes: onclick=, onerror=, onload=, etc.",
    // \bon ensures we match a word boundary so "phonetic=" is not caught
    pattern: /\bon\w{1,30}\s*=/i
  },
  {
    id: "html-entity-obfuscated-script",
    description: "HTML-entity-encoded <script (e.g. &#x3C;script or &lt;script)",
    // Entities include optional trailing semicolon: &#x3C; or &#x3C (both valid in HTML5)
    pattern: /(?:&#x0*3[Cc];?|&#0*60;?|&lt;)\s*script/i
  },
  {
    id: "html-entity-obfuscated-javascript",
    description: 'HTML-entity-encoded javascript: (partial \u2014 catches common &#106; or &#x6a; for "j")',
    pattern: /(?:&#x0*6[Aa];?|&#0*106;?)\s*(?:&#x0*61;?|a)[\s\S]{0,80}script\s*:/i
  },
  {
    id: "html-style-expression",
    description: "CSS expression() \u2014 IE-era code execution in style attributes",
    pattern: /style[\s\S]{0,20}expression\s*\(/i
  },
  {
    id: "html-object-embed",
    description: "<object or <embed tags that can load active content",
    pattern: /<(?:object|embed)[\s>/]/i
  },
  {
    id: "html-base-tag",
    description: "<base href= \u2014 can hijack all relative URLs on a page",
    pattern: /<base[\s>]/i
  },
  {
    id: "html-meta-refresh",
    description: '<meta http-equiv="refresh" \u2014 can redirect users',
    pattern: /<meta[\s\S]{0,40}http-equiv[\s\S]{0,20}refresh/i
  },
  {
    id: "html-srcdoc",
    description: "srcdoc= attribute on iframes \u2014 embeds HTML that can run scripts",
    pattern: /srcdoc\s*=/i
  },
  {
    id: "html-iframe",
    description: "<iframe tag",
    pattern: /<iframe[\s>/]/i
  },
  {
    id: "html-form",
    description: "<form tag \u2014 can be used for phishing / credential harvesting injection",
    pattern: /<form[\s>/]/i
  }
];
var html_default = HTML_PATTERNS;

// ../../.cache/deno/deno_esbuild/is-unsafe@2.0.3/node_modules/is-unsafe/src/contexts/xml.js
var XML_PATTERNS = [
  {
    id: "xml-cdata-injection",
    description: "CDATA section injection: <![CDATA[ breaks out of text node context",
    pattern: /<!\[CDATA\[/i
  },
  {
    id: "xml-cdata-close",
    description: "CDATA close sequence: ]]> can terminate an enclosing CDATA section",
    pattern: /\]\]>/
  },
  {
    id: "xml-processing-instruction",
    description: "XML processing instruction: <?xml-stylesheet or <?php etc.",
    pattern: /<\?(?:xml[\- ]|php|asp)/i
  },
  {
    id: "xml-doctype-injection",
    description: "DOCTYPE declaration embedded in content \u2014 can define entities",
    // Match <!DOCTYPE followed by end-of-string, whitespace, or [ (internal subset)
    pattern: /<!DOCTYPE(?:[\s[]|$)/i
  },
  {
    id: "xml-entity-system",
    description: "SYSTEM keyword \u2014 used in external entity declarations (XXE)",
    pattern: /\bSYSTEM\s+["']/i
  },
  {
    id: "xml-entity-public",
    description: "PUBLIC keyword \u2014 used in external entity declarations (XXE)",
    pattern: /\bPUBLIC\s+["']/i
  },
  {
    id: "xml-entity-declaration",
    description: "<!ENTITY declaration \u2014 defines entities, potential XXE or entity expansion",
    pattern: /<!ENTITY[\s%]/i
  },
  {
    id: "xml-billion-laughs",
    description: "Entity reference chaining / billion laughs: repeated &eX; style references",
    // Heuristic: 3+ consecutive entity refs suggests expansion attack
    pattern: /(?:&\w{1,20};){3,}/
  },
  {
    id: "xml-namespace-confusion",
    description: "xmlns: attribute injection \u2014 can redefine namespaces to confuse parsers",
    // pattern: /\bxmlns\s*(?::\w{1,40})?\s*=/i,
    pattern: /\bxmlns(?::\w{1,40})?\s*=/i
  },
  {
    id: "xml-comment-injection",
    description: "<!-- comment injection \u2014 can hide content from some parsers",
    pattern: /<!--/
  },
  {
    id: "xml-comment-close",
    description: "--> closes an enclosing XML comment",
    pattern: /-->/
  },
  {
    id: "xml-pi-close",
    description: "?> closes an enclosing processing instruction",
    pattern: /\?>/
  }
];
var xml_default = XML_PATTERNS;

// ../../.cache/deno/deno_esbuild/is-unsafe@2.0.3/node_modules/is-unsafe/src/contexts/svg.js
var SVG_PATTERNS = [
  {
    id: "svg-script-element",
    description: "<script element inside SVG executes JavaScript",
    pattern: /<script[\s>/]/i
  },
  {
    id: "svg-xlink-href-javascript",
    description: "xlink:href with javascript: \u2014 classic SVG XSS via <a> or <use>",
    pattern: /xlink\s*:\s*href\s*=\s*["']?\s*javascript\s*:/i
  },
  {
    id: "svg-href-javascript",
    description: "href= with javascript: in SVG context (<a>, <animate>, etc.)",
    pattern: /href\s*=\s*["']?\s*javascript\s*:/i
  },
  {
    id: "svg-foreignobject",
    description: "<foreignObject embeds HTML inside SVG \u2014 can execute scripts",
    pattern: /<foreignObject[\s>/]/i
  },
  {
    id: "svg-use-external",
    description: "<use xlink:href or href pointing to external resource (non-fragment URL)",
    // Match <use with href= where the value starts with a non-# character (external URL)
    // [\"'][^#] catches quoted values not starting with #; [^\"'#\s>] catches unquoted
    pattern: /<use[\s\S]{0,60}(?:xlink\s*:\s*)?href\s*=\s*(?:["'][^#]|[^"'#\s>])/i
  },
  {
    id: "svg-animate-href",
    description: '<animate attributeName="href" \u2014 can dynamically change href to javascript:',
    pattern: /<animate[\s\S]{0,80}attributeName\s*=\s*["'][\s]*href["']/i
  },
  {
    id: "svg-animate-xlinkhref",
    description: '<animate attributeName="xlink:href"',
    pattern: /<animate[\s\S]{0,80}attributeName\s*=\s*["'][\s]*xlink\s*:\s*href["']/i
  },
  {
    id: "svg-set-javascript",
    description: '<set to="javascript:..." \u2014 sets an attribute to a javascript: URI',
    pattern: /<set[\s\S]{0,80}to\s*=\s*["']?\s*javascript\s*:/i
  },
  {
    id: "svg-event-handler",
    description: "SVG-specific event handler attributes: onload=, onerror=, onactivate=, etc.",
    pattern: /\bon(?:load|error|activate|begin|end|repeat|focus|blur|click|mouse\w{1,20}|key\w{1,20})\s*=/i
  },
  {
    id: "svg-handler-generic",
    description: "Generic on* handler catch-all for SVG attributes",
    pattern: /\bon\w{1,30}\s*=/i
  },
  {
    id: "svg-filter-feimage",
    description: "<feImage href= \u2014 filter primitive that can load external resources",
    pattern: /<feImage[\s\S]{0,80}(?:xlink\s*:\s*)?href\s*=/i
  },
  {
    id: "svg-image-external",
    description: "<image xlink:href with http/https or javascript protocol",
    pattern: /<image[\s\S]{0,80}(?:xlink\s*:\s*)?href\s*=\s*["']?\s*(?:https?|javascript)\s*:/i
  },
  {
    id: "svg-style-javascript",
    description: "style= attribute containing javascript: (e.g. background:url(javascript:...))",
    pattern: /style\s*=[\s\S]{0,60}javascript\s*:/i
  }
];
var svg_default = SVG_PATTERNS;

// ../../.cache/deno/deno_esbuild/is-unsafe@2.0.3/node_modules/is-unsafe/src/contexts/sql.js
var SQL_PATTERNS = [
  {
    id: "sql-block-comment-open",
    description: "SQL block comment open: /* ... */ \u2014 unusual in legitimate user text",
    pattern: /\/\*/
  },
  {
    id: "sql-union-select",
    description: "UNION SELECT \u2014 most common SQL injection aggregation attack",
    pattern: /\bUNION\s{1,20}(?:ALL\s{1,20})?SELECT\b/i
  },
  {
    id: "sql-drop-table",
    description: "DROP TABLE \u2014 destructive DDL injection",
    pattern: /\bDROP\s{1,20}TABLE\b/i
  },
  {
    id: "sql-drop-database",
    description: "DROP DATABASE \u2014 destructive DDL injection",
    pattern: /\bDROP\s{1,20}DATABASE\b/i
  },
  {
    id: "sql-insert-into",
    description: "INSERT INTO \u2014 data injection",
    pattern: /\bINSERT\s{1,20}INTO\b/i
  },
  {
    id: "sql-delete-from",
    description: "DELETE FROM \u2014 data deletion injection",
    pattern: /\bDELETE\s{1,20}FROM\b/i
  },
  {
    id: "sql-update-set",
    description: "UPDATE ... SET \u2014 data modification injection",
    // Allows arbitrary content between UPDATE and SET (table name, alias, etc.)
    pattern: /\bUPDATE\b[\s\S]{1,60}\bSET\b/i
  },
  {
    id: "sql-exec-xp",
    description: "EXEC xp_ \u2014 MSSQL extended stored procedure execution",
    pattern: /\bEXEC(?:UTE)?\s{1,20}xp_/i
  },
  {
    id: "sql-tautology-string",
    description: `Classic string tautology: ' OR '1'='1 or " OR "1"="1"`,
    // Last quote is optional — injection may truncate it: ' OR '1'='1--
    pattern: /'\s{0,10}OR\s{0,10}'[^']{0,20}'\s*=\s*'[^']{0,20}/i
  },
  {
    id: "sql-tautology-numeric",
    description: "Numeric tautology: OR 1=1",
    pattern: /\bOR\s{1,10}1\s*=\s*1\b/i
  },
  {
    id: "sql-always-true-zero",
    description: "Numeric tautology: OR 0=0",
    pattern: /\bOR\s{1,10}0\s*=\s*0\b/i
  },
  {
    id: "sql-sleep-benchmark",
    description: "Time-based blind injection: SLEEP() or BENCHMARK()",
    pattern: /\b(?:SLEEP|BENCHMARK)\s*\(/i
  },
  {
    id: "sql-waitfor-delay",
    description: "MSSQL time-based blind injection: WAITFOR DELAY",
    pattern: /\bWAITFOR\s{1,20}DELAY\b/i
  },
  {
    id: "sql-char-function",
    description: "CHAR() function \u2014 used to obfuscate injected strings",
    pattern: /\bCHAR\s*\(\s*\d{1,3}/i
  },
  {
    id: "sql-information-schema",
    description: "INFORMATION_SCHEMA \u2014 reconnaissance query for table/column enumeration",
    pattern: /\bINFORMATION_SCHEMA\b/i
  }
];
var sql_default = SQL_PATTERNS;

// ../../.cache/deno/deno_esbuild/is-unsafe@2.0.3/node_modules/is-unsafe/src/contexts/shell.js
var SHELL_PATTERNS = [
  {
    id: "shell-path-traversal-unix",
    description: "Unix path traversal: ../  \u2014 climbing the directory tree",
    pattern: /\.\.\//
  },
  {
    id: "shell-path-traversal-windows",
    description: "Windows path traversal: ..\\ \u2014 climbing the directory tree",
    pattern: /\.\.\\/
  },
  {
    id: "shell-path-traversal-encoded",
    description: "URL-encoded path traversal: %2e%2e or %2f variants",
    pattern: /%2e%2e|%2f\.\.|\.\.%2f/i
  },
  {
    id: "shell-null-byte",
    description: "Null byte injection: \\x00 or %00 \u2014 truncates strings in C-backed functions",
    pattern: /\x00|%00/
  },
  {
    id: "shell-semicolon",
    description: "Semicolon command separator: cmd1; cmd2",
    pattern: /;/
  },
  {
    id: "shell-pipe",
    description: "Pipe operator: cmd1 | cmd2",
    pattern: /\|/
  },
  {
    id: "shell-and-operator",
    description: "AND operator: cmd1 && cmd2",
    pattern: /&&/
  },
  {
    id: "shell-or-operator",
    description: "OR operator: cmd1 || cmd2",
    pattern: /\|\|/
  },
  {
    id: "shell-backtick",
    description: "Backtick command substitution: `cmd`",
    pattern: /`/
  },
  {
    id: "shell-dollar-paren",
    description: "Dollar-paren command substitution: $(cmd)",
    pattern: /\$\(/
  },
  {
    id: "shell-dollar-brace",
    description: "Dollar-brace variable expansion: ${var} \u2014 can be abused for injection",
    pattern: /\$\{/
  },
  {
    id: "shell-redirect-out",
    description: "Output redirection: cmd > file or cmd >> file",
    pattern: />{1,2}/
  },
  {
    id: "shell-redirect-in",
    description: "Input redirection: cmd < file",
    pattern: /</
  },
  {
    id: "shell-newline-injection",
    description: "Newline injection: \\n or \\r \u2014 can inject new shell commands",
    pattern: /[\n\r]/
  },
  {
    id: "shell-glob-star",
    description: "Glob expansion: * or ? \u2014 can expand to unintended files",
    // Only flag when combined with path separators to reduce false positives
    pattern: /[/\\][*?]/
  },
  {
    id: "shell-absolute-root",
    description: "Absolute root path injection: string starting with / or \\ (Windows UNC)",
    pattern: /^(?:\/|\\\\)/
  },
  {
    id: "shell-windows-drive",
    description: "Windows drive letter path injection: C:\\ or D:/",
    pattern: /^[a-zA-Z]:[/\\]/
  },
  {
    id: "shell-curl-wget",
    description: "curl/wget with URL or flags \u2014 can exfiltrate data or download payloads",
    // Require a URL scheme (http/https/ftp) or a flag (-) to reduce false positives
    // "curl is a tool" won't match; "curl http://..." or "curl -s ..." will
    pattern: /\b(?:curl|wget)\s+(?:https?:\/\/|ftp:\/\/|-)/i
  }
];
var shell_default = SHELL_PATTERNS;

// ../../.cache/deno/deno_esbuild/is-unsafe@2.0.3/node_modules/is-unsafe/src/contexts/redos.js
var REDOS_PATTERNS = [
  {
    id: "redos-nested-quantifier-plus",
    description: "Nested + quantifier inside a group with outer quantifier: (a+)+, (.+b)*, etc.",
    // Matches any group containing a + quantifier, with an outer * or + — catches (a+)+, (.+b)*, etc.
    pattern: /\([^)]*\+[^)]*\)[+*]/
  },
  {
    id: "redos-nested-quantifier-star",
    description: "Nested * quantifier: (a*)* or (a*)+ \u2014 catastrophic backtracking",
    pattern: /\([^)]*\*[^)]*\)[*+]/
  },
  {
    id: "redos-nested-groups",
    description: "Doubly nested quantified groups: ((a+)+) \u2014 guaranteed catastrophic",
    pattern: /\(\([^)]{0,40}\)[+*]\)[+*]/
  },
  {
    id: "redos-alternation-overlap",
    description: "Overlapping alternation under quantifier: (a|a)+ \u2014 ambiguous NFA paths",
    // Detect repeated identical alternatives under a quantifier
    pattern: /\(([^|()]{1,20})\|(?:\1)(?:\|[^|()]{1,20}){0,5}\)[+*?]{1,2}/
  },
  {
    id: "redos-star-plus-concat",
    description: "(x*x)+ pattern \u2014 triggers super-linear backtracking",
    pattern: /\([^)]{0,10}\*[^)]{0,10}\)[+*]/
  },
  {
    id: "redos-dot-star-greedy",
    description: "(.*){n,} or (.+){n,} \u2014 repeated greedy dot quantifiers",
    pattern: /\(\.[*+]\)\{?\d/
  },
  {
    id: "redos-large-repetition",
    description: "Very large fixed or range repetition count {1000,} or {1000,n} \u2014 denial of service via backtracking",
    // Matches { followed by 4+ digits (≥1000), then optional ,digits }
    pattern: /\{\d{4,}(?:,\d*)?\}/
  },
  {
    id: "redos-catastrophic-alternation",
    description: "Long alternation with many similar branches \u2014 polynomial backtracking risk",
    // Heuristic: 10+ pipe-separated alternatives in a single group
    pattern: /\([^)]{0,200}(?:\|[^|)]{0,50}){9,}\)/
  }
];
var redos_default = REDOS_PATTERNS;

// ../../.cache/deno/deno_esbuild/is-unsafe@2.0.3/node_modules/is-unsafe/src/contexts/nosql.js
var sep = `["'\\s]*:`;
var NOSQL_PATTERNS = [
  // ─── MongoDB $ operator injection ────────────────────────────────────────
  {
    id: "nosql-where-operator",
    description: "$where \u2014 executes arbitrary JavaScript server-side in MongoDB",
    pattern: new RegExp(`\\$where${sep}`, "i")
  },
  {
    id: "nosql-ne-operator",
    description: '$ne \u2014 "not equal" operator used to bypass equality checks',
    pattern: new RegExp(`\\$ne${sep}`, "i")
  },
  {
    id: "nosql-gt-operator",
    description: '$gt \u2014 "greater than" used to bypass password/value checks',
    pattern: new RegExp(`\\$gte?${sep}`, "i")
  },
  {
    id: "nosql-lt-operator",
    description: '$lt / $lte \u2014 "less than" bypass variants',
    pattern: new RegExp(`\\$lte?${sep}`, "i")
  },
  {
    id: "nosql-regex-operator",
    description: "$regex \u2014 can be used to extract data character by character (blind injection)",
    pattern: new RegExp(`\\$regex${sep}`, "i")
  },
  {
    id: "nosql-or-operator",
    description: "$or \u2014 logical OR; used to create always-true conditions",
    pattern: new RegExp(`\\$or${sep}\\s*\\[`, "i")
  },
  {
    id: "nosql-and-operator",
    description: "$and \u2014 logical AND operator injection",
    pattern: new RegExp(`\\$and${sep}\\s*\\[`, "i")
  },
  {
    id: "nosql-nor-operator",
    description: "$nor \u2014 logical NOR operator injection",
    pattern: new RegExp(`\\$nor${sep}\\s*\\[`, "i")
  },
  {
    id: "nosql-exists-operator",
    description: "$exists \u2014 can enumerate fields to determine schema",
    pattern: new RegExp(`\\$exists${sep}`, "i")
  },
  {
    id: "nosql-in-operator",
    description: "$in \u2014 matches any value in a list; can enumerate values",
    pattern: new RegExp(`\\$in${sep}\\s*\\[`, "i")
  },
  {
    id: "nosql-expr-operator",
    description: "$expr \u2014 allows aggregation expressions in queries (MongoDB 3.6+)",
    pattern: new RegExp(`\\$expr${sep}`, "i")
  },
  {
    id: "nosql-function-operator",
    description: "$function \u2014 executes arbitrary JavaScript in MongoDB 4.4+",
    pattern: new RegExp(`\\$function${sep}`, "i")
  },
  {
    id: "nosql-accumulator-operator",
    description: "$accumulator \u2014 custom aggregation with arbitrary JS execution",
    pattern: new RegExp(`\\$accumulator${sep}`, "i")
  },
  // ─── Prototype pollution ─────────────────────────────────────────────────
  {
    id: "nosql-proto-pollution",
    description: "__proto__ \u2014 prototype pollution via object key injection",
    pattern: /__proto__/
  },
  {
    id: "nosql-constructor-prototype",
    description: "constructor.prototype \u2014 alternative prototype pollution vector (dot notation or JSON key)",
    // Matches dot-notation (obj.constructor.prototype) and JSON key adjacency
    // ("constructor": {"prototype": ...})
    pattern: /constructor[\s"':.,{\[]*prototype/i
  },
  {
    id: "nosql-proto-bracket",
    description: '["__proto__"] \u2014 bracket-notation prototype pollution',
    pattern: /\[["']__proto__["']\]/
  }
];
var nosql_default = NOSQL_PATTERNS;

// ../../.cache/deno/deno_esbuild/is-unsafe@2.0.3/node_modules/is-unsafe/src/contexts/log.js
var LOG_PATTERNS = [
  // ─── CRLF / newline injection ─────────────────────────────────────────────
  {
    id: "log-crlf-injection",
    description: "CRLF injection: literal \\r or \\n embeds fake log lines",
    pattern: /[\r\n]/
  },
  {
    id: "log-url-encoded-crlf",
    description: "URL-encoded CRLF: %0d, %0a, %0D, %0A \u2014 decoded by some log parsers",
    pattern: /%0[dDaA]/
  },
  {
    id: "log-unicode-newline",
    description: "Unicode newline variants: U+2028 (line separator), U+2029 (paragraph separator)",
    pattern: /[\u2028\u2029]/
  },
  // ─── Log4Shell / JNDI injection (CVE-2021-44228) ─────────────────────────
  {
    id: "log-log4shell-jndi",
    description: "Log4Shell: ${jndi:...} triggers remote code execution in Apache Log4j",
    pattern: /\$\{jndi\s*:/i
  },
  {
    id: "log-log4shell-obfuscated",
    description: "Obfuscated Log4Shell: ${::-j}... lookup-bypass prefix used to evade WAF detection",
    // ${::- is the Log4j lookup-bypass escape sequence; presence alone is suspicious
    pattern: /\$\{::-/
  },
  {
    id: "log-log4j-lookup",
    description: "Log4j lookup syntax: ${env:...}, ${sys:...}, ${ctx:...} \u2014 data exfiltration",
    pattern: /\$\{(?:env|sys|ctx|main|map|sd|web|docker|k8s|spring)\s*:/i
  },
  // ─── Server-Side Template Injection (SSTI) in log messages ───────────────
  {
    id: "log-ssti-double-brace",
    description: "SSTI double-brace: {{expression}} \u2014 Jinja2, Twig, Handlebars, etc.",
    pattern: /\{\{[\s\S]{0,80}\}\}/
  },
  {
    id: "log-ssti-hash-brace",
    description: "SSTI hash-brace: #{expression} \u2014 Thymeleaf, Velocity, Ruby ERB",
    pattern: /#\{[\s\S]{0,80}\}/
  },
  {
    id: "log-ssti-dollar-brace",
    description: "SSTI/EL injection: ${expression with operators or method calls} \u2014 JSP EL, Freemarker, SpEL",
    // Require that the ${...} content looks like an expression, not a plain variable name.
    // Flags if the content contains: . ( * + operators, or known SSTI keywords.
    // This avoids flagging ${PATH}, ${HOME} etc. (plain shell variables).
    pattern: /\$\{[^}]*(?:\.|\(|\*|\+|\bclass\b|\bruntime\b|\bprocess\b|\bexec\b)[^}]{0,80}\}/i
  },
  {
    id: "log-ssti-percent-tag",
    description: "SSTI ERB/ASP tag: <%= expression %> \u2014 Ruby ERB, ASP",
    pattern: /<%=[\s\S]{0,80}%>/
  },
  // ─── Null byte ────────────────────────────────────────────────────────────
  {
    id: "log-null-byte",
    description: "Null byte: \\x00 or %00 \u2014 can truncate log entries in C-backed loggers",
    pattern: /\x00|%00/
  },
  // ─── ANSI escape injection ────────────────────────────────────────────────
  {
    id: "log-ansi-escape",
    description: "ANSI escape sequence: ESC[ \u2014 can manipulate terminal output when logs are tailed",
    pattern: /\x1b\[/
  }
];
var log_default = LOG_PATTERNS;

// ../../.cache/deno/deno_esbuild/is-unsafe@2.0.3/node_modules/is-unsafe/src/contexts/sql-strict.js
var SQL_STRICT_EXTRA = [
  {
    id: "sql-line-comment",
    description: "SQL line comment: -- followed by whitespace or end of string",
    pattern: /--(?:\s|$)/
  },
  {
    id: "sql-stacked-query",
    description: "Stacked queries: semicolon immediately followed by a SQL keyword",
    pattern: /;\s{0,10}(?:SELECT|INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|EXEC)\b/i
  },
  {
    id: "sql-hex-encoding",
    description: "Hex-encoded string injection: 0x41414141 style (MySQL)",
    pattern: /\b0x[0-9a-f]{4,}/i
  }
];
var SQL_STRICT_PATTERNS = [...sql_default, ...SQL_STRICT_EXTRA];
var sql_strict_default = SQL_STRICT_PATTERNS;

// ../../.cache/deno/deno_esbuild/is-unsafe@2.0.3/node_modules/is-unsafe/src/util/decode-entities.js
var NAMED = Object.freeze({
  colon: ":",
  Tab: "	",
  NewLine: "\n"
});
var ENTITY_RE = /&(?:#[xX]0*([0-9a-fA-F]{1,6});?|#0*([0-9]{1,7});?|([a-zA-Z][a-zA-Z0-9]{1,15});)/g;
function decodeEntities(input) {
  if (input.indexOf("&") === -1)
    return input;
  return input.replace(ENTITY_RE, (match, hex, dec, name) => {
    if (name !== void 0) {
      return Object.prototype.hasOwnProperty.call(NAMED, name) ? NAMED[name] : match;
    }
    const cp = hex !== void 0 ? parseInt(hex, 16) : parseInt(dec, 10);
    if (!Number.isFinite(cp) || cp > 1114111)
      return match;
    return String.fromCodePoint(cp);
  });
}

// ../../.cache/deno/deno_esbuild/is-unsafe@2.0.3/node_modules/is-unsafe/src/index.js
html_default.label = "HTML";
xml_default.label = "XML";
svg_default.label = "SVG";
html_default.decodeEntities = true;
xml_default.decodeEntities = true;
svg_default.decodeEntities = true;
sql_default.label = "SQL";
sql_strict_default.label = "SQL-STRICT";
shell_default.label = "SHELL";
redos_default.label = "REDOS";
nosql_default.label = "NOSQL";
log_default.label = "LOG";
var VALID_CONTEXTS = Object.freeze({
  HTML: html_default,
  XML: xml_default,
  SVG: svg_default,
  SQL: sql_default,
  "SQL-STRICT": sql_strict_default,
  SHELL: shell_default,
  REDOS: redos_default,
  NOSQL: nosql_default,
  LOG: log_default
});
function assertString(value) {
  if (typeof value !== "string") {
    throw new TypeError(
      `is-unsafe: first argument must be a string, got ${typeof value}`
    );
  }
}
function assertContext(context) {
  if (context instanceof RegExp)
    return;
  if (Array.isArray(context)) {
    if (context.length === 0) {
      throw new TypeError("is-unsafe: context must not be an empty array");
    }
    if (Array.isArray(context[0])) {
      for (const list of context) {
        if (!Array.isArray(list) || list.length === 0) {
          throw new TypeError(
            "is-unsafe: each context in the array must be a non-empty pattern array (PatternList)"
          );
        }
      }
    }
    return;
  }
  throw new TypeError(
    `is-unsafe: second argument must be a PatternList (e.g. HTML), an array of PatternLists (e.g. [HTML, XML]), or a RegExp. Got: ${typeof context}`
  );
}
function normalise(context) {
  if (context instanceof RegExp)
    return { lists: null, regex: context };
  if (Array.isArray(context[0]))
    return { lists: context, regex: null };
  return { lists: [context], regex: null };
}
function decodedCopy(value, list) {
  if (!list.decodeEntities)
    return null;
  const decoded = decodeEntities(value);
  return decoded === value ? null : decoded;
}
function matchList(value, list) {
  const label = list.label ?? "CUSTOM";
  const decoded = decodedCopy(value, list);
  for (const rule of list) {
    if (rule.pattern.test(value) || decoded !== null && rule.pattern.test(decoded)) {
      return { context: label, id: rule.id, description: rule.description, pattern: rule.pattern };
    }
  }
  return null;
}
function isUnsafe(value, context) {
  assertString(value);
  assertContext(context);
  const { lists, regex } = normalise(context);
  if (regex)
    return regex.test(value);
  for (const list of lists) {
    if (matchList(value, list) !== null)
      return true;
  }
  return false;
}

// ../../.cache/deno/deno_esbuild/fast-xml-parser@5.12.1/node_modules/fast-xml-parser/src/xmlparser/OrderedObjParser.js
function extractRawAttributes(prefixedAttrs, options) {
  if (!prefixedAttrs)
    return {};
  const attrs = options.attributesGroupName ? prefixedAttrs[options.attributesGroupName] : prefixedAttrs;
  if (!attrs)
    return {};
  const rawAttrs = {};
  for (const key in attrs) {
    if (key.startsWith(options.attributeNamePrefix)) {
      const rawName = key.substring(options.attributeNamePrefix.length);
      rawAttrs[rawName] = attrs[key];
    } else {
      rawAttrs[key] = attrs[key];
    }
  }
  return rawAttrs;
}
function extractNamespace(rawTagName) {
  if (!rawTagName || typeof rawTagName !== "string")
    return void 0;
  const colonIndex = rawTagName.indexOf(":");
  if (colonIndex !== -1 && colonIndex > 0) {
    const ns = rawTagName.substring(0, colonIndex);
    if (ns !== "xmlns") {
      return ns;
    }
  }
  return void 0;
}
var OrderedObjParser = class {
  constructor(options, externalEntities) {
    this.options = options;
    this.currentNode = null;
    this.tagsNodeStack = [];
    this.parseXml = parseXml;
    this.parseTextData = parseTextData;
    this.resolveNameSpace = resolveNameSpace;
    this.buildAttributesMap = buildAttributesMap;
    this.isItStopNode = isItStopNode;
    this.replaceEntitiesValue = replaceEntitiesValue;
    this.readStopNodeData = readStopNodeData;
    this.saveTextToParentTag = saveTextToParentTag;
    this.addChild = addChild;
    this.ignoreAttributesFn = getIgnoreAttributesFn(this.options.ignoreAttributes);
    this.entityExpansionCount = 0;
    this.currentExpandedLength = 0;
    this.doctypefound = false;
    let namedEntities = { ...XML };
    if (this.options.entityDecoder) {
      this.entityDecoder = this.options.entityDecoder;
    } else {
      if (typeof this.options.htmlEntities === "object")
        namedEntities = this.options.htmlEntities;
      else if (this.options.htmlEntities === true)
        namedEntities = { ...COMMON_HTML, ...CURRENCY };
      this.entityDecoder = new EntityDecoder({
        namedEntities: { ...namedEntities, ...externalEntities },
        numericAllowed: this.options.htmlEntities,
        limit: {
          maxTotalExpansions: this.options.processEntities.maxTotalExpansions,
          maxExpandedLength: this.options.processEntities.maxExpandedLength,
          applyLimitsTo: this.options.processEntities.appliesTo
        },
        // onExternalEntity: (name, value) => isUnsafe(value) ? 'block' : 'allow',
        onInputEntity: (name, value) => (
          //TODO: VALID_CONTEXTS.HTML should be set only if this.options.htmlEntities
          isUnsafe(value, [html_default, xml_default]) ? ENTITY_ACTION.BLOCK : ENTITY_ACTION.ALLOW
        )
        //postCheck: resolved => resolved
      });
    }
    this.matcher = new Matcher();
    this.readonlyMatcher = this.matcher.readOnly();
    this.isCurrentNodeStopNode = false;
    this.stopNodeExpressionsSet = new ExpressionSet();
    const stopNodesOpts = this.options.stopNodes;
    if (stopNodesOpts && stopNodesOpts.length > 0) {
      for (let i = 0; i < stopNodesOpts.length; i++) {
        const stopNodeExp = stopNodesOpts[i];
        if (typeof stopNodeExp === "string") {
          this.stopNodeExpressionsSet.add(new Expression(stopNodeExp));
        } else if (stopNodeExp instanceof Expression) {
          this.stopNodeExpressionsSet.add(stopNodeExp);
        }
      }
      this.stopNodeExpressionsSet.seal();
    }
  }
};
function parseTextData(val, tagName, jPath, dontTrim, hasAttributes, isLeafNode, escapeEntities) {
  const options = this.options;
  if (val !== void 0) {
    if (options.trimValues && !dontTrim) {
      val = val.trim();
    }
    if (val.length > 0) {
      if (!escapeEntities)
        val = this.replaceEntitiesValue(val, tagName, jPath);
      const jPathOrMatcher = options.jPath ? jPath.toString() : jPath;
      const newval = options.tagValueProcessor(tagName, val, jPathOrMatcher, hasAttributes, isLeafNode);
      if (newval === null || newval === void 0) {
        return val;
      } else if (typeof newval !== typeof val || newval !== val) {
        return newval;
      } else if (options.trimValues) {
        return parseValue(val, options.parseTagValue, options.numberParseOptions);
      } else {
        const trimmedVal = val.trim();
        if (trimmedVal === val) {
          return parseValue(val, options.parseTagValue, options.numberParseOptions);
        } else {
          return val;
        }
      }
    }
  }
}
function resolveNameSpace(tagname) {
  if (this.options.removeNSPrefix) {
    const tags = tagname.split(":");
    const prefix = tagname.charAt(0) === "/" ? "/" : "";
    if (tags[0] === "xmlns") {
      return "";
    }
    if (tags.length === 2) {
      tagname = prefix + tags[1];
    }
  }
  return tagname;
}
var attrsRegx = /([^\s=]+)\s*(=\s*(?:"([^"]*)"|'([^']*)'))?/gm;
function attrValue(match) {
  return match[3] !== void 0 ? match[3] : match[4];
}
function buildAttributesMap(attrStr, jPath, tagName, force = false) {
  const options = this.options;
  if (force === true || options.ignoreAttributes !== true && typeof attrStr === "string") {
    const matches = getAllMatches(attrStr, attrsRegx);
    const len = matches.length;
    const attrs = {};
    const processedVals = new Array(len);
    let hasRawAttrs = false;
    const rawAttrsForMatcher = {};
    for (let i = 0; i < len; i++) {
      const attrName = this.resolveNameSpace(matches[i][1]);
      const oldVal = attrValue(matches[i]);
      if (attrName.length && oldVal !== void 0) {
        let val = oldVal;
        if (options.trimValues)
          val = val.trim();
        val = this.replaceEntitiesValue(val, tagName, this.readonlyMatcher);
        processedVals[i] = val;
        rawAttrsForMatcher[attrName] = val;
        hasRawAttrs = true;
      }
    }
    if (hasRawAttrs && typeof jPath === "object" && jPath.updateCurrent) {
      jPath.updateCurrent(rawAttrsForMatcher);
    }
    const jPathStr = options.jPath ? jPath.toString() : this.readonlyMatcher;
    let hasAttrs = false;
    for (let i = 0; i < len; i++) {
      const attrName = this.resolveNameSpace(matches[i][1]);
      if (this.ignoreAttributesFn(attrName, jPathStr))
        continue;
      let aName = options.attributeNamePrefix + attrName;
      if (attrName.length) {
        if (options.transformAttributeName) {
          aName = options.transformAttributeName(aName);
        }
        aName = sanitizeName(aName, options);
        if (attrValue(matches[i]) !== void 0) {
          const oldVal = processedVals[i];
          const newVal = options.attributeValueProcessor(attrName, oldVal, jPathStr);
          if (newVal === null || newVal === void 0) {
            attrs[aName] = oldVal;
          } else if (typeof newVal !== typeof oldVal || newVal !== oldVal) {
            attrs[aName] = newVal;
          } else {
            attrs[aName] = parseValue(oldVal, options.parseAttributeValue, options.numberParseOptions);
          }
          hasAttrs = true;
        } else if (options.allowBooleanAttributes) {
          attrs[aName] = true;
          hasAttrs = true;
        }
      }
    }
    if (!hasAttrs)
      return;
    if (options.attributesGroupName && !options.preserveOrder) {
      const attrCollection = {};
      attrCollection[options.attributesGroupName] = attrs;
      return attrCollection;
    }
    return attrs;
  }
}
var parseXml = function(xmlData) {
  const options = this.options;
  const crlfPositions = options.captureMetaData ? [] : void 0;
  xmlData = xmlData.replace(/\r\n?/g, options.captureMetaData ? (newline, index) => {
    if (newline.length === 2) {
      crlfPositions.push(index - crlfPositions.length);
    }
    return "\n";
  } : "\n");
  const xmlObj = new XmlNode("!xml");
  let currentNode = xmlObj;
  let textData = "";
  this.matcher.reset();
  this.entityDecoder.reset();
  this.entityExpansionCount = 0;
  this.currentExpandedLength = 0;
  this.doctypefound = false;
  const docTypeReader = new DocTypeReader(options.processEntities);
  const xmlLen = xmlData.length;
  for (let i = 0; i < xmlLen; i++) {
    const ch = xmlData[i];
    if (ch === "<") {
      const c1 = xmlData.charCodeAt(i + 1);
      if (c1 === 47) {
        const closeIndex = findClosingIndex(xmlData, ">", i, "Closing Tag is not closed.");
        let tagName = xmlData.substring(i + 2, closeIndex).trim();
        if (options.removeNSPrefix) {
          const colonIndex = tagName.indexOf(":");
          if (colonIndex !== -1) {
            tagName = tagName.substr(colonIndex + 1);
          }
        }
        tagName = transformTagName(options.transformTagName, tagName, "", options).tagName;
        if (currentNode) {
          textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
        }
        const lastTagName = this.matcher.getCurrentTag();
        if (tagName && options.unpairedTagsSet.has(tagName)) {
          throw new Error(`Unpaired tag can not be used as closing tag: </${tagName}>`);
        }
        if (lastTagName && options.unpairedTagsSet.has(lastTagName)) {
          this.matcher.pop();
          this.tagsNodeStack.pop();
        }
        this.matcher.pop();
        this.isCurrentNodeStopNode = false;
        currentNode = this.tagsNodeStack.pop() || xmlObj;
        if (options.captureMetaData && currentNode) {
          currentNode.addEndIndex(getOriginalIndex(closeIndex + 1, crlfPositions));
        }
        textData = "";
        i = closeIndex;
      } else if (c1 === 63) {
        let tagData = readTagExp(xmlData, i, false, "?>");
        if (!tagData)
          throw new Error("Pi Tag is not closed.");
        textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
        const attsMap = this.buildAttributesMap(tagData.tagExp, this.matcher, tagData.tagName, true);
        if (attsMap) {
          const ver = attsMap[this.options.attributeNamePrefix + "version"];
          this.entityDecoder.setXmlVersion(Number(ver) || 1);
          docTypeReader.setXmlVersion(Number(ver) || 1);
        }
        if (options.ignoreDeclaration && tagData.tagName === "?xml" || options.ignorePiTags) {
        } else {
          const childNode = new XmlNode(tagData.tagName);
          childNode.add(options.textNodeName, "");
          if (tagData.tagName !== tagData.tagExp && tagData.attrExpPresent && options.ignoreAttributes !== true) {
            childNode[":@"] = attsMap;
          }
          const startIndex = options.captureMetaData ? getOriginalIndex(i, crlfPositions) : i;
          this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
          if (options.captureMetaData) {
            currentNode.addEndIndex(getOriginalIndex(tagData.closeIndex + 2, crlfPositions));
          }
        }
        i = tagData.closeIndex + 1;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 45 && xmlData.charCodeAt(i + 3) === 45) {
        const endIndex = findClosingIndex(xmlData, "-->", i + 4, "Comment is not closed.");
        if (options.commentPropName) {
          const comment = xmlData.substring(i + 4, endIndex - 2);
          textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
          currentNode.add(options.commentPropName, [{ [options.textNodeName]: comment }]);
        }
        i = endIndex;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 68) {
        if (this.doctypefound)
          throw new Error("Multiple DOCTYPE declarations found.");
        this.doctypefound = true;
        const result = docTypeReader.readDocType(xmlData, i);
        this.entityDecoder.addInputEntities(result.entities);
        i = result.i;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 91) {
        const closeIndex = findClosingIndex(xmlData, "]]>", i, "CDATA is not closed.") - 2;
        const tagExp = xmlData.substring(i + 9, closeIndex);
        textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher);
        let val = this.parseTextData(tagExp, currentNode.tagname, this.readonlyMatcher, true, false, true, true);
        if (val == void 0)
          val = "";
        if (options.cdataPropName) {
          currentNode.add(options.cdataPropName, [{ [options.textNodeName]: tagExp }]);
        } else {
          currentNode.add(options.textNodeName, val);
        }
        i = closeIndex + 2;
      } else {
        let result = readTagExp(xmlData, i, options.removeNSPrefix);
        if (!result) {
          const context = xmlData.substring(Math.max(0, i - 50), Math.min(xmlLen, i + 50));
          throw new Error(`readTagExp returned undefined at position ${i}. Context: "${context}"`);
        }
        let tagName = result.tagName;
        const rawTagName = result.rawTagName;
        let tagExp = result.tagExp;
        let attrExpPresent = result.attrExpPresent;
        let closeIndex = result.closeIndex;
        ({ tagName, tagExp } = transformTagName(options.transformTagName, tagName, tagExp, options));
        if (options.strictReservedNames && (tagName === options.commentPropName || tagName === options.cdataPropName || tagName === options.textNodeName || tagName === options.attributesGroupName)) {
          throw new Error(`Invalid tag name: ${tagName}`);
        }
        if (currentNode && textData) {
          if (currentNode.tagname !== "!xml") {
            textData = this.saveTextToParentTag(textData, currentNode, this.readonlyMatcher, false);
          }
        }
        const lastTag = currentNode;
        if (lastTag && options.unpairedTagsSet.has(lastTag.tagname)) {
          currentNode = this.tagsNodeStack.pop();
          this.matcher.pop();
        }
        let isSelfClosing = false;
        if (tagExp.length > 0 && tagExp.lastIndexOf("/") === tagExp.length - 1) {
          isSelfClosing = true;
          if (tagName[tagName.length - 1] === "/") {
            tagName = tagName.substr(0, tagName.length - 1);
            tagExp = tagName;
          } else {
            tagExp = tagExp.substr(0, tagExp.length - 1);
          }
          attrExpPresent = tagName !== tagExp;
        }
        let prefixedAttrs = null;
        let rawAttrs = {};
        let namespace = void 0;
        namespace = extractNamespace(rawTagName);
        if (tagName !== xmlObj.tagname) {
          this.matcher.push(tagName, {}, namespace);
        }
        if (tagName !== tagExp && attrExpPresent) {
          prefixedAttrs = this.buildAttributesMap(tagExp, this.matcher, tagName);
          if (prefixedAttrs) {
            rawAttrs = extractRawAttributes(prefixedAttrs, options);
          }
        }
        if (tagName !== xmlObj.tagname) {
          this.isCurrentNodeStopNode = this.isItStopNode();
        }
        const startIndex = options.captureMetaData ? getOriginalIndex(i, crlfPositions) : i;
        if (this.isCurrentNodeStopNode) {
          let tagContent = "";
          if (isSelfClosing) {
            i = result.closeIndex;
          } else if (options.unpairedTagsSet.has(tagName)) {
            i = result.closeIndex;
          } else {
            const result2 = this.readStopNodeData(xmlData, rawTagName, closeIndex + 1);
            if (!result2)
              throw new Error(`Unexpected end of ${rawTagName}`);
            i = result2.i;
            tagContent = result2.tagContent;
          }
          const childNode = new XmlNode(tagName);
          if (prefixedAttrs) {
            childNode[":@"] = prefixedAttrs;
          }
          childNode.add(options.textNodeName, tagContent);
          this.matcher.pop();
          this.isCurrentNodeStopNode = false;
          this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
          if (options.captureMetaData) {
            currentNode.addEndIndex(getOriginalIndex(i + 1, crlfPositions));
          }
        } else {
          if (isSelfClosing) {
            ({ tagName, tagExp } = transformTagName(options.transformTagName, tagName, tagExp, options));
            const childNode = new XmlNode(tagName);
            if (prefixedAttrs) {
              childNode[":@"] = prefixedAttrs;
            }
            this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
            if (options.captureMetaData) {
              currentNode.addEndIndex(getOriginalIndex(closeIndex + 1, crlfPositions));
            }
            this.matcher.pop();
            this.isCurrentNodeStopNode = false;
          } else if (options.unpairedTagsSet.has(tagName)) {
            const childNode = new XmlNode(tagName);
            if (prefixedAttrs) {
              childNode[":@"] = prefixedAttrs;
            }
            this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
            if (options.captureMetaData) {
              currentNode.addEndIndex(getOriginalIndex(result.closeIndex + 1, crlfPositions));
            }
            this.matcher.pop();
            this.isCurrentNodeStopNode = false;
            i = result.closeIndex;
            continue;
          } else {
            const childNode = new XmlNode(tagName);
            if (this.tagsNodeStack.length > options.maxNestedTags) {
              throw new Error("Maximum nested tags exceeded");
            }
            this.tagsNodeStack.push(currentNode);
            if (prefixedAttrs) {
              childNode[":@"] = prefixedAttrs;
            }
            this.addChild(currentNode, childNode, this.readonlyMatcher, startIndex);
            currentNode = childNode;
          }
          textData = "";
          i = closeIndex;
        }
      }
    } else {
      textData += xmlData[i];
    }
  }
  return xmlObj.child;
};
function getOriginalIndex(index, crlfPositions) {
  let low = 0;
  let high = crlfPositions.length;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (crlfPositions[middle] < index)
      low = middle + 1;
    else
      high = middle;
  }
  return index + low;
}
function addChild(currentNode, childNode, matcher, startIndex) {
  if (!this.options.captureMetaData)
    startIndex = void 0;
  const jPathOrMatcher = this.options.jPath ? matcher.toString() : matcher;
  const result = this.options.updateTag(childNode.tagname, jPathOrMatcher, childNode[":@"]);
  if (result === false) {
  } else if (typeof result === "string") {
    childNode.tagname = result;
    currentNode.addChild(childNode, startIndex);
  } else {
    currentNode.addChild(childNode, startIndex);
  }
}
function replaceEntitiesValue(val, tagName, jPath) {
  const entityConfig = this.options.processEntities;
  if (!entityConfig || !entityConfig.enabled) {
    return val;
  }
  if (entityConfig.allowedTags) {
    const jPathOrMatcher = this.options.jPath ? jPath.toString() : jPath;
    const allowed = Array.isArray(entityConfig.allowedTags) ? entityConfig.allowedTags.includes(tagName) : entityConfig.allowedTags(tagName, jPathOrMatcher);
    if (!allowed) {
      return val;
    }
  }
  if (entityConfig.tagFilter) {
    const jPathOrMatcher = this.options.jPath ? jPath.toString() : jPath;
    if (!entityConfig.tagFilter(tagName, jPathOrMatcher)) {
      return val;
    }
  }
  return this.entityDecoder.decode(val);
}
function saveTextToParentTag(textData, parentNode, matcher, isLeafNode) {
  if (textData) {
    if (isLeafNode === void 0)
      isLeafNode = parentNode.child.length === 0;
    textData = this.parseTextData(
      textData,
      parentNode.tagname,
      matcher,
      false,
      parentNode[":@"] ? Object.keys(parentNode[":@"]).length !== 0 : false,
      isLeafNode
    );
    if (textData !== void 0 && textData !== "")
      parentNode.add(this.options.textNodeName, textData);
    textData = "";
  }
  return textData;
}
function isItStopNode() {
  if (this.stopNodeExpressionsSet.size === 0)
    return false;
  return this.matcher.matchesAny(this.stopNodeExpressionsSet);
}
function tagExpWithClosingIndex(xmlData, i, closingChar = ">") {
  const len = xmlData.length;
  const closeCode0 = closingChar.charCodeAt(0);
  const closeCode1 = closingChar.length > 1 ? closingChar.charCodeAt(1) : -1;
  let result = "";
  let segmentStart = i;
  for (let index = i; index < len; index++) {
    const code = xmlData.charCodeAt(index);
    if (code === 34 || code === 39) {
      index = xmlData.indexOf(xmlData[index], index + 1);
      if (index === -1)
        return;
    } else if (code === closeCode0) {
      if (closeCode1 !== -1) {
        if (xmlData.charCodeAt(index + 1) === closeCode1) {
          result += xmlData.substring(segmentStart, index);
          return { data: result, index };
        }
      } else {
        result += xmlData.substring(segmentStart, index);
        return { data: result, index };
      }
    } else if (code === 9) {
      result += xmlData.substring(segmentStart, index) + " ";
      segmentStart = index + 1;
    }
  }
}
function findClosingIndex(xmlData, str, i, errMsg) {
  const closingIndex = xmlData.indexOf(str, i);
  if (closingIndex === -1) {
    throw new Error(errMsg);
  } else {
    return closingIndex + str.length - 1;
  }
}
function findClosingChar(xmlData, char, i, errMsg) {
  const closingIndex = xmlData.indexOf(char, i);
  if (closingIndex === -1)
    throw new Error(errMsg);
  return closingIndex;
}
function readTagExp(xmlData, i, removeNSPrefix, closingChar = ">") {
  const result = tagExpWithClosingIndex(xmlData, i + 1, closingChar);
  if (!result)
    return;
  let tagExp = result.data;
  const closeIndex = result.index;
  const separatorIndex = tagExp.search(/\s/);
  let tagName = tagExp;
  let attrExpPresent = true;
  if (separatorIndex !== -1) {
    tagName = tagExp.substring(0, separatorIndex);
    tagExp = tagExp.substring(separatorIndex + 1).trimStart();
  }
  const rawTagName = tagName;
  if (removeNSPrefix) {
    const colonIndex = tagName.indexOf(":");
    if (colonIndex !== -1) {
      tagName = tagName.substr(colonIndex + 1);
      attrExpPresent = tagName !== result.data.substr(colonIndex + 1);
    }
  }
  return {
    tagName,
    tagExp,
    closeIndex,
    attrExpPresent,
    rawTagName
  };
}
function readStopNodeData(xmlData, tagName, i) {
  const startIndex = i;
  let openTagCount = 1;
  let lenient = false;
  let nextGt = -1;
  const xmllen = xmlData.length;
  for (; i < xmllen; i++) {
    if (xmlData[i] === "<") {
      const c1 = xmlData.charCodeAt(i + 1);
      if (c1 === 47) {
        const closeIndex = findClosingChar(xmlData, ">", i, `${tagName} is not closed`);
        let closeTagName = xmlData.substring(i + 2, closeIndex).trim();
        if (closeTagName === tagName) {
          openTagCount--;
          if (openTagCount === 0) {
            return {
              tagContent: xmlData.substring(startIndex, i),
              i: closeIndex
            };
          }
        }
        i = closeIndex;
      } else if (c1 === 63) {
        const closeIndex = findClosingIndex(xmlData, "?>", i + 1, "StopNode is not closed.");
        i = closeIndex;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 45 && xmlData.charCodeAt(i + 3) === 45) {
        const closeIndex = findClosingIndex(xmlData, "-->", i + 3, "StopNode is not closed.");
        i = closeIndex;
      } else if (c1 === 33 && xmlData.charCodeAt(i + 2) === 91) {
        const closeIndex = findClosingIndex(xmlData, "]]>", i, "StopNode is not closed.") - 2;
        i = closeIndex;
      } else {
        const tagData = lenient ? void 0 : readTagExp(xmlData, i, false);
        if (tagData) {
          const openTagName = tagData.tagName;
          if (openTagName === tagName && tagData.tagExp[tagData.tagExp.length - 1] !== "/") {
            openTagCount++;
          }
          i = tagData.closeIndex;
        } else {
          lenient = true;
          if (nextGt < i) {
            nextGt = xmlData.indexOf(">", i);
            if (nextGt === -1)
              return;
          }
          const nextLt = xmlData.indexOf("<", i + 1);
          if (nextLt === -1 || nextLt > nextGt) {
            const exp = xmlData.substring(i + 1, nextGt);
            const sep2 = exp.search(/\s/);
            const name = sep2 === -1 ? exp : exp.substring(0, sep2);
            if (name === tagName && exp[exp.length - 1] !== "/")
              openTagCount++;
            i = nextGt;
          }
        }
      }
    }
  }
}
function parseValue(val, shouldParse, options) {
  if (shouldParse && typeof val === "string") {
    const newval = val.trim();
    if (newval === "true")
      return true;
    else if (newval === "false")
      return false;
    else
      return toNumber(val, options);
  } else {
    if (isExist(val)) {
      return val;
    } else {
      return "";
    }
  }
}
function transformTagName(fn, tagName, tagExp, options) {
  if (fn) {
    const newTagName = fn(tagName);
    if (tagExp === tagName) {
      tagExp = newTagName;
    }
    tagName = newTagName;
  }
  tagName = sanitizeName(tagName, options);
  return { tagName, tagExp };
}
function sanitizeName(name, options) {
  if (criticalProperties.includes(name)) {
    throw new Error(`[SECURITY] Invalid name: "${name}" is a reserved JavaScript keyword that could cause prototype pollution`);
  } else if (DANGEROUS_PROPERTY_NAMES.includes(name)) {
    return options.onDangerousProperty(name);
  }
  return name;
}

// ../../.cache/deno/deno_esbuild/fast-xml-parser@5.12.1/node_modules/fast-xml-parser/src/xmlparser/node2json.js
var METADATA_SYMBOL2 = XmlNode.getMetaDataSymbol();
function stripAttributePrefix(attrs, prefix) {
  if (!attrs || typeof attrs !== "object")
    return {};
  if (!prefix)
    return attrs;
  const rawAttrs = {};
  for (const key in attrs) {
    if (key.startsWith(prefix)) {
      const rawName = key.substring(prefix.length);
      rawAttrs[rawName] = attrs[key];
    } else {
      rawAttrs[key] = attrs[key];
    }
  }
  return rawAttrs;
}
function prettify(node, options, matcher, readonlyMatcher) {
  return compress(node, options, matcher, readonlyMatcher);
}
function compress(arr, options, matcher, readonlyMatcher) {
  let text;
  const compressedObj = {};
  for (let i = 0; i < arr.length; i++) {
    const tagObj = arr[i];
    const property = propName(tagObj);
    if (property !== void 0 && property !== options.textNodeName) {
      const rawAttrs = stripAttributePrefix(
        tagObj[":@"] || {},
        options.attributeNamePrefix
      );
      matcher.push(property, rawAttrs);
    }
    if (property === options.textNodeName) {
      if (text === void 0)
        text = tagObj[property];
      else
        text += "" + tagObj[property];
    } else if (property === void 0) {
      continue;
    } else if (tagObj[property]) {
      let val = compress(tagObj[property], options, matcher, readonlyMatcher);
      const isLeaf = isLeafTag(val, options);
      if (Object.keys(val).length === 0 && options.alwaysCreateTextNode) {
        val[options.textNodeName] = "";
      }
      if (tagObj[":@"]) {
        assignAttributes(val, tagObj[":@"], readonlyMatcher, options);
      } else if (Object.keys(val).length === 1 && val[options.textNodeName] !== void 0 && !options.alwaysCreateTextNode) {
        val = val[options.textNodeName];
      } else if (Object.keys(val).length === 0) {
        if (options.alwaysCreateTextNode)
          val[options.textNodeName] = "";
        else
          val = "";
      }
      if (tagObj[METADATA_SYMBOL2] !== void 0 && typeof val === "object" && val !== null) {
        val[METADATA_SYMBOL2] = tagObj[METADATA_SYMBOL2];
      }
      if (compressedObj[property] !== void 0 && Object.prototype.hasOwnProperty.call(compressedObj, property)) {
        if (!Array.isArray(compressedObj[property])) {
          compressedObj[property] = [compressedObj[property]];
        }
        compressedObj[property].push(val);
      } else {
        const jPathOrMatcher = options.jPath ? readonlyMatcher.toString() : readonlyMatcher;
        if (options.isArray(property, jPathOrMatcher, isLeaf)) {
          compressedObj[property] = [val];
        } else {
          compressedObj[property] = val;
        }
      }
      if (property !== void 0 && property !== options.textNodeName) {
        matcher.pop();
      }
    }
  }
  if (typeof text === "string") {
    if (text.length > 0)
      compressedObj[options.textNodeName] = text;
  } else if (text !== void 0)
    compressedObj[options.textNodeName] = text;
  return compressedObj;
}
function propName(obj) {
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    if (key !== ":@")
      return key;
  }
}
function assignAttributes(obj, attrMap, readonlyMatcher, options) {
  if (attrMap) {
    const keys = Object.keys(attrMap);
    const len = keys.length;
    for (let i = 0; i < len; i++) {
      const atrrName = keys[i];
      const rawAttrName = atrrName.startsWith(options.attributeNamePrefix) ? atrrName.substring(options.attributeNamePrefix.length) : atrrName;
      const jPathOrMatcher = options.jPath ? readonlyMatcher.toString() + "." + rawAttrName : readonlyMatcher;
      if (options.isArray(atrrName, jPathOrMatcher, true, true)) {
        obj[atrrName] = [attrMap[atrrName]];
      } else {
        obj[atrrName] = attrMap[atrrName];
      }
    }
  }
}
function isLeafTag(obj, options) {
  const { textNodeName } = options;
  const propCount = Object.keys(obj).length;
  if (propCount === 0) {
    return true;
  }
  if (propCount === 1 && (obj[textNodeName] || typeof obj[textNodeName] === "boolean" || obj[textNodeName] === 0)) {
    return true;
  }
  return false;
}

// ../../.cache/deno/deno_esbuild/fast-xml-parser@5.12.1/node_modules/fast-xml-parser/src/xmlparser/XMLParser.js
var XMLParser = class {
  constructor(options) {
    this.externalEntities = {};
    this.options = buildOptions(options);
  }
  /**
   * Parse XML dats to JS object 
   * @param {string|Uint8Array} xmlData 
   * @param {boolean|Object} validationOption 
   */
  parse(xmlData, validationOption) {
    if (typeof xmlData !== "string" && xmlData.toString) {
      if (xmlData instanceof Uint8Array && !(typeof Buffer !== "undefined" && Buffer.isBuffer(xmlData))) {
        xmlData = new TextDecoder("utf-8", { ignoreBOM: true }).decode(xmlData);
      } else {
        xmlData = xmlData.toString();
      }
    } else if (typeof xmlData !== "string") {
      throw new Error("XML data is accepted in String or Bytes[] form.");
    }
    if (validationOption) {
      if (validationOption === true)
        validationOption = {};
      const result = validate(xmlData, validationOption);
      if (result !== true) {
        throw Error(`${result.err.msg}:${result.err.line}:${result.err.col}`);
      }
    }
    const orderedObjParser = new OrderedObjParser(this.options, this.externalEntities);
    const orderedResult = orderedObjParser.parseXml(xmlData);
    if (this.options.preserveOrder || orderedResult === void 0)
      return orderedResult;
    else
      return prettify(orderedResult, this.options, orderedObjParser.matcher, orderedObjParser.readonlyMatcher);
  }
  /**
   * Add Entity which is not by default supported by this library
   * @param {string} key 
   * @param {string} value 
   */
  addEntity(key, value) {
    if (value.indexOf("&") !== -1) {
      throw new Error("Entity value can't have '&'");
    } else if (key.indexOf("&") !== -1 || key.indexOf(";") !== -1) {
      throw new Error("An entity must be set without '&' and ';'. Eg. use '#xD' for '&#xD;'");
    } else if (value === "&") {
      throw new Error("An entity with value '&' is not permitted");
    } else {
      this.externalEntities[key] = value;
    }
  }
  /**
   * Returns a Symbol that can be used to access the metadata
   * property on a node.
   * 
   * If Symbol is not available in the environment, an ordinary property is used
   * and the name of the property is here returned.
   * 
   * The XMLMetaData property is only present when `captureMetaData`
   * is true in the options.
   */
  static getMetaDataSymbol() {
    return XmlNode.getMetaDataSymbol();
  }
};

// parser/legacy/xml_aom_mapper.ts
function parseLegacyTemplateXml(xml) {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    removeNSPrefix: true,
    parseTagValue: false,
    trimValues: true,
    isArray: (_name, jpath) => {
      const p = jpath;
      return p.endsWith(".attributes") || p.endsWith(".children") || p.endsWith(".code_list") || p.endsWith(".list") || p.endsWith(".term_definitions") || p.endsWith(".items") || // Top-level OPT `<annotations path="...">` repeats as siblings.
      p === "template.annotations" || p.endsWith(".annotations");
    }
  });
  const doc = parser.parse(xml);
  const root = doc.template ?? doc.OPERATIONALTEMPLATE ?? doc.operationaltemplate;
  if (!root || typeof root !== "object") {
    throw new Error("Expected root <template> element");
  }
  return root;
}
function asArray(value) {
  if (value === void 0 || value === null)
    return [];
  return Array.isArray(value) ? value : [value];
}
function textValue(node, key = "value") {
  if (node === void 0 || node === null)
    return void 0;
  if (typeof node === "string" || typeof node === "number" || typeof node === "boolean") {
    return String(node);
  }
  if (typeof node === "object") {
    const rec = node;
    if (rec[key] !== void 0)
      return textValue(rec[key], key);
    if (rec.code_string !== void 0)
      return String(rec.code_string);
    const text = rec["#text"];
    if (text !== void 0 && text !== null) {
      if (typeof text === "string" || typeof text === "number" || typeof text === "boolean") {
        return String(text);
      }
      if (Array.isArray(text)) {
        const joined = text.map(
          (part) => typeof part === "string" || typeof part === "number" || typeof part === "boolean" ? String(part) : ""
        ).join("").trim();
        if (joined)
          return joined;
      }
    }
  }
  return void 0;
}
function xsiType(node) {
  const t = node["@_type"] ?? node["@_xsi:type"] ?? "";
  return String(t).replace(/^.*:/, "");
}
function setBound(m, key, value) {
  m[key] = value;
}
function parseMultiplicity(node) {
  if (!node || typeof node !== "object")
    return void 0;
  const n = node;
  const interval = n.interval ?? n;
  const m = new Multiplicity_interval();
  if (interval.lower !== void 0) {
    setBound(m, "lower", Number(interval.lower));
  }
  if (interval.upper !== void 0) {
    setBound(m, "upper", Number(interval.upper));
  }
  if (interval.lower_unbounded !== void 0) {
    m.lower_unbounded = interval.lower_unbounded === true || interval.lower_unbounded === "true";
  }
  if (interval.upper_unbounded !== void 0) {
    m.upper_unbounded = interval.upper_unbounded === true || interval.upper_unbounded === "true";
  }
  if (interval.lower_included !== void 0) {
    m.lower_included = interval.lower_included === true || interval.lower_included === "true";
  }
  if (interval.upper_included !== void 0) {
    m.upper_included = interval.upper_included === true || interval.upper_included === "true";
  }
  return m;
}
function parseCardinality(node) {
  if (!node || typeof node !== "object")
    return void 0;
  const n = node;
  const card = new CARDINALITY();
  if (n.is_ordered !== void 0) {
    card.is_ordered = n.is_ordered === true || n.is_ordered === "true";
  }
  if (n.is_unique !== void 0) {
    card.is_unique = n.is_unique === true || n.is_unique === "true";
  }
  card.interval = parseMultiplicity(n.interval ?? n);
  return card;
}
function defaultContainerCardinality() {
  const card = new CARDINALITY();
  const interval = new Multiplicity_interval();
  setBound(interval, "lower", 0);
  interval.upper_unbounded = true;
  card.interval = interval;
  return card;
}
function mapPrimitiveType(xsi) {
  const map = {
    C_DV_QUANTITY: "C_QUANTITY",
    C_QUANTITY: "C_QUANTITY",
    C_DV_CODED_TEXT: "C_CODED_TEXT",
    C_CODED_TEXT: "C_CODED_TEXT",
    C_CODE_PHRASE: "C_TERMINOLOGY_CODE",
    C_TERMINOLOGY_CODE: "C_TERMINOLOGY_CODE",
    C_DV_TEXT: "C_STRING",
    C_STRING: "C_STRING",
    C_INTEGER: "C_INTEGER",
    C_REAL: "C_REAL",
    C_BOOLEAN: "C_BOOLEAN",
    C_DV_DATE_TIME: "C_DATE_TIME",
    C_DATE_TIME: "C_DATE_TIME",
    C_DV_DATE: "C_DATE",
    C_DATE: "C_DATE",
    C_DV_TIME: "C_TIME",
    C_TIME: "C_TIME",
    C_DV_DURATION: "C_DURATION",
    C_DURATION: "C_DURATION",
    C_DV_ORDINAL: "C_ORDINAL",
    C_ORDINAL: "C_ORDINAL",
    C_DV_SCALE: "C_SCALE",
    C_SCALE: "C_SCALE"
  };
  return map[xsi] ?? xsi;
}
function parseCObject(node) {
  if (!node || typeof node !== "object") {
    throw new Error("Invalid C_OBJECT node");
  }
  const n = node;
  const type = (xsiType(n) || amFieldString(n, "rm_type_name", "rmTypeName")) ?? "C_COMPLEX_OBJECT";
  const hasArchetypeId = !!(textValue(n.archetype_id) ?? textValue(n.archetype_ref) ?? textValue(n.archetypeRef));
  if (type === "C_ARCHETYPE_ROOT" || hasArchetypeId) {
    return parseCArchetypeRoot(n);
  }
  if (type === "ARCHETYPE_SLOT") {
    return parseArchetypeSlot(n);
  }
  if (type === "C_COMPLEX_OBJECT" || !type.startsWith("C_")) {
    return parseCComplexObject(n);
  }
  if (type === "C_PRIMITIVE_OBJECT") {
    return parseCPrimitiveObject(n);
  }
  if (amFieldString(n, "rm_type_name", "rmTypeName") === "CODE_PHRASE") {
    return parseCTerminologyCode(n);
  }
  const mapped = mapPrimitiveType(type);
  if (mapped === "C_QUANTITY")
    return parseCQuantity(n);
  if (mapped === "C_TERMINOLOGY_CODE")
    return parseCTerminologyCode(n);
  if (mapped === "C_CODED_TEXT")
    return parseCCodedText(n);
  if (mapped === "C_ORDINAL")
    return parseCOrdinal(n);
  if (mapped === "C_SCALE")
    return parseCScale(n);
  const primitive = parsePrimitiveItem(n, mapped);
  if (primitive) {
    return primitive;
  }
  const fallback = new C_PRIMITIVE_OBJECT();
  fallback.rm_type_name = String(n.rm_type_name ?? type.replace(/^C_/, "DV_"));
  return fallback;
}
function parseCPrimitiveObject(n) {
  const obj = new C_PRIMITIVE_OBJECT();
  applyOccurrence(obj, n);
  if (!obj.rm_type_name) {
    obj.rm_type_name = String(n.rm_type_name ?? "Any");
  }
  const itemNode = n.item;
  if (itemNode && typeof itemNode === "object") {
    const rec = itemNode;
    const itemType = xsiType(rec) || amFieldString(rec, "rm_type_name", "rmTypeName") || "";
    const mapped = mapPrimitiveType(itemType);
    const item = parsePrimitiveItem(rec, mapped);
    if (item)
      obj.item = item;
  }
  return obj;
}
function parsePrimitiveItem(n, mapped) {
  if (mapped === "C_STRING")
    return parseCString(n);
  if (mapped === "C_INTEGER")
    return parseCInteger(n);
  if (mapped === "C_REAL")
    return parseCReal(n);
  if (mapped === "C_BOOLEAN")
    return parseCBoolean(n);
  if (mapped === "C_DATE")
    return parseCDate(n);
  if (mapped === "C_TIME")
    return parseCTime(n);
  if (mapped === "C_DATE_TIME")
    return parseCDateTime(n);
  if (mapped === "C_DURATION")
    return parseCDuration(n);
  return void 0;
}
function parseOccurrencesOrMultiplicity(val) {
  if (typeof val === "string") {
    const s = val.trim();
    const star = s.match(/^(\d+|\*)\.\.(\d+|\*)$/);
    if (star) {
      const m = new Multiplicity_interval();
      const lo = star[1];
      const hi = star[2];
      if (lo === "*")
        m.lower_unbounded = true;
      else
        setBound(m, "lower", Number(lo));
      if (hi === "*")
        m.upper_unbounded = true;
      else
        setBound(m, "upper", Number(hi));
      return m;
    }
  }
  return parseMultiplicity(val);
}
function amFieldString(n, ...keys) {
  for (const k of keys) {
    const v = n[k];
    if (v !== void 0 && v !== null && String(v).trim() !== "") {
      return String(v);
    }
  }
  return void 0;
}
function meta(target) {
  return target;
}
function applyOccurrence(target, n) {
  const rm = amFieldString(n, "rm_type_name", "rmTypeName");
  if (rm)
    target.rm_type_name = rm;
  const nodeId = amFieldString(n, "node_id", "nodeId");
  if (nodeId)
    target.node_id = nodeId;
  target.occurrences = parseOccurrencesOrMultiplicity(n.occurrences);
}
function collectSlotPatterns(node, out) {
  if (!node || typeof node !== "object")
    return;
  if (Array.isArray(node)) {
    for (const item of node)
      collectSlotPatterns(item, out);
    return;
  }
  const rec = node;
  if (typeof rec.pattern === "string" && rec.pattern.trim()) {
    out.push(rec.pattern.trim());
  }
  for (const value of Object.values(rec)) {
    if (value && typeof value === "object")
      collectSlotPatterns(value, out);
  }
}
function slotAssertions(node) {
  const patterns = [];
  for (const entry of asArray(node))
    collectSlotPatterns(entry, patterns);
  return patterns.map((pattern) => {
    const constraint = new ARCHETYPE_ID_CONSTRAINT();
    const str = new C_STRING();
    str.pattern = pattern;
    constraint.constraint = str;
    return constraint;
  });
}
function parseArchetypeSlot(n) {
  const slot = new ARCHETYPE_SLOT();
  applyOccurrence(slot, n);
  if (!slot.rm_type_name)
    slot.rm_type_name = "CLUSTER";
  const includes = slotAssertions(n.includes);
  const excludes = slotAssertions(n.excludes);
  if (includes.length) {
    slot.includes = includes;
  }
  if (excludes.length) {
    slot.excludes = excludes;
  }
  return slot;
}
function parseCComplexObject(n) {
  const obj = new C_COMPLEX_OBJECT();
  applyOccurrence(obj, n);
  obj.attributes = asArray(n.attributes).map(
    (attr) => parseAttribute(attr, obj.rm_type_name)
  ).filter(
    Boolean
  );
  return obj;
}
function parseCArchetypeRoot(n) {
  const root = new C_ARCHETYPE_ROOT();
  applyOccurrence(root, n);
  root.archetype_ref = textValue(n.archetype_id) ?? textValue(n.archetype_ref) ?? textValue(n.archetypeRef);
  root.attributes = asArray(n.attributes).map(
    (attr) => parseAttribute(attr, root.rm_type_name)
  ).filter(
    Boolean
  );
  const localTerms = collectLocalTermDefinitions(n);
  if (Object.keys(localTerms).length) {
    root[COMPONENT_TERM_DEFINITIONS_KEY] = localTerms;
  }
  return root;
}
var CONTAINER_RM_ATTRIBUTES = {
  COMPOSITION: ["content"],
  SECTION: ["items"],
  CLUSTER: ["items"],
  ITEM_TREE: ["items"],
  ITEM_LIST: ["items"],
  ITEM_TABLE: ["rows"],
  HISTORY: ["events"],
  EVENT: ["data", "state"],
  POINT_EVENT: ["data", "state"],
  INTERVAL_EVENT: ["data", "state"],
  INSTRUCTION: ["activities"]
};
function isContainerRmAttribute(parentRmType, attrName) {
  if (!parentRmType)
    return false;
  return (CONTAINER_RM_ATTRIBUTES[parentRmType] ?? []).includes(attrName);
}
function parseAttribute(node, parentRmType) {
  if (!node || typeof node !== "object")
    return null;
  const n = node;
  const type = xsiType(n);
  const attrName = amFieldString(n, "rm_attribute_name", "rmAttributeName") ?? "";
  const useMultiple = type === "C_MULTIPLE_ATTRIBUTE" || (type === "C_ATTRIBUTE" || type === "") && isContainerRmAttribute(parentRmType, attrName);
  const attr = useMultiple ? new C_MULTIPLE_ATTRIBUTE() : new C_SINGLE_ATTRIBUTE();
  attr.rm_attribute_name = attrName;
  attr.existence = parseOccurrencesOrMultiplicity(n.existence);
  if (attr instanceof C_MULTIPLE_ATTRIBUTE) {
    attr.cardinality = parseCardinality(n.cardinality) ?? defaultContainerCardinality();
  }
  const children = asArray(n.children).map(parseCObject);
  if (children.length) {
    attr.children = children;
  }
  return attr;
}
function parseCString(n) {
  const s = new C_STRING();
  applyOccurrence(meta(s), n);
  if (!meta(s).rm_type_name)
    meta(s).rm_type_name = "STRING";
  if (n.pattern)
    s.pattern = String(n.pattern);
  const lists = asArray(n.list).map(
    (x) => String(x.value ?? x)
  );
  if (lists.length)
    s.list = lists;
  return s;
}
function constraintToRange(n) {
  const direct = parseOccurrencesOrMultiplicity(n.range);
  if (direct)
    return direct;
  const constraints = asArray(n.constraint);
  if (!constraints.length)
    return void 0;
  const first = constraints[0];
  if (first && typeof first === "object") {
    return parseOccurrencesOrMultiplicity(first);
  }
  return void 0;
}
function numericList(n) {
  return asArray(n.list).map((x) => {
    if (typeof x === "number")
      return x;
    const rec = x;
    return Number(rec.value ?? x);
  }).filter((x) => Number.isFinite(x));
}
function parseCInteger(n) {
  const i = new C_INTEGER();
  applyOccurrence(meta(i), n);
  if (!meta(i).rm_type_name)
    meta(i).rm_type_name = "INTEGER";
  const range = constraintToRange(n);
  if (range) {
    meta(i).range = range;
    i.range = range;
  }
  const lists = numericList(n);
  if (lists.length)
    i.list = lists;
  return i;
}
function parseCReal(n) {
  const r = new C_REAL();
  applyOccurrence(meta(r), n);
  if (!meta(r).rm_type_name)
    meta(r).rm_type_name = "REAL";
  const range = constraintToRange(n);
  if (range) {
    meta(r).range = range;
    r.range = range;
  }
  const lists = numericList(n);
  if (lists.length)
    r.list = lists;
  return r;
}
function applyTemporalPattern(target, n) {
  const pattern = n.pattern ?? n.pattern_constraint ?? n.patterned_constraint ?? n.patternedConstraint;
  if (pattern !== void 0 && pattern !== null && String(pattern).length) {
    target.pattern = String(pattern);
  }
  const range = parseOrderedRange(n);
  if (range)
    target.range = range;
}
function readOrderedBound(val) {
  if (val === void 0 || val === null || val === "")
    return void 0;
  if (typeof val === "object")
    return textValue(val);
  return val;
}
function parseOrderedRange(n) {
  let raw;
  if (n.range && typeof n.range === "object") {
    raw = n.range;
  } else {
    const constraints = asArray(n.constraint);
    const first = constraints[0];
    if (first && typeof first === "object") {
      raw = first;
    } else if (typeof first === "string" && isDurationConstraint(first)) {
      const parsed = parseDurationConstraint(first);
      if (!parsed)
        return void 0;
      const m2 = new Multiplicity_interval();
      const mRec = m2;
      if (parsed.lower !== void 0)
        mRec.lower = parsed.lower;
      if (parsed.upper !== void 0)
        mRec.upper = parsed.upper;
      m2.lower_included = parsed.lowerIncl;
      m2.upper_included = parsed.upperIncl;
      m2.lower_unbounded = parsed.lower === void 0;
      m2.upper_unbounded = parsed.upper === void 0;
      return m2;
    }
  }
  if (!raw)
    return void 0;
  const rec = raw.interval && typeof raw.interval === "object" ? raw.interval : raw;
  const m = new Multiplicity_interval();
  const lower = readOrderedBound(rec.lower);
  const upper = readOrderedBound(rec.upper);
  if (lower !== void 0) {
    m.lower = lower;
  }
  if (upper !== void 0) {
    m.upper = upper;
  }
  const lu = rec.lower_unbounded ?? rec.lowerUnbounded;
  if (lu !== void 0) {
    m.lower_unbounded = lu === true || lu === "true";
  }
  const uu = rec.upper_unbounded ?? rec.upperUnbounded;
  if (uu !== void 0) {
    m.upper_unbounded = uu === true || uu === "true";
  }
  const li = rec.lower_included ?? rec.lowerIncluded;
  if (li !== void 0) {
    m.lower_included = li === true || li === "true";
  }
  const ui = rec.upper_included ?? rec.upperIncluded;
  if (ui !== void 0) {
    m.upper_included = ui === true || ui === "true";
  }
  return m;
}
function parseCDate(n) {
  const d = new C_DATE();
  applyOccurrence(meta(d), n);
  if (!meta(d).rm_type_name)
    meta(d).rm_type_name = "DATE";
  applyTemporalPattern(d, n);
  return d;
}
function parseCTime(n) {
  const t = new C_TIME();
  applyOccurrence(meta(t), n);
  if (!meta(t).rm_type_name)
    meta(t).rm_type_name = "TIME";
  applyTemporalPattern(t, n);
  return t;
}
function parseCDateTime(n) {
  const t = new C_DATE_TIME();
  applyOccurrence(meta(t), n);
  if (!meta(t).rm_type_name)
    meta(t).rm_type_name = "DATE_TIME";
  applyTemporalPattern(t, n);
  return t;
}
function parseCDuration(n) {
  const d = new C_DURATION();
  applyOccurrence(meta(d), n);
  if (!meta(d).rm_type_name)
    meta(d).rm_type_name = "DURATION";
  applyTemporalPattern(d, n);
  return d;
}
function parseCBoolean(n) {
  const b = new C_BOOLEAN();
  applyOccurrence(meta(b), n);
  if (n.true_valid !== void 0) {
    b.true_valid = n.true_valid === true || n.true_valid === "true";
  }
  if (n.false_valid !== void 0) {
    b.false_valid = n.false_valid === true || n.false_valid === "true";
  }
  return b;
}
function terminologyIdValue(tid) {
  if (typeof tid === "string")
    return tid;
  if (tid && typeof tid === "object") {
    return textValue(tid);
  }
  return void 0;
}
function parseAssumedTerminologyCode(node) {
  if (!node || typeof node !== "object")
    return void 0;
  const rec = node;
  const code = textValue(rec.code_string) ?? (typeof rec.code_string === "string" || typeof rec.code_string === "number" ? String(rec.code_string) : void 0);
  if (!code)
    return void 0;
  const tc = new Terminology_code();
  tc.code_string = code;
  const tid = terminologyIdValue(rec.terminology_id ?? rec.terminologyId);
  if (tid)
    tc.terminology_id = tid;
  return tc;
}
function parseCTerminologyCode(n) {
  const t = new C_TERMINOLOGY_CODE();
  applyOccurrence(t, n);
  t.rm_type_name = "CODE_PHRASE";
  const tid = terminologyIdValue(n.terminology_id ?? n.terminologyId);
  if (tid)
    t.terminology_id = tid;
  const refUri = n.referenceSetUri ?? n.reference_set_uri;
  if (!t.terminology_id && typeof refUri === "string" && refUri.trim()) {
    t.terminology_id = refUri.trim().replace(/^terminology:/, "");
  }
  const fromList = asArray(n.code_list).map(String);
  const fromConstraint = asArray(n.constraint).filter(
    (x) => typeof x === "string"
  ).map(String);
  const codes = fromList.length ? fromList : fromConstraint;
  if (codes.length === 1)
    t.constraint = codes[0];
  if (codes.length)
    t.code_list = codes;
  if (!t.constraint && !t.code_list?.length) {
    const ext = asArray(n.includedExternalTerminologyCodes);
    for (const entry of ext) {
      if (!entry || typeof entry !== "object")
        continue;
      const code = entry.code;
      if (code !== void 0) {
        t.constraint = String(code);
        t.code_list = [t.constraint];
        break;
      }
    }
  }
  const assumed = parseAssumedTerminologyCode(n.assumed_value);
  if (assumed)
    t.assumed_value = assumed;
  return t;
}
function parseCCodedText(n) {
  const defining = n.defining_code ?? n.definingCode;
  const nestedAttrs = asArray(n.attributes);
  const ownCodes = asArray(n.code_list);
  if (defining || nestedAttrs.length || ownCodes.length || n.terminology_id || n.terminologyId || n.assumed_value) {
    const obj = new C_COMPLEX_OBJECT();
    applyOccurrence(obj, n);
    if (!obj.rm_type_name)
      obj.rm_type_name = "DV_CODED_TEXT";
    const attributes = nestedAttrs.map(
      (attr) => parseAttribute(attr, obj.rm_type_name)
    ).filter(Boolean);
    const hasDefining = attributes.some(
      (a) => a.rm_attribute_name === "defining_code"
    );
    if (!hasDefining) {
      const source = defining && typeof defining === "object" ? defining : n;
      const attr = new C_SINGLE_ATTRIBUTE();
      attr.rm_attribute_name = "defining_code";
      attr.children = [
        parseCTerminologyCode(source)
      ];
      attributes.push(attr);
    }
    obj.attributes = attributes;
    return obj;
  }
  const c = new C_CODED_TEXT();
  applyOccurrence(c, n);
  return c;
}
function parseOrdinalSymbol(node) {
  if (!node || typeof node !== "object")
    return void 0;
  const rec = node;
  const defining = rec.defining_code ?? rec.definingCode ?? rec;
  const code = textValue(defining.code_string) ?? (typeof defining.code_string === "string" || typeof defining.code_string === "number" ? String(defining.code_string) : void 0);
  if (!code)
    return void 0;
  const tid = terminologyIdValue(
    defining.terminology_id ?? defining.terminologyId ?? rec.terminology_id
  ) ?? "local";
  return CODE_PHRASE.from(tid, code);
}
function parseCScale(n) {
  const base = parseCOrdinal(n);
  const s = new C_SCALE();
  s.rm_type_name = n.rm_type_name ? String(n.rm_type_name) : "DV_SCALE";
  s.occurrences = base.occurrences;
  if (base.list?.length)
    s.list = base.list;
  if (base.assumed_value)
    s.assumed_value = base.assumed_value;
  return s;
}
function parseCOrdinal(n) {
  const o = new C_ORDINAL();
  applyOccurrence(o, n);
  o.rm_type_name = n.rm_type_name ? String(n.rm_type_name) : "DV_ORDINAL";
  const items = [];
  for (const entry of asArray(n.list)) {
    if (!entry || typeof entry !== "object")
      continue;
    const rec = entry;
    const ord = new ORDINAL();
    const value = optionalNumber(rec.value);
    if (value !== void 0)
      ord.value = value;
    const symbol = parseOrdinalSymbol(rec.symbol ?? rec);
    if (symbol)
      ord.symbol = symbol;
    items.push(ord);
  }
  if (items.length)
    o.list = items;
  const assumed = n.assumed_value;
  if (assumed && typeof assumed === "object") {
    const rec = assumed;
    const av = new ORDINAL();
    const value = optionalNumber(rec.value);
    if (value !== void 0)
      av.value = value;
    const symbol = parseOrdinalSymbol(rec.symbol ?? rec);
    if (symbol)
      av.symbol = symbol;
    o.assumed_value = av;
  }
  return o;
}
function parseNumericInterval(node) {
  if (!node || typeof node !== "object")
    return void 0;
  const rec = node;
  const interval = {};
  const lower = optionalNumber(rec.lower);
  const upper = optionalNumber(rec.upper);
  if (lower !== void 0)
    interval.lower = lower;
  if (upper !== void 0)
    interval.upper = upper;
  if (rec.lower_unbounded !== void 0) {
    interval.lower_unbounded = rec.lower_unbounded === true || rec.lower_unbounded === "true";
  }
  if (rec.upper_unbounded !== void 0) {
    interval.upper_unbounded = rec.upper_unbounded === true || rec.upper_unbounded === "true";
  }
  if (rec.lower_included !== void 0) {
    interval.lower_included = rec.lower_included === true || rec.lower_included === "true";
  }
  if (rec.upper_included !== void 0) {
    interval.upper_included = rec.upper_included === true || rec.upper_included === "true";
  }
  if (interval.lower === void 0 && interval.upper === void 0 && interval.lower_unbounded === void 0 && interval.upper_unbounded === void 0) {
    return void 0;
  }
  return interval;
}
function optionalNumber(value) {
  if (value === void 0 || value === null || value === "")
    return void 0;
  const n = Number(value);
  return Number.isFinite(n) ? n : void 0;
}
function parseQuantityAssumedValue(node) {
  if (!node || typeof node !== "object")
    return void 0;
  const rec = node;
  const magnitude = optionalNumber(rec.magnitude);
  const precision = optionalNumber(rec.precision);
  const units = textValue(rec.units) ?? (typeof rec.units === "string" ? rec.units : void 0);
  if (magnitude === void 0 && precision === void 0 && units === void 0) {
    return void 0;
  }
  return { magnitude, units, precision };
}
function parseCQuantity(n) {
  const q = new C_QUANTITY();
  applyOccurrence(q, n);
  q.rm_type_name = "DV_QUANTITY";
  const prop = n.property;
  if (prop) {
    q.property = textValue(prop.code_string) ?? textValue(prop);
    const tid = terminologyIdValue(prop.terminology_id ?? prop.terminologyId);
    if (tid) {
      q.property_terminology_id = tid;
    }
  }
  const items = asArray(n.list).map((entry) => {
    const item = new C_QUANTITY_ITEM();
    const rec = entry;
    const units = textValue(rec.units) ?? (typeof rec.units === "string" ? rec.units : void 0) ?? (typeof entry === "string" ? entry : void 0);
    if (units !== void 0)
      item.units = String(units);
    const magnitude = parseNumericInterval(rec.magnitude);
    if (magnitude)
      item.magnitude = magnitude;
    const precision = parseNumericInterval(rec.precision);
    if (precision)
      item.precision = precision;
    return item;
  });
  if (items.length)
    q.list = items;
  const assumed = parseQuantityAssumedValue(n.assumed_value);
  if (assumed) {
    q.assumed_value = assumed;
  }
  return q;
}
function collectLocalTermDefinitions(n) {
  const bag = {};
  for (const td of asArray(n.term_definitions)) {
    const rec = td;
    const code = String(rec["@_code"] ?? rec.code ?? "");
    if (!code)
      continue;
    const items = asArray(rec.items);
    const entry = {};
    for (const it of items) {
      const item = it;
      const id = String(item["@_id"] ?? item.id ?? "");
      const val = textValue(item);
      if (!val)
        continue;
      if (id === "text")
        entry.text = val;
      if (id === "description")
        entry.description = val;
    }
    if (entry.text || entry.description)
      bag[code] = entry;
  }
  return bag;
}
function collectTermDefinitions(node, bag) {
  if (!node || typeof node !== "object")
    return;
  const n = node;
  const local = collectLocalTermDefinitions(n);
  if (Object.keys(local).length) {
    if (!bag.en)
      bag.en = {};
    Object.assign(bag.en, local);
  }
  for (const child of asArray(n.children))
    collectTermDefinitions(child, bag);
  for (const attr of asArray(n.attributes)) {
    for (const c of asArray(attr.children)) {
      collectTermDefinitions(c, bag);
    }
  }
}

// generation/opt_l10n.ts
var OPT_ANNOTATION_LANG = "_";
function ensureOptAnnotations(opt, language = OPT_ANNOTATION_LANG) {
  let ann = opt.annotations;
  if (!ann) {
    ann = new RESOURCE_ANNOTATIONS();
    opt.annotations = ann;
  }
  const bag = ann;
  bag.documentation ??= {};
  bag.documentation[language] ??= {};
  return bag.documentation;
}
function setOptPathAnnotationItems(opt, path, items, language = OPT_ANNOTATION_LANG) {
  if (!Object.keys(items).length)
    return;
  const doc = ensureOptAnnotations(opt, language);
  doc[language] ??= {};
  doc[language][path] = { ...doc[language][path] ?? {}, ...items };
}

// generation/opt_view.ts
var OPT_VIEW_CONSTRAINTS = Symbol.for("ehrtslib.optViewConstraints");
function parseOptViewConstraints(root) {
  const out = [];
  const view = root.view;
  if (!view || typeof view !== "object")
    return out;
  const viewRec = view;
  for (const raw of asArray(viewRec.constraints)) {
    if (!raw || typeof raw !== "object")
      continue;
    const rec = raw;
    const path = String(rec["@_path"] ?? rec.path ?? "").trim();
    if (!path)
      continue;
    const entry = { path };
    for (const it of asArray(rec.items)) {
      if (!it || typeof it !== "object")
        continue;
      const item = it;
      const id = String(item["@_id"] ?? item.id ?? "").trim();
      const rawVal = item.value ?? textValue(item);
      if (!id || rawVal === void 0 || rawVal === null)
        continue;
      const val = typeof rawVal === "boolean" ? rawVal ? "true" : "false" : String(rawVal).trim();
      if (id === "pass_through") {
        entry.passThrough = val === "true" || val === "1";
      } else if (id === "VisibleInView") {
        entry.visibleInView = val;
      }
    }
    if (entry.passThrough !== void 0 || entry.visibleInView !== void 0) {
      out.push(entry);
    }
  }
  return out;
}
function attachOptViewConstraints(opt, root) {
  const list = parseOptViewConstraints(root);
  opt[OPT_VIEW_CONSTRAINTS] = list;
  return list;
}

// parser/legacy/opt_xml_parser.ts
function setArchetypeId(target, id) {
  const aid = new ARCHETYPE_ID();
  aid.value = id;
  target.archetype_id = aid;
}
function isOptXml(source) {
  const t = source.trimStart();
  if (!t.startsWith("<?xml") && !t.startsWith("<"))
    return false;
  if (t.includes("openEHR/v1/Template"))
    return false;
  return /<template[\s>]/i.test(t) && (t.includes("schemas.openehr.org/v1") || t.includes("C_ARCHETYPE_ROOT") || t.includes("C_COMPLEX_OBJECT") || t.includes("template_id"));
}
function parseOptXml(source) {
  const warnings = [];
  const root = parseLegacyTemplateXml(source);
  const opt = new OPERATIONAL_TEMPLATE();
  opt.adl_version = "1.4";
  opt.rm_release = "1.0.4";
  const templateId = textValue(root.template_id);
  if (templateId)
    setArchetypeId(opt, templateId);
  const langCode = textValue(
    root.language?.code_string ?? root.language
  );
  if (langCode) {
    opt.original_language = langCode;
  }
  const defNode = root.definition;
  if (!defNode || typeof defNode !== "object") {
    throw new Error("OPT missing <definition>");
  }
  const definition = parseCObject(defNode);
  if (!(definition instanceof C_COMPLEX_OBJECT)) {
    throw new Error("OPT definition root must be C_COMPLEX_OBJECT");
  }
  const defRec = defNode;
  const archId = textValue(defRec.archetype_id);
  if (archId && !opt.archetype_id?.value)
    setArchetypeId(opt, archId);
  opt.definition = definition;
  const termBag = {};
  collectTermDefinitions(defNode, termBag);
  const origLang = langCode || "en";
  if (origLang !== "en" && termBag.en) {
    termBag[origLang] = termBag.en;
    delete termBag.en;
  }
  const componentTerms = parseComponentOntologies(root, archId);
  if (Object.keys(componentTerms).length) {
    opt.archetype_term_definitions = componentTerms;
    const rootTables = archId ? componentTerms[archId] : void 0;
    for (const [lang, bag] of Object.entries(rootTables ?? {})) {
      termBag[lang] = { ...bag, ...termBag[lang] ?? {} };
    }
  }
  if (Object.keys(termBag).length) {
    const ontology = new ARCHETYPE_ONTOLOGY();
    ontology.term_definitions = termBag;
    ontology.term_bindings = {};
    ontology.constraint_bindings = {};
    ontology.value_sets = {};
    opt.ontology = ontology;
  }
  applyOperationalTemplateTermScopes(opt, origLang);
  parseOptAnnotations(root, opt);
  attachOptViewConstraints(opt, root);
  if (root.concept) {
    warnings.push(
      "OPT concept metadata preserved in description only (not full round-trip)."
    );
  }
  return { operationalTemplate: opt, warnings };
}
function parseOptAnnotations(root, opt) {
  for (const raw of asArray(root.annotations)) {
    if (!raw || typeof raw !== "object")
      continue;
    const rec = raw;
    const path = String(rec["@_path"] ?? rec.path ?? "").trim();
    if (!path)
      continue;
    const items = {};
    for (const it of asArray(rec.items)) {
      if (!it || typeof it !== "object")
        continue;
      const item = it;
      const id = String(item["@_id"] ?? item.id ?? "").trim();
      if (!id)
        continue;
      const rawVal = item.value ?? textValue(item);
      const val = rawVal === void 0 || rawVal === null ? "" : typeof rawVal === "boolean" ? rawVal ? "true" : "false" : String(rawVal).trim();
      items[id] = val;
    }
    setOptPathAnnotationItems(opt, path, items);
  }
}
function parseComponentOntologies(root, rootArchetypeId) {
  const out = {};
  const blocks = [
    ...asArray(root.ontology).map((raw) => ({
      raw,
      fallbackId: rootArchetypeId
    })),
    ...asArray(root.component_ontologies).map((raw) => ({ raw })),
    ...asArray(root.component_terminologies).map((raw) => ({ raw }))
  ];
  for (const { raw, fallbackId } of blocks) {
    if (!raw || typeof raw !== "object")
      continue;
    const rec = raw;
    const archId = String(rec["@_archetype_id"] ?? "").trim() || fallbackId || "";
    if (!archId)
      continue;
    for (const td of asArray(rec.term_definitions)) {
      const t = td;
      const lang = String(t["@_language"] ?? "").trim();
      if (!lang)
        continue;
      const bag = {};
      for (const it of asArray(t.items)) {
        const item = it;
        const code = String(item["@_code"] ?? "").trim();
        if (!code)
          continue;
        const entry = {};
        for (const sub of asArray(item.items)) {
          const si = sub;
          const id = String(si["@_id"] ?? "");
          const val = textValue(si);
          if (id === "text" && val)
            entry.text = val;
          if (id === "description" && val)
            entry.description = val;
        }
        if (entry.text || entry.description)
          bag[code] = entry;
      }
      out[archId] ??= {};
      out[archId][lang] = { ...out[archId][lang] ?? {}, ...bag };
    }
  }
  return out;
}

// parser/legacy/oet_xml_parser.ts
function isOetXml(source) {
  const t = source.trimStart();
  return (t.startsWith("<?xml") || t.startsWith("<")) && /<template[\s>]/i.test(t) && t.includes("openEHR/v1/Template");
}
function parseOetXmlDocument(xml) {
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    removeNSPrefix: true,
    parseTagValue: true,
    trimValues: true,
    isArray: (_n, jpath) => {
      const p = jpath;
      return p.endsWith(".Rule") || p.endsWith(".Items") || p.endsWith(".item") || p.endsWith(".includedValues");
    }
  });
  const doc = parser.parse(xml);
  const root = doc.template;
  if (!root || typeof root !== "object")
    throw new Error("Expected OET <template> root");
  return root;
}
function parseRule(node) {
  const rule = { path: String(node["@_path"] ?? node.path ?? "") };
  if (node["@_max"] !== void 0)
    rule.max = Number(node["@_max"]);
  if (node["@_min"] !== void 0)
    rule.min = Number(node["@_min"]);
  const constraint = node.constraint;
  if (constraint) {
    rule.includedValues = asArray(constraint.includedValues).map(String);
  }
  return rule;
}
function parseItems(node) {
  const item = {
    path: String(node["@_path"] ?? ""),
    archetypeId: String(node["@_archetype_id"] ?? node.archetype_id ?? ""),
    rules: asArray(node.Rule).map((r) => parseRule(r)),
    items: [...asArray(node.Items), ...asArray(node.Item)].map((c) => parseItems(c))
  };
  if (node["@_max"] !== void 0)
    item.max = Number(node["@_max"]);
  if (node["@_min"] !== void 0)
    item.min = Number(node["@_min"]);
  item.type = String(node["@_type"] ?? "").replace(/^.*:/, "");
  return item;
}
function parseOetXml(source) {
  const warnings = [];
  const root = parseOetXmlDocument(source);
  const def = root.definition;
  const document2 = {
    id: textValue(root.id) ?? String(root.id ?? ""),
    name: String(root.name ?? ""),
    rules: [],
    items: []
  };
  if (def) {
    document2.definitionArchetypeId = String(def["@_archetype_id"] ?? def.archetype_id ?? "");
    document2.conceptName = String(def["@_concept_name"] ?? def.concept_name ?? "");
    document2.definitionName = String(def["@_name"] ?? def.name ?? "");
    document2.rules = asArray(def.Rule).map((r) => parseRule(r));
    document2.items = [...asArray(def.Content), ...asArray(def.Items)].map((i) => parseItems(i));
  }
  const template = new TEMPLATE();
  if (document2.definitionArchetypeId) {
    const aid = new ARCHETYPE_ID();
    aid.value = document2.definitionArchetypeId;
    template.archetype_id = aid;
  }
  if (!document2.definitionArchetypeId) {
    warnings.push("OET missing definition archetype_id");
  } else {
    warnings.push(
      "OET parsed as constraint document; compile to operational AOM with ArchetypeRepository + flattening."
    );
  }
  return { document: document2, template, warnings };
}

// parser/legacy/json_aom_util.ts
function jsonType(node) {
  const t = node["@type"] ?? node["@_type"] ?? "";
  return String(t).replace(/^.*:/, "");
}
function normalizeJsonNode(node) {
  const out = { ...node };
  if (out["@type"] && !out["@_type"])
    out["@_type"] = out["@type"];
  return out;
}
function parseArchetypeIdField(node) {
  if (!node)
    return void 0;
  if (typeof node === "string") {
    const id = new ARCHETYPE_ID();
    id.value = node;
    return id;
  }
  if (typeof node === "object") {
    const rec = node;
    const v = textValue(rec.value) ?? textValue(rec);
    if (v) {
      const id = new ARCHETYPE_ID();
      id.value = v;
      return id;
    }
  }
  return void 0;
}
function parseCodePhrase(node) {
  if (!node || typeof node !== "object")
    return void 0;
  const n = node;
  const cp = new CODE_PHRASE();
  if (n.codeString !== void 0)
    cp.code_string = String(n.codeString);
  if (n.code_string !== void 0)
    cp.code_string = String(n.code_string);
  const tid = n.terminologyId ?? n.terminology_id;
  if (tid && typeof tid === "object") {
    const t = tid;
    const termId = new TERMINOLOGY_ID();
    termId.value = textValue(t.value) ?? String(t.value ?? "");
    cp.terminology_id = termId;
  }
  return cp;
}

// parser/legacy/template_json_normalize.ts
var PROPERTY_ALIASES = {
  rmTypeName: "rm_type_name",
  rmAttributeName: "rm_attribute_name",
  nodeId: "node_id",
  parentArchetypeId: "parent_archetype_id",
  archetypeRef: "archetype_ref",
  referenceType: "reference_type",
  adlVersion: "adl_version",
  templateId: "template_id",
  termDefinitions: "term_definitions",
  conceptCode: "concept_code",
  originalLanguage: "original_language",
  templateOverlays: "template_overlays",
  defaultValue: "default_value",
  buildUid: "build_uid",
  rmName: "rm_name",
  rmRelease: "rm_release",
  otherMetaData: "other_meta_data",
  attributeTuples: "attribute_tuples",
  codeString: "code_string",
  terminologyId: "terminology_id",
  lowerIncluded: "lower_included",
  upperIncluded: "upper_included",
  lowerUnbounded: "lower_unbounded",
  upperUnbounded: "upper_unbounded",
  trueValid: "true_valid",
  falseValid: "false_valid",
  isOrdered: "is_ordered",
  isUnique: "is_unique",
  patternedConstraint: "pattern_constraint",
  patternConstraint: "pattern_constraint"
};
function normalizeBetterTemplateJson(root) {
  return normalizeNode(root);
}
function normalizeNode(value) {
  if (value === null || value === void 0)
    return value;
  if (Array.isArray(value))
    return value.map(normalizeNode);
  if (typeof value !== "object")
    return value;
  const rec = value;
  const typeRaw = String(rec["@type"] ?? rec["@_type"] ?? rec._type ?? "");
  const type = typeRaw.replace(/^.*:/, "");
  if (type === "BINARY_OPERATOR") {
    return normalizeBinaryOperator(rec);
  }
  const out = {};
  for (const [key, raw] of Object.entries(rec)) {
    let normKey = PROPERTY_ALIASES[key] ?? key;
    let normVal = normalizeNode(raw);
    if (key === "@type") {
      out["@type"] = raw;
      out["@_type"] = raw;
      continue;
    }
    if (key === "_type") {
      out["_type"] = raw;
      if (!out["@_type"])
        out["@_type"] = raw;
      continue;
    }
    if (normKey === "lifecycle_state" && normVal && typeof normVal === "object") {
      const ls = normVal;
      normVal = ls.code_string ?? ls.codeString ?? ls.value ?? normVal;
    }
    if (normKey === "terminology_id" && normVal && typeof normVal === "object") {
      const tid = normVal;
      normVal = tid.value ?? tid;
    }
    if (normKey === "constraint" && Array.isArray(normVal)) {
      normVal = normalizeConstraintArray(normVal, type);
    }
    out[normKey] = normVal;
  }
  return out;
}
function normalizeConstraintArray(items, parentType) {
  if (parentType === "C_INTEGER" || parentType === "C_REAL") {
    const intervals = items.map((item) => {
      if (item && typeof item === "object") {
        const iv = item;
        if (String(iv["@type"] ?? iv["@_type"] ?? iv._type ?? "").includes(
          "Interval"
        )) {
          return normalizeIntervalObject(iv);
        }
        return normalizeIntervalObject(iv);
      }
      return item;
    });
    return intervals.length === 1 ? intervals[0] : { interval: intervals[0] };
  }
  return items.map(normalizeNode);
}
function normalizeIntervalObject(iv) {
  return {
    lower: iv.lower,
    upper: iv.upper,
    lower_included: iv.lower_included ?? iv.lowerIncluded,
    upper_included: iv.upper_included ?? iv.upperIncluded,
    lower_unbounded: iv.lower_unbounded ?? iv.lowerUnbounded,
    upper_unbounded: iv.upper_unbounded ?? iv.upperUnbounded
  };
}
function normalizeBinaryOperator(rec) {
  const out = {
    ...rec,
    "@type": "EXPR_BINARY_OPERATOR",
    "@_type": "EXPR_BINARY_OPERATOR"
  };
  const op = rec.operator ?? rec.operator_def;
  if (typeof op === "string") {
    out.operator_def = {
      "@type": "OPERATOR_DEF_BUILTIN",
      "@_type": "OPERATOR_DEF_BUILTIN",
      identifier: op
    };
    delete out.operator;
  } else if (op && typeof op === "object") {
    out.operator_def = normalizeNode(op);
  }
  for (const [k, v] of Object.entries(rec)) {
    if (k === "operator" || k === "@type" || k === "@_type")
      continue;
    const nk = PROPERTY_ALIASES[k] ?? k;
    out[nk] = normalizeNode(v);
  }
  return out;
}
function collectBetterJsonLintWarnings(raw) {
  const warnings = [];
  walkLint(raw, "", warnings);
  return warnings;
}
function walkLint(node, path, warnings) {
  if (!node || typeof node !== "object")
    return;
  if (Array.isArray(node)) {
    node.forEach((c, i) => walkLint(c, `${path}[${i}]`, warnings));
    return;
  }
  const rec = node;
  for (const key of ["rmTypeName", "rmAttributeName", "nodeId"]) {
    if (key in rec) {
      warnings.push(`${path}: unmapped Better field "${key}" (normaliser gap)`);
    }
  }
  for (const [k, v] of Object.entries(rec)) {
    if (k === "@type" || k === "@_type")
      continue;
    walkLint(v, path ? `${path}.${k}` : k, warnings);
  }
}

// parser/legacy/template_json_parser.ts
function isTemplateJson(source) {
  const t = source.trimStart();
  if (!t.startsWith("{"))
    return false;
  try {
    const obj = JSON.parse(t);
    const type = jsonType(obj);
    return type === "TEMPLATE" || type === "OPERATIONAL_TEMPLATE";
  } catch {
    return false;
  }
}
function parseTemplateJson(source) {
  const warnings = [];
  const raw = JSON.parse(source);
  const root = normalizeBetterTemplateJson(raw);
  warnings.push(...collectBetterJsonLintWarnings(raw));
  const type = jsonType(root);
  if (type === "OPERATIONAL_TEMPLATE") {
    warnings.push(
      "JSON operational template treated as template for flattening"
    );
  }
  const template = parseTemplateObject(root, warnings);
  const overlays = [];
  for (const raw2 of asArray(root.template_overlays ?? root.templateOverlays)) {
    if (!raw2 || typeof raw2 !== "object")
      continue;
    const rec = raw2;
    if (jsonType(rec) !== "TEMPLATE_OVERLAY") {
      warnings.push(
        `Skipped non-overlay in templateOverlays: ${jsonType(rec)}`
      );
      continue;
    }
    overlays.push(parseTemplateOverlay(rec, warnings));
  }
  return { template, overlays, warnings };
}
function parseTemplateObject(root, warnings) {
  const template = new TEMPLATE();
  applyAuthoredArchetypeFields(template, root, warnings);
  const tplId = root.template_id ?? root.templateId;
  if (tplId !== void 0) {
    template.template_id = String(tplId);
  }
  return template;
}
function parseTemplateOverlay(root, warnings) {
  const overlay = new TEMPLATE_OVERLAY();
  applyAuthoredArchetypeFields(overlay, root, warnings);
  return overlay;
}
function applyAuthoredArchetypeFields(target, root, warnings) {
  if (root.uid !== void 0) {
    const uid = new HIER_OBJECT_ID();
    uid.value = String(root.uid);
    target.uid = uid;
  }
  target.archetype_id = parseArchetypeIdField(
    root.archetypeId ?? root.archetype_id
  );
  target.parent_archetype_id = parseArchetypeIdField(
    root.parentArchetypeId ?? root.parent_archetype_id
  );
  if (root.adlVersion !== void 0) {
    target.adl_version = String(root.adlVersion);
  }
  if (root.adl_version !== void 0) {
    target.adl_version = String(root.adl_version);
  }
  if (root.description && typeof root.description === "object") {
    target.description = root.description;
  }
  if (root.translations !== void 0) {
    target.translations = root.translations;
  }
  const annotations = root.annotations;
  if (annotations && typeof annotations === "object") {
    applyAnnotationsOdin(target, annotations);
  }
  const def = root.definition;
  if (def && typeof def === "object") {
    target.definition = parseCObject(
      normalizeJsonNode(def)
    );
  }
  const term = root.terminology;
  if (term && typeof term === "object") {
    target.ontology = parseJsonOntology(
      term,
      warnings
    );
  }
  const originalLanguage = root.originalLanguage ?? root.original_language;
  if (originalLanguage && typeof originalLanguage === "object") {
    const lang = parseCodePhrase(originalLanguage);
    if (lang) {
      if (lang.code_string)
        target.original_language = lang.code_string;
      if (target.ontology)
        target.ontology.original_language = lang;
    }
  }
}
function parseJsonOntology(node, _warnings) {
  const shell = new ARCHETYPE();
  const termDefs = node.termDefinitions ?? node.term_definitions;
  if (termDefs && typeof termDefs === "object") {
    applyTerminologyOdin(shell, { term_definitions: termDefs });
  }
  const onto = shell.ontology ?? new ARCHETYPE_ONTOLOGY();
  if (node.conceptCode !== void 0) {
    onto.concept_code = String(node.conceptCode);
  }
  return onto;
}

// parser/legacy/archetype_repository.ts
var ArchetypeRepository = class _ArchetypeRepository {
  byId = /* @__PURE__ */ new Map();
  templates = /* @__PURE__ */ new Map();
  operational = /* @__PURE__ */ new Map();
  warnings = [];
  loadedPaths = [];
  static async fromDirectory(rootDir) {
    const repo = new _ArchetypeRepository();
    await repo.loadDirectory(rootDir);
    return repo;
  }
  static fromEntries(entries) {
    const repo = new _ArchetypeRepository();
    for (const { path, content } of entries) {
      repo.loadFile(path, content);
    }
    return repo;
  }
  getWarnings() {
    return [...this.warnings];
  }
  listLoadedPaths() {
    return [...this.loadedPaths];
  }
  /**
   * One id per loaded template. Alias keys (`template_id`, basename,
   * version-stripped id) point at the same object and are not extra templates.
   */
  listTemplateIds() {
    const ids = [];
    for (const template of this.listTemplates()) {
      const id = template.archetype_id?.value ?? templateIdOf(template);
      if (id)
        ids.push(id);
    }
    return ids.sort();
  }
  /**
   * Each loaded template once. Alias keys (`template_id`, basename) are not
   * extra templates. Two Better templates that share an archetype id are both
   * returned.
   */
  listTemplates() {
    const seen = /* @__PURE__ */ new Set();
    const templates = [];
    for (const template of this.templates.values()) {
      if (seen.has(template))
        continue;
      seen.add(template);
      templates.push(template);
    }
    return templates;
  }
  listOperationalIds() {
    return [...this.operational.keys()].sort();
  }
  getTemplate(templateId) {
    return this.templates.get(templateId) ?? this.templates.get(templateId.replace(/\.v[\d.]+$/, ""));
  }
  getOperationalTemplate(id) {
    return this.operational.get(id) ?? this.operational.get(id.replace(/\.v[\d.]+$/, ""));
  }
  /** Flatten an ADL2 source template using archetypes in this repository. */
  flattenTemplate(template) {
    return flattenToOperationalTemplate(template, this);
  }
  resolve(archetypeId) {
    return this.get(archetypeId) ?? this.getTemplate(archetypeId);
  }
  async loadDirectory(rootDir) {
    for await (const entry of Deno.readDir(rootDir)) {
      const path = `${rootDir}/${entry.name}`;
      if (entry.isDirectory) {
        await this.loadDirectory(path);
        continue;
      }
      if (!/\.(adl|adls|adlt|opt|oet|t\.json|xml)$/i.test(entry.name))
        continue;
      try {
        const text = await Deno.readTextFile(path);
        this.loadFile(path, text);
      } catch (e) {
        this.warnings.push(`Failed ${path}: ${e.message}`);
      }
    }
  }
  loadFile(path, text) {
    this.loadedPaths.push(path);
    try {
      const trimmed = text.trim();
      if (!trimmed) {
        return { path, kind: "skipped", message: "empty file" };
      }
      if (trimmed.startsWith("{") && (isTemplateJson(trimmed) || /\.t\.json$/i.test(path))) {
        return this.ingestTemplateJson(path, trimmed);
      }
      if (trimmed.startsWith("<?xml") || trimmed.startsWith("<")) {
        if (isOetXml(trimmed)) {
          return {
            path,
            kind: "oet_xml",
            message: "OET XML (compiled at generation root)"
          };
        }
        if (isOptXml(trimmed)) {
          return {
            path,
            kind: "opt_xml",
            message: "OPT XML (parsed at generation root)"
          };
        }
        return { path, kind: "skipped", message: "unrecognized XML" };
      }
      const parsed = parseAdl(text, { convertAdl14: true });
      return this.ingestParseResult(path, parsed);
    } catch (e) {
      const message = e.message;
      this.warnings.push(`Failed ${path}: ${message}`);
      return { path, kind: "error", message };
    }
  }
  ingestTemplateJson(path, text) {
    const { template, overlays, warnings } = parseTemplateJson(text);
    for (const overlay of overlays) {
      this.add(overlay);
    }
    this.indexTemplate(template, path);
    for (const w of warnings) {
      this.warnings.push(`${path}: ${w}`);
    }
    const id = template.archetype_id?.value ?? templateIdOf(template) ?? path;
    return { path, kind: "template_json", archetypeId: id };
  }
  ingestParseResult(path, parsed) {
    if (parsed.kind === "archetype" && parsed.archetype) {
      this.add(parsed.archetype);
      const id = parsed.archetype.archetype_id?.value ?? path;
      return { path, kind: "archetype", archetypeId: id };
    }
    if (parsed.kind === "template" && parsed.template) {
      for (const overlay of parsed.overlays ?? [])
        this.add(overlay);
      this.indexTemplate(parsed.template, path);
      const id = parsed.template.archetype_id?.value ?? path;
      return { path, kind: "template", archetypeId: id };
    }
    if (parsed.kind === "operational_template" && parsed.operationalTemplate) {
      const id = parsed.operationalTemplate.archetype_id?.value ?? path;
      this.operational.set(id, parsed.operationalTemplate);
      const base = id.replace(/\.v[\d.]+$/, "");
      if (!this.operational.has(base)) {
        this.operational.set(base, parsed.operationalTemplate);
      }
      return { path, kind: "operational_template", archetypeId: id };
    }
    return {
      path,
      kind: "skipped",
      message: `unsupported kind: ${parsed.kind}`
    };
  }
  /**
   * Index a source template by archetype id, Better `template_id`, and the
   * file basename (`ChemoQ-fatigue.t.json` → `ChemoQ-fatigue`).
   */
  indexTemplate(template, path) {
    const id = template.archetype_id?.value ?? path;
    const keys = /* @__PURE__ */ new Set([id]);
    const templateId = templateIdOf(template);
    if (templateId)
      keys.add(templateId);
    const baseName = templateBasename(path);
    if (baseName)
      keys.add(baseName);
    for (const key of keys)
      this.rememberTemplate(key, template);
  }
  rememberTemplate(id, template) {
    this.templates.set(id, template);
    const base = id.replace(/\.v[\d.]+$/, "");
    if (base && !this.templates.has(base))
      this.templates.set(base, template);
  }
  add(archetype) {
    const id = archetype.archetype_id?.value;
    if (id)
      this.byId.set(id, archetype);
    const base = id?.replace(/\.v[\d.]+$/, "");
    if (base && !this.byId.has(base))
      this.byId.set(base, archetype);
  }
  get(archetypeId) {
    return this.byId.get(archetypeId) ?? this.byId.get(archetypeId.replace(/\.v[\d.]+$/, ""));
  }
  has(archetypeId) {
    return this.get(archetypeId) !== void 0;
  }
  listIds() {
    return [...this.byId.keys()].sort();
  }
  clear() {
    this.byId.clear();
    this.templates.clear();
    this.operational.clear();
    this.warnings = [];
    this.loadedPaths = [];
  }
};
function templateIdOf(template) {
  return readTemplateId(template);
}
function templateBasename(path) {
  const name = path.split(/[/\\]/).pop();
  if (!name)
    return void 0;
  const stem = name.replace(/\.t\.json$/i, "").replace(/\.adl[st]?$/i, "");
  return stem.length > 0 && stem !== name ? stem : void 0;
}

// am/util/aom_path_navigator.ts
function nodeIdsMatch(a, b) {
  if (!a || !b)
    return false;
  const norm = (s) => {
    const t = nodeIdToAtCode(s.trim());
    const short = /^at(\d{1,3})((?:\.\d+)*)$/i.exec(t);
    return short ? `at${short[1].padStart(4, "0")}${short[2]}` : t;
  };
  return norm(a) === norm(b);
}
function parsePathSegment(segment) {
  const m = /^([A-Za-z_][\w]*)(?:\[([^\]]+)\])?$/.exec(segment);
  if (!m)
    return {};
  return { attrName: m[1], nodeId: m[2] };
}
function splitArchetypePath(path) {
  const trimmed = path.trim();
  const normalized = trimmed.startsWith("/") ? trimmed.slice(1) : trimmed;
  if (!normalized)
    return [];
  const segments = [];
  let buf = "";
  let depth = 0;
  for (const c of normalized) {
    if (c === "[")
      depth++;
    else if (c === "]")
      depth--;
    if (c === "/" && depth === 0) {
      if (buf)
        segments.push(buf);
      buf = "";
    } else {
      buf += c;
    }
  }
  if (buf)
    segments.push(buf);
  return segments;
}
function findAttribute2(obj, name) {
  return obj.attributes?.find((a) => a.rm_attribute_name === name);
}
function findChildByNodeId(attr, nodeId) {
  const children = attr.children ?? [];
  if (!nodeId) {
    if (children.length === 1)
      return { child: children[0], index: 0 };
    return void 0;
  }
  for (let i = 0; i < children.length; i++) {
    if (nodeIdsMatch(children[i].node_id, nodeId)) {
      return { child: children[i], index: i };
    }
  }
  return void 0;
}
function resolveAomPath(root, path) {
  const segments = splitArchetypePath(path);
  if (segments.length === 0) {
    return { object: root };
  }
  let current = root;
  let parentObject;
  let parentAttribute;
  let childIndex;
  for (const seg of segments) {
    const { attrName, nodeId } = parsePathSegment(seg);
    if (!attrName)
      continue;
    if (!(current instanceof C_COMPLEX_OBJECT))
      return void 0;
    const attr = findAttribute2(current, attrName);
    if (!attr)
      return void 0;
    const found = findChildByNodeId(attr, nodeId);
    if (!found)
      return void 0;
    parentObject = current;
    parentAttribute = attr;
    childIndex = found.index;
    current = found.child;
  }
  return {
    object: current,
    parentObject,
    parentAttribute,
    childIndex
  };
}
function replaceAtAomPath(root, path, replacement) {
  const match = resolveAomPath(root, path);
  if (!match?.parentAttribute || match.childIndex === void 0)
    return false;
  const children = match.parentAttribute.children;
  if (!children)
    return false;
  children[match.childIndex] = replacement;
  return true;
}

// parser/legacy/oet_compiler.ts
function multiplicityFromMaxMin(max, min) {
  const m = new Multiplicity_interval();
  m.lower = min ?? 0;
  m.upper = max ?? 1;
  m.lower_included = true;
  m.upper_included = true;
  m.lower_unbounded = false;
  m.upper_unbounded = max === void 0 || max < 0;
  if (max === 0) {
    m.upper = 0;
    m.lower = 0;
  }
  return m;
}
function joinArchetypePaths(base, relative) {
  const b = base.trim().replace(/\/+$/, "");
  const r = relative.trim();
  if (!r)
    return b;
  if (r.startsWith("/"))
    return r;
  return `${b}/${r}`;
}
function applyRule(root, rule, warnings, pathPrefix = "") {
  const fullPath = joinArchetypePaths(pathPrefix, rule.path);
  if (!fullPath)
    return;
  const match = resolveAomPath(root, fullPath);
  if (!match) {
    warnings.push(`OET rule path not found: ${fullPath}`);
    return;
  }
  const obj = match.object;
  if (rule.max !== void 0 || rule.min !== void 0) {
    obj.occurrences = multiplicityFromMaxMin(rule.max, rule.min);
  }
  if (rule.includedValues?.length) {
    if (obj instanceof C_STRING) {
      obj.list = [...rule.includedValues];
    } else if (obj instanceof C_PRIMITIVE_OBJECT) {
      const str = new C_STRING();
      str.list = [...rule.includedValues];
      obj.item = str;
      obj.rm_type_name = "STRING";
    } else {
      warnings.push(
        `includedValues at ${fullPath} targets non-string constraint (${openEhrTypeName(obj) ?? "unknown"})`
      );
    }
  }
}
function applyItem(root, item, resolver, warnings, pathPrefix = "") {
  const itemPath = joinArchetypePaths(pathPrefix, item.path);
  if (itemPath && item.archetypeId) {
    const arch = resolver.resolve(item.archetypeId);
    if (!arch) {
      warnings.push(`OET item archetype not in repository: ${item.archetypeId}`);
    } else {
      const filler = new C_ARCHETYPE_ROOT();
      filler.archetype_ref = item.archetypeId;
      filler.rm_type_name = arch.definition?.rm_type_name ?? item.type ?? "COMPOSITION";
      if (item.max !== void 0 || item.min !== void 0) {
        filler.occurrences = multiplicityFromMaxMin(item.max, item.min);
      }
      if (!replaceAtAomPath(root, itemPath, filler)) {
        warnings.push(`OET item path not found: ${itemPath}`);
      }
    }
  }
  for (const rule of item.rules)
    applyRule(root, rule, warnings, itemPath);
  for (const child of item.items)
    applyItem(root, child, resolver, warnings, itemPath);
}
function compileOetToOperational(oet, options) {
  const warnings = [...oet.warnings];
  const doc = oet.document;
  const archetypeId = doc.definitionArchetypeId;
  if (!archetypeId) {
    throw new Error("OET missing definition archetype_id");
  }
  const resolver = {
    resolve: (id) => options.repository.get(id)
  };
  const base = options.repository.get(archetypeId);
  if (!base?.definition) {
    throw new Error(`Archetype not found in repository: ${archetypeId}`);
  }
  const template = new TEMPLATE();
  const aid = new ARCHETYPE_ID();
  aid.value = options.templateId ?? doc.name ?? doc.id ?? `${archetypeId}.template`;
  template.archetype_id = aid;
  template.original_language = base.original_language;
  template.concept = doc.conceptName ?? doc.definitionName;
  template.definition = cloneComplexObject(base.definition);
  for (const rule of doc.rules)
    applyRule(template.definition, rule, warnings, "");
  for (const item of doc.items)
    applyItem(template.definition, item, resolver, warnings, "");
  const operationalTemplate = flattenToOperationalTemplate(template, resolver);
  operationalTemplate.adl_version = adl2VersionFor(
    adl2CodingSystemOf(operationalTemplate) ?? "id-coded",
    "2.0"
  );
  operationalTemplate.is_generated = true;
  warnings.push(...options.repository.getWarnings());
  return { operationalTemplate, warnings };
}

// parser/legacy/parse_template_input.ts
function detectTemplateInputFormat(source) {
  const t = source.trim();
  if (!t)
    return "unknown";
  if (isTemplateJson(t))
    return "template_json";
  if (isOetXml(t))
    return "oet_xml";
  if (isOptXml(t))
    return "opt_xml";
  if (t.startsWith("operational_template") || t.startsWith("template") || t.startsWith("archetype")) {
    const v2 = detectAdlVersion(t);
    if (v2 === "1.4")
      return "adl14";
    if (v2 === "2.x")
      return "adl2";
  }
  if (t.startsWith("<?xml") || t.startsWith("<")) {
    if (isOptXml(t))
      return "opt_xml";
    if (isOetXml(t))
      return "oet_xml";
  }
  const v = detectAdlVersion(t);
  if (v === "1.4")
    return "adl14";
  if (v === "2.x")
    return "adl2";
  return "unknown";
}
function parseTemplateInput(source, options) {
  const format = detectTemplateInputFormat(source);
  const warnings = [];
  if (format === "opt_xml") {
    const { operationalTemplate, warnings: w } = parseOptXml(source);
    return {
      format,
      kind: "operational_template",
      operationalTemplate,
      warnings: [...w]
    };
  }
  if (format === "oet_xml") {
    const oet = parseOetXml(source);
    if (options?.archetypeRepository) {
      try {
        const compiled = compileOetToOperational(oet, {
          repository: options.archetypeRepository
        });
        return {
          format,
          kind: "operational_template",
          operationalTemplate: compiled.operationalTemplate,
          oet,
          warnings: compiled.warnings
        };
      } catch (e) {
        return {
          format,
          kind: "oet_document",
          template: oet.template,
          oet,
          warnings: [
            ...oet.warnings,
            `OET compile failed: ${e.message}`
          ]
        };
      }
    }
    return {
      format,
      kind: "oet_document",
      template: oet.template,
      oet,
      warnings: oet.warnings
    };
  }
  if (format === "template_json") {
    const { template, overlays, warnings: w } = parseTemplateJson(source);
    warnings.push(...w);
    if (options?.archetypeRepository) {
      for (const overlay of overlays) {
        options.archetypeRepository.add(overlay);
      }
      try {
        const operationalTemplate = flattenToOperationalTemplate(
          template,
          options.archetypeRepository
        );
        return {
          format,
          kind: "operational_template",
          operationalTemplate,
          template,
          warnings
        };
      } catch (e) {
        warnings.push(`Flatten failed: ${e.message}`);
      }
    }
    return {
      format,
      kind: "template",
      template,
      warnings
    };
  }
  if (format === "adl14" || format === "adl2" || format === "unknown") {
    const adl = parseAdl(source, { convertAdl14: true });
    warnings.push(...adl.warnings, ...adl.conversionWarnings);
    if (adl.kind === "operational_template" && adl.operationalTemplate) {
      return {
        format: adl.convertedFrom14 ? "adl14" : "adl2",
        kind: "operational_template",
        operationalTemplate: adl.operationalTemplate,
        adl,
        warnings
      };
    }
    if (adl.kind === "template" && adl.template) {
      if (options?.archetypeRepository) {
        const operationalTemplate = flattenToOperationalTemplate(
          adl.template,
          options.archetypeRepository
        );
        return {
          format: adl.convertedFrom14 ? "adl14" : "adl2",
          kind: "operational_template",
          operationalTemplate,
          template: adl.template,
          adl,
          warnings
        };
      }
      return {
        format: adl.convertedFrom14 ? "adl14" : "adl2",
        kind: "template",
        template: adl.template,
        adl,
        warnings
      };
    }
    throw new Error(
      `ADL input parsed as ${adl.kind}; expected template or operational_template`
    );
  }
  throw new Error(`Unsupported template input format: ${format}`);
}

// parser/template_workspace.ts
function canBeGenerationRoot(path, loadResult) {
  if (/\.(opt|oet)$/i.test(path))
    return true;
  const kind = loadResult?.kind;
  return kind === "template" || kind === "operational_template" || kind === "template_json" || kind === "oet_xml" || kind === "opt_xml";
}
var TemplateWorkspace = class _TemplateWorkspace {
  repository = new ArchetypeRepository();
  files = /* @__PURE__ */ new Map();
  /** File open in the editor (tab selection). */
  activePath;
  /** File used as template/OPT root for generation (radio selection). */
  generationRootPath;
  warnings = [];
  getWarnings() {
    return [...this.warnings, ...this.repository.getWarnings()];
  }
  listFiles() {
    return [...this.files.values()].sort((a, b) => a.path.localeCompare(b.path));
  }
  getFile(path) {
    return this.files.get(path);
  }
  getActivePath() {
    return this.activePath;
  }
  setActivePath(path) {
    this.activePath = path;
  }
  getGenerationRootPath() {
    return this.generationRootPath;
  }
  setGenerationRootPath(path) {
    this.generationRootPath = path;
  }
  /** Add or replace a file in the workspace (path is display key, e.g. filename). */
  addFile(path, content) {
    const normalized = path.replace(/\\/g, "/").replace(/^\/+/, "");
    const loadResult = this.repository.loadFile(normalized, content);
    this.files.set(normalized, { path: normalized, content, loadResult });
    if (!this.activePath)
      this.activePath = normalized;
    if (!this.generationRootPath && canBeGenerationRoot(normalized, loadResult)) {
      this.generationRootPath = normalized;
    }
    return loadResult;
  }
  /** Load many files (e.g. from ZIP extraction). */
  addFiles(entries) {
    const results = entries.map((e) => this.addFile(e.path, e.content));
    if (!this.generationRootPath) {
      const suggested = _TemplateWorkspace.suggestGenerationRoot(this.listFiles());
      if (suggested)
        this.generationRootPath = suggested;
    }
    return results;
  }
  /** Pick a sensible default generation root from loaded files. */
  static suggestGenerationRoot(files) {
    for (const f of files) {
      const k = f.loadResult?.kind;
      if (k === "template" || k === "operational_template" || k === "template_json" || k === "oet_xml" || k === "opt_xml") {
        return f.path;
      }
    }
    for (const f of files) {
      if (/\.(opt|oet|t\.json)$/i.test(f.path))
        return f.path;
    }
    return files[0]?.path;
  }
  clear() {
    this.files.clear();
    this.activePath = void 0;
    this.generationRootPath = void 0;
    this.warnings = [];
    this.repository.clear();
  }
  /**
   * Resolve an operational template from the workspace.
   * Prefers: explicit id → active file → sole template/OPT in set.
   */
  resolveOperational(options = {}) {
    const warnings = [];
    if (options.templateId) {
      const byId = this.resolveByTemplateId(options.templateId, warnings);
      if (byId)
        return byId;
    }
    const rootPath = options.generationRootPath ?? this.generationRootPath ?? this.activePath;
    if (rootPath) {
      const fromRoot = this.resolveFile(rootPath, warnings);
      if (fromRoot) {
        return { ...fromRoot, sourcePath: fromRoot.sourcePath ?? rootPath };
      }
    }
    const ops = this.repository.listOperationalIds();
    if (ops.length === 1) {
      const opt = this.repository.getOperationalTemplate(ops[0]);
      return {
        operationalTemplate: opt,
        sourceKind: "operational_template",
        warnings
      };
    }
    const templates = this.repository.listTemplateIds();
    if (templates.length === 1) {
      return {
        operationalTemplate: this.repository.flattenTemplate(
          this.repository.getTemplate(templates[0])
        ),
        sourceKind: "adl2_template",
        warnings
      };
    }
    throw new Error(
      `Cannot resolve operational template: ${ops.length} operational, ${templates.length} source templates. Select a generation root file (radio) or pass templateId.`
    );
  }
  resolveByTemplateId(id, warnings) {
    const opt = this.repository.getOperationalTemplate(id);
    if (opt) {
      return { operationalTemplate: opt, sourceKind: "operational_template", warnings };
    }
    const tmpl = this.repository.getTemplate(id);
    if (tmpl) {
      return {
        operationalTemplate: this.repository.flattenTemplate(tmpl),
        sourceKind: "adl2_template",
        warnings
      };
    }
    return void 0;
  }
  resolveFile(path, warnings) {
    const file = this.files.get(path);
    if (!file)
      return void 0;
    const trimmed = file.content.trim();
    if (!trimmed)
      return void 0;
    if (isOptXmlContent(trimmed)) {
      const { operationalTemplate, warnings: w } = parseOptXml(trimmed);
      warnings.push(...w);
      return {
        operationalTemplate,
        sourcePath: path,
        sourceKind: "opt_xml",
        warnings
      };
    }
    if (file.loadResult?.kind === "template_json" && file.loadResult.archetypeId) {
      const tmpl = this.repository.getTemplate(file.loadResult.archetypeId);
      if (tmpl) {
        return {
          operationalTemplate: flattenToOperationalTemplate(
            tmpl,
            this.repository
          ),
          sourcePath: path,
          sourceKind: "adl2_template",
          warnings
        };
      }
    }
    if (isOetXmlContent(trimmed)) {
      const oet = parseOetXml(trimmed);
      const compiled = compileOetToOperational(oet, { repository: this.repository });
      warnings.push(...compiled.warnings, ...oet.warnings);
      return {
        operationalTemplate: compiled.operationalTemplate,
        sourcePath: path,
        sourceKind: "oet_compiled",
        warnings
      };
    }
    const parsed = parseTemplateInput(trimmed, {
      archetypeRepository: this.repository
    });
    warnings.push(...parsed.warnings);
    if (parsed.operationalTemplate) {
      return {
        operationalTemplate: parsed.operationalTemplate,
        sourcePath: path,
        sourceKind: parsed.format === "adl14" ? "adl14_operational" : "operational_template",
        warnings
      };
    }
    if (parsed.kind === "template" && parsed.template) {
      return {
        operationalTemplate: flattenToOperationalTemplate(
          parsed.template,
          this.repository
        ),
        sourcePath: path,
        sourceKind: "adl2_template",
        warnings
      };
    }
    if (parsed.kind === "oet_document") {
      throw new Error(
        `OET at ${path} requires archetypes in the workspace. Base: ${parsed.oet?.document.definitionArchetypeId ?? "unknown"}`
      );
    }
    return void 0;
  }
};
function isOptXmlContent(text) {
  return /<template[\s>]/i.test(text) && text.includes("schemas.openehr.org/v1") && !text.includes("openEHR/v1/Template");
}
function isOetXmlContent(text) {
  return /openEHR\/v1\/Template/i.test(text);
}

// parser/clinical_model_paths.ts
var CLINICAL_MODEL_EXTENSIONS = /\.(adl|adls|opt|oet|t\.json|xml)$/i;
function isClinicalModelPath(path) {
  const lower = path.toLowerCase();
  if (lower.includes("__macosx"))
    return false;
  return CLINICAL_MODEL_EXTENSIONS.test(lower);
}
function normalizeClinicalModelPath(path) {
  return path.replace(/\\/g, "/").replace(/^\/+/, "");
}

// parser/github_repo_loader.ts
function parseGitHubRepoSpec(spec) {
  const trimmed = spec.trim();
  const urlMatch = trimmed.match(
    /github\.com\/([^/]+)\/([^/]+)(?:\/tree\/([^/?#]+))?/i
  );
  if (urlMatch) {
    return {
      owner: urlMatch[1],
      repo: urlMatch[2].replace(/\.git$/, ""),
      ref: urlMatch[3] ?? "master"
    };
  }
  let rest = trimmed;
  let pathPrefix;
  const colon = rest.indexOf(":");
  if (colon > 0 && !rest.includes("://")) {
    pathPrefix = rest.slice(colon + 1).replace(/^\/+/, "");
    rest = rest.slice(0, colon);
  }
  const at = rest.lastIndexOf("@");
  let ref;
  if (at > 0) {
    ref = rest.slice(at + 1);
    rest = rest.slice(0, at);
  }
  const [owner, repo] = rest.split("/");
  if (!owner || !repo) {
    throw new Error(
      `Invalid GitHub spec "${spec}". Use owner/repo@branch or a github.com URL.`
    );
  }
  return { owner, repo: repo.replace(/\.git$/, ""), ref, pathPrefix };
}
function githubApiHeaders(token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "ehrtslib-clinical-model-loader"
  };
  if (token)
    headers.Authorization = `Bearer ${token}`;
  return headers;
}
async function loadGitHubRepoTree(ref, options) {
  const fetchFn = options?.fetch ?? globalThis.fetch;
  const token = options?.githubToken ?? (typeof Deno !== "undefined" ? Deno.env.get("GITHUB_TOKEN") : void 0);
  const headers = githubApiHeaders(token);
  const branch = ref.ref ?? "master";
  const warnings = [];
  const prefix = ref.pathPrefix?.replace(/^\/+/, "").replace(/\/$/, "");
  const branchRes = await fetchFn(
    `https://api.github.com/repos/${ref.owner}/${ref.repo}/branches/${encodeURIComponent(branch)}`,
    { headers }
  );
  if (!branchRes.ok) {
    throw new Error(
      `GitHub branch ${ref.owner}/${ref.repo}@${branch}: ${branchRes.status} ${branchRes.statusText}`
    );
  }
  const branchJson = await branchRes.json();
  const treeSha = branchJson.commit?.sha;
  if (!treeSha)
    throw new Error("Could not resolve branch commit SHA");
  const treeRes = await fetchFn(
    `https://api.github.com/repos/${ref.owner}/${ref.repo}/git/trees/${treeSha}?recursive=1`,
    { headers }
  );
  if (!treeRes.ok) {
    throw new Error(
      `GitHub tree API: ${treeRes.status} ${treeRes.statusText}`
    );
  }
  const treeJson = await treeRes.json();
  const paths = [];
  for (const item of treeJson.tree ?? []) {
    if (item.type !== "blob" || !item.path)
      continue;
    if (!isClinicalModelPath(item.path))
      continue;
    if (prefix && !item.path.startsWith(prefix + "/") && item.path !== prefix) {
      continue;
    }
    paths.push(item.path);
  }
  paths.sort();
  const maxFiles = options?.maxFiles ?? 500;
  if (paths.length > maxFiles) {
    warnings.push(`Truncating to ${maxFiles} of ${paths.length} matching files`);
    paths.length = maxFiles;
  }
  const entries = [];
  let skipped = 0;
  for (const path of paths) {
    const url = `https://raw.githubusercontent.com/${ref.owner}/${ref.repo}/${branch}/${path}`;
    try {
      const res = await fetchFn(url);
      if (!res.ok) {
        warnings.push(`Failed ${path}: HTTP ${res.status}`);
        skipped++;
        continue;
      }
      entries.push({
        path: normalizeClinicalModelPath(path),
        content: await res.text()
      });
    } catch (e) {
      warnings.push(`Failed ${path}: ${e.message}`);
      skipped++;
    }
  }
  return {
    entries,
    warnings,
    ref: branch,
    fetched: entries.length,
    skipped
  };
}

// parser/template_json_dependencies.ts
function archetypeIdValue(node) {
  if (!node)
    return void 0;
  if (typeof node === "string")
    return node.trim() || void 0;
  if (typeof node === "object") {
    return textValue(node.value) ?? textValue(node);
  }
  return void 0;
}
function overlayRecords(root) {
  const out = [];
  for (const raw of asArray(root.templateOverlays ?? root.template_overlays)) {
    if (!raw || typeof raw !== "object")
      continue;
    const ov = raw;
    if (jsonType(ov) !== "TEMPLATE_OVERLAY")
      continue;
    out.push(ov);
  }
  return out;
}
function collectTemplateJsonOverlayIds(root) {
  const overlayIds = /* @__PURE__ */ new Set();
  for (const ov of overlayRecords(root)) {
    const id = archetypeIdValue(ov.archetypeId ?? ov.archetype_id);
    if (id)
      overlayIds.add(id);
  }
  return overlayIds;
}
function collectTemplateJsonExternalRefs(root) {
  const overlayIds = collectTemplateJsonOverlayIds(root);
  const external = /* @__PURE__ */ new Set();
  function considerRef(ref) {
    if (!ref)
      return;
    const trimmed = ref.trim();
    if (!trimmed || overlayIds.has(trimmed))
      return;
    external.add(trimmed);
  }
  function walk2(node) {
    if (!node || typeof node !== "object")
      return;
    if (Array.isArray(node)) {
      for (const item of node)
        walk2(item);
      return;
    }
    const rec = node;
    const type = jsonType(rec);
    if (type === "C_ARCHETYPE_ROOT") {
      considerRef(
        textValue(rec.archetypeRef) ?? textValue(rec.archetype_ref) ?? (typeof rec.archetypeRef === "string" ? rec.archetypeRef : void 0)
      );
    }
    for (const v of Object.values(rec))
      walk2(v);
  }
  considerRef(
    archetypeIdValue(root.parentArchetypeId ?? root.parent_archetype_id)
  );
  const overlays = overlayRecords(root);
  for (const ov of overlays) {
    considerRef(
      archetypeIdValue(ov.parentArchetypeId ?? ov.parent_archetype_id)
    );
    walk2(ov.definition);
  }
  walk2(root.definition);
  return [...external];
}
function collectTemplateJsonExternalRefsFromText(source) {
  const trimmed = source.trim();
  if (!trimmed.startsWith("{"))
    return [];
  try {
    const root = JSON.parse(trimmed);
    const type = jsonType(root);
    if (type !== "TEMPLATE" && type !== "OPERATIONAL_TEMPLATE")
      return [];
    return collectTemplateJsonExternalRefs(root);
  } catch {
    return [];
  }
}

// parser/github_template_closure.ts
function emit(options, event) {
  options?.onProgress?.(event);
}
function readOptionalGithubToken() {
  try {
    return typeof Deno !== "undefined" ? Deno.env.get("GITHUB_TOKEN") ?? void 0 : void 0;
  } catch {
    return void 0;
  }
}
function githubApiHeaders2(token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "ehrtslib-clinical-model-loader"
  };
  if (token)
    headers.Authorization = `Bearer ${token}`;
  return headers;
}
var CLINICAL_MODEL_URL_SUFFIX = /\.(t\.json|adl|adls|opt|oet)$/i;
function parseGitHubClinicalModelFileUrl(input) {
  const trimmed = input.trim();
  const raw = trimmed.match(
    /raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/i
  );
  if (raw) {
    return {
      owner: raw[1],
      repo: raw[2].replace(/\.git$/, ""),
      ref: decodeURIComponent(raw[3]),
      path: normalizeClinicalModelPath(decodeURIComponent(raw[4]))
    };
  }
  const blob = trimmed.match(
    /github\.com\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+?)(?:[?#].*)?$/i
  );
  if (blob) {
    return {
      owner: blob[1],
      repo: blob[2].replace(/\.git$/, ""),
      ref: decodeURIComponent(blob[3]),
      path: normalizeClinicalModelPath(decodeURIComponent(blob[4]))
    };
  }
  throw new Error(
    `Invalid GitHub clinical model URL. Paste a blob or raw link to a .t.json, .adl, or .adls file.`
  );
}
function buildClinicalModelPathIndex(paths) {
  const allPaths = [];
  const byBasenameLower = /* @__PURE__ */ new Map();
  const byArchetypeIdLower = /* @__PURE__ */ new Map();
  for (const raw of paths) {
    const path = normalizeClinicalModelPath(raw);
    if (!isClinicalModelPath(path))
      continue;
    allPaths.push(path);
    const base = path.split("/").pop() ?? path;
    const baseLower = base.toLowerCase();
    if (!byBasenameLower.has(baseLower))
      byBasenameLower.set(baseLower, path);
    const adlMatch = base.match(/^(openEHR-.+)\.adl$/i);
    if (adlMatch) {
      const idLower = adlMatch[1].toLowerCase();
      if (!byArchetypeIdLower.has(idLower)) {
        byArchetypeIdLower.set(idLower, path);
      }
    }
  }
  return { paths: allPaths, byBasenameLower, byArchetypeIdLower };
}
function isOpenEhrArchetypeId(ref) {
  return /^openEHR-/i.test(ref);
}
function templateBasenameForRef(ref) {
  if (/\.t\.json$/i.test(ref))
    return ref;
  return `${ref}.t.json`;
}
function resolveClinicalModelRef(ref, index, contextDir) {
  const trimmed = ref.trim();
  if (!trimmed)
    return void 0;
  if (!isOpenEhrArchetypeId(trimmed)) {
    const base = templateBasenameForRef(trimmed);
    const hit = index.byBasenameLower.get(base.toLowerCase());
    if (hit)
      return hit;
    const ctxPath = normalizeClinicalModelPath(`${contextDir}/${base}`);
    if (index.paths.includes(ctxPath))
      return ctxPath;
    const suffix2 = `/${base}`.toLowerCase();
    return index.paths.find((p) => p.toLowerCase().endsWith(suffix2));
  }
  const idLower = trimmed.toLowerCase();
  const direct = index.byArchetypeIdLower.get(idLower);
  if (direct)
    return direct;
  const adlName = `${trimmed}.adl`;
  const baseHit = index.byBasenameLower.get(adlName.toLowerCase());
  if (baseHit)
    return baseHit;
  const suffix = `/${adlName}`.toLowerCase();
  return index.paths.find((p) => p.toLowerCase().endsWith(suffix));
}
async function fetchGitHubTreePaths(fileRef, fetchFn, headers) {
  const branchRes = await fetchFn(
    `https://api.github.com/repos/${fileRef.owner}/${fileRef.repo}/branches/${encodeURIComponent(fileRef.ref)}`,
    { headers }
  );
  if (!branchRes.ok) {
    throw new Error(
      `GitHub branch ${fileRef.owner}/${fileRef.repo}@${fileRef.ref}: ${branchRes.status} ${branchRes.statusText}`
    );
  }
  const branchJson = await branchRes.json();
  const treeSha = branchJson.commit?.sha;
  if (!treeSha)
    throw new Error("Could not resolve branch commit SHA");
  const treeRes = await fetchFn(
    `https://api.github.com/repos/${fileRef.owner}/${fileRef.repo}/git/trees/${treeSha}?recursive=1`,
    { headers }
  );
  if (!treeRes.ok) {
    throw new Error(
      `GitHub tree API: ${treeRes.status} ${treeRes.statusText}`
    );
  }
  const treeJson = await treeRes.json();
  const paths = [];
  for (const item of treeJson.tree ?? []) {
    if (item.type === "blob" && item.path && isClinicalModelPath(item.path)) {
      paths.push(normalizeClinicalModelPath(item.path));
    }
  }
  return paths;
}
async function fetchRawFile(fileRef, path, fetchFn) {
  const url = `https://raw.githubusercontent.com/${fileRef.owner}/${fileRef.repo}/${fileRef.ref}/${path}`;
  const res = await fetchFn(url);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${path}`);
  }
  return await res.text();
}
function collectDependenciesFromContent(path, content) {
  const trimmed = content.trim();
  if (!trimmed)
    return [];
  if (trimmed.startsWith("{") && (isTemplateJson(trimmed) || /\.t\.json$/i.test(path))) {
    return collectTemplateJsonExternalRefsFromText(trimmed);
  }
  if (/\.(adl|adls)$/i.test(path) || trimmed.includes("archetype")) {
    try {
      const parsed = parseAdl(content, { convertAdl14: true });
      const arch = parsed.archetype ?? parsed.template ?? parsed.operationalTemplate;
      const parent = arch?.parent_archetype_id?.value;
      return parent ? [parent] : [];
    } catch {
      return [];
    }
  }
  return [];
}
async function loadGitHubClinicalModelClosure(fileUrl, options) {
  const fetchFn = options?.fetch ?? globalThis.fetch;
  const token = options?.githubToken ?? readOptionalGithubToken();
  const headers = githubApiHeaders2(token);
  const maxFiles = options?.maxFiles ?? 200;
  const warnings = [];
  emit(options, { phase: "parse-url", message: fileUrl });
  const fileRef = parseGitHubClinicalModelFileUrl(fileUrl);
  if (!CLINICAL_MODEL_URL_SUFFIX.test(fileRef.path)) {
    throw new Error(
      `Expected a clinical model file (.t.json, .adl, .adls), got: ${fileRef.path}`
    );
  }
  emit(options, {
    phase: "index-tree",
    message: `Indexing ${fileRef.owner}/${fileRef.repo}@${fileRef.ref}\u2026`
  });
  const treePaths = await fetchGitHubTreePaths(fileRef, fetchFn, headers);
  const index = buildClinicalModelPathIndex(treePaths);
  emit(options, {
    phase: "index-tree",
    message: `Indexed ${index.paths.length} clinical model files`
  });
  const contextDir = fileRef.path.includes("/") ? fileRef.path.replace(/\/[^/]+$/, "") : "";
  const entries = /* @__PURE__ */ new Map();
  const pendingRefs = /* @__PURE__ */ new Set();
  const queuedPaths = /* @__PURE__ */ new Set();
  const pathQueue = [fileRef.path];
  let skipped = 0;
  const enqueuePath = (path) => {
    const normalized = normalizeClinicalModelPath(path);
    if (entries.has(normalized) || queuedPaths.has(normalized))
      return;
    queuedPaths.add(normalized);
    pathQueue.push(normalized);
  };
  const enqueueRef = (ref) => {
    const trimmed = ref.trim();
    if (!trimmed || pendingRefs.has(trimmed))
      return;
    pendingRefs.add(trimmed);
    emit(options, { phase: "resolve", message: `Resolving ${trimmed}`, ref: trimmed });
    const resolved = resolveClinicalModelRef(trimmed, index, contextDir);
    if (!resolved) {
      warnings.push(`Unresolved reference: ${trimmed}`);
      emit(options, {
        phase: "resolve",
        message: `Unresolved: ${trimmed}`,
        ref: trimmed
      });
      return;
    }
    emit(options, {
      phase: "resolve",
      message: `${trimmed} \u2192 ${resolved}`,
      ref: trimmed,
      path: resolved
    });
    enqueuePath(resolved);
  };
  while (pathQueue.length > 0 && entries.size < maxFiles) {
    const path = pathQueue.shift();
    queuedPaths.delete(path);
    emit(options, { phase: "fetch", message: `Downloading ${path}`, path });
    try {
      const content = await fetchRawFile(fileRef, path, fetchFn);
      entries.set(path, { path, content });
      emit(options, { phase: "fetch", message: `Downloaded ${path}`, path });
      emit(options, { phase: "parse", message: `Parsing ${path}`, path });
      for (const ref of collectDependenciesFromContent(path, content)) {
        enqueueRef(ref);
      }
    } catch (e) {
      skipped++;
      const msg = `Failed ${path}: ${e.message}`;
      warnings.push(msg);
      emit(options, { phase: "fetch", message: msg, path });
    }
  }
  if (entries.size >= maxFiles) {
    warnings.push(`Stopped at maxFiles limit (${maxFiles})`);
  }
  if (!entries.has(fileRef.path)) {
    throw new Error(`Could not load root file: ${fileRef.path}`);
  }
  emit(options, {
    phase: "complete",
    message: `File set complete (${entries.size} files)`
  });
  return {
    rootPath: fileRef.path,
    source: fileRef,
    entries: [...entries.values()],
    warnings,
    fetched: entries.size,
    skipped
  };
}

// parser/odin_serializer.ts
function escapeString(s) {
  return `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}
function looksLikeTerminologyCode(s) {
  return /^[A-Za-z][A-Za-z0-9_.-]*::.+$/.test(s);
}
function codeStringOf(lang) {
  if (!lang)
    return void 0;
  if (typeof lang === "string")
    return lang || void 0;
  const code = lang.code_string;
  return typeof code === "string" && code ? code : void 0;
}
function terminologyIdOf(lang) {
  if (!lang)
    return void 0;
  if (typeof lang === "string")
    return "ISO_639-1";
  const id = lang.terminology_id;
  return typeof id === "string" && id ? id : void 0;
}
function formatCodePhrase(lang) {
  const code = codeStringOf(lang);
  if (!code)
    return void 0;
  const tid = terminologyIdOf(lang);
  return tid ? `[${tid}::${code}]` : `[${code}]`;
}
var SCHEMA_ATTR_KEYS = /* @__PURE__ */ new Set([
  "language",
  "author",
  "text",
  "description",
  "purpose",
  "use",
  "misuse",
  "keywords",
  "copyright",
  "id",
  "members",
  "lifecycle_state",
  "original_language",
  "translations",
  "original_author",
  "details",
  "other_details",
  "other_contributors",
  "licence",
  "license",
  "custodian_namespace",
  "custodian_organisation",
  "custodian_organization",
  "references",
  "ip_acknowledgements",
  "resource_package_uri",
  "conversion_details",
  "terminologies_available",
  "term_definitions",
  "term_bindings",
  "constraint_bindings",
  "value_sets",
  "items"
]);
function shouldQuoteOdinKey(key, _val, _obj) {
  if (key.startsWith("[") || key.includes("["))
    return true;
  if (SCHEMA_ATTR_KEYS.has(key))
    return false;
  return true;
}
function serializeOdinValue(value, indent, level, keyHint) {
  const pad = indent.repeat(level);
  if (value === null || value === void 0) {
    return "<>";
  }
  if (typeof value === "string") {
    if ((keyHint === "language" || keyHint === "lifecycle_state") && looksLikeTerminologyCode(value)) {
      return `<[${value}]>`;
    }
    return `<${escapeString(value)}>`;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return `<${String(value)}>`;
  }
  if (Array.isArray(value)) {
    const parts = value.map((v) => serializeOdinPrimitiveInline(v));
    return `<${parts.join(", ")}>`;
  }
  if (typeof value === "object" && value._type === "interval") {
    return "<|...|>";
  }
  const obj = value;
  let out = "<\n";
  for (const [key, val] of Object.entries(obj)) {
    const keyText = shouldQuoteOdinKey(key, val, obj) ? `[${escapeString(key)}]` : key;
    out += `${pad}${indent}${keyText} = ${serializeOdinValue(val, indent, level + 1, key).trimStart()}
`;
  }
  out += `${pad}>`;
  return out;
}
function serializeOdinPrimitiveInline(value) {
  if (typeof value === "string")
    return escapeString(value);
  return String(value);
}
function serializeLanguageSection(lang, indent, translations) {
  const phrase = formatCodePhrase(lang);
  if (!phrase && translations === void 0) {
    return "";
  }
  let out = "language\n";
  if (phrase) {
    out += `    original_language = <${phrase}>
`;
  }
  if (translations !== void 0) {
    out += `    translations = ${serializeOdinValue(translations, indent, 2)}
`;
  }
  return out + "\n";
}
function serializeDescriptionSection(desc, indent, extraOtherDetails) {
  if (!desc && !extraOtherDetails) {
    return "";
  }
  const bag = desc ?? {};
  let out = "description\n";
  if (bag.original_author !== void 0) {
    out += `    original_author = ${serializeOdinValue(bag.original_author, indent, 2)}
`;
  }
  if (bag.details !== void 0) {
    out += `    details = ${serializeOdinValue(bag.details, indent, 2)}
`;
  }
  const otherDetails = extraOtherDetails ? { ...bag.other_details, ...extraOtherDetails } : bag.other_details;
  if (otherDetails !== void 0) {
    out += `    other_details = ${serializeOdinValue(otherDetails, indent, 2)}
`;
  }
  const lifeCode = codeStringOf(desc?.lifecycle_state);
  if (lifeCode) {
    const lifeTid = terminologyIdOf(desc?.lifecycle_state);
    const life = lifeTid && !looksLikeTerminologyCode(lifeCode) ? `[${lifeTid}::${lifeCode}]` : looksLikeTerminologyCode(lifeCode) ? `[${lifeCode}]` : escapeString(lifeCode);
    out += `    lifecycle_state = <${life}>
`;
  }
  return out + "\n";
}
function serializeTerminologySection(ontology, indent) {
  const table = ontology?.term_definitions;
  if (!table || Object.keys(table).length === 0) {
    return "";
  }
  const keyed = {};
  for (const [lang, terms] of Object.entries(table)) {
    keyed[lang] = Object.fromEntries(
      Object.entries(terms).map(([code, t]) => [
        code,
        {
          text: t.text ?? "",
          ...t.description ? { description: t.description } : {}
        }
      ])
    );
  }
  return `terminology
    term_definitions = ${serializeOdinValue(keyed, indent, 2)}
`;
}
function serializeAnnotationsSection(documentation, indent) {
  if (!documentation || Object.keys(documentation).length === 0) {
    return "";
  }
  return `annotations
    documentation = ${serializeOdinValue(documentation, indent, 2).trimStart()}

`;
}
function serializeRmOverlaySection(rmVisibility, indent) {
  if (!rmVisibility || Object.keys(rmVisibility).length === 0) {
    return "";
  }
  return `rm_overlay
    rm_visibility = ${serializeOdinValue(rmVisibility, indent, 2).trimStart()}

`;
}

// parser/rules_serializer.ts
function serializeRulesSection(invariants, indent) {
  if (!invariants?.length)
    return "";
  let out = "rules\n";
  const bodyIndent = indent;
  for (const assertion of invariants) {
    const expr = assertion.string_expression?.trim();
    if (!expr)
      continue;
    if (assertion.tag) {
      out += `${bodyIndent}${assertion.tag}: ${expr}
`;
    } else {
      out += `${bodyIndent}${expr}
`;
    }
  }
  return out + "\n";
}

// generation/adl2_serializer.ts
function asTerminologyId(value) {
  if (typeof value === "string")
    return value;
  if (value && typeof value === "object" && "value" in value) {
    const inner = value.value;
    return typeof inner === "string" ? inner : void 0;
  }
  return void 0;
}
function scalarText(value) {
  if (value === void 0 || value === null || value === "")
    return void 0;
  if (typeof value === "number") {
    return Number.isFinite(value) ? String(value) : void 0;
  }
  if (typeof value === "string" || typeof value === "boolean") {
    return String(value);
  }
  if (typeof value === "object" && "value" in value) {
    return scalarText(value.value);
  }
  return void 0;
}
function formatInterval(interval) {
  if (!interval)
    return void 0;
  const lower = interval.lower_unbounded ? void 0 : scalarText(interval.lower);
  const upper = interval.upper_unbounded ? void 0 : scalarText(interval.upper);
  if (lower === void 0 && upper === void 0)
    return void 0;
  const lowerIncluded = interval.lower_included !== false;
  const upperIncluded = interval.upper_included !== false;
  if (lower !== void 0 && upper !== void 0) {
    if (lowerIncluded && upperIncluded)
      return `${lower}..${upper}`;
    if (lowerIncluded && !upperIncluded)
      return `${lower}..<${upper}`;
    if (!lowerIncluded && upperIncluded)
      return `>${lower}..${upper}`;
    return `>${lower}..<${upper}`;
  }
  if (lower !== void 0)
    return lowerIncluded ? `>=${lower}` : `>${lower}`;
  return upperIncluded ? `<=${upper}` : `<${upper}`;
}
function temporalPattern(value) {
  const rec = value;
  const pattern = rec.pattern ?? rec.pattern_constraint;
  return pattern?.trim() || void 0;
}
var ADL2Serializer = class {
  config;
  constructor(config) {
    this.config = {
      indent: "    ",
      includeComments: false,
      ...config
    };
  }
  /**
   * Serialize an archetype, a template (`template`, followed by its
   * `template_overlay` sections) or a single template overlay.
   */
  serialize(archetype) {
    if (archetype instanceof TEMPLATE_OVERLAY) {
      return this.serializeArtefact(archetype, "template_overlay");
    }
    if (!(archetype instanceof TEMPLATE)) {
      return this.serializeArtefact(archetype, "archetype");
    }
    let adl = this.serializeArtefact(archetype, "template");
    for (const overlay of archetype.overlays ?? []) {
      adl += `
${"-".repeat(61)}
` + this.serializeArtefact(overlay, "template_overlay");
    }
    return adl;
  }
  serializeArtefact(archetype, keyword) {
    const indent = this.config.indent || "    ";
    let adl = keyword;
    if (keyword !== "template_overlay" && (archetype.adl_version || archetype.rm_release)) {
      adl += " (";
      const meta2 = [];
      if (archetype.adl_version)
        meta2.push(`adl_version=${archetype.adl_version}`);
      if (archetype.rm_release)
        meta2.push(`rm_release=${archetype.rm_release}`);
      adl += meta2.join("; ") + ")";
    }
    adl += "\n";
    if (archetype.archetype_id?.value) {
      adl += `    ${archetype.archetype_id.value}

`;
    }
    const parentId = archetype.parent_archetype_id?.value;
    if (parentId) {
      adl += `specialize
    ${parentId}

`;
    }
    const translations = archetype.translations;
    adl += serializeLanguageSection(
      archetype.original_language,
      indent,
      translations
    );
    adl += serializeDescriptionSection(archetype.description, indent);
    adl += "definition\n";
    if (archetype.definition) {
      adl += this.serializeCObject(archetype.definition, 1);
    }
    adl += "\n";
    adl += serializeRulesSection(archetype.invariants, indent);
    const ontologyBag = archetype.ontology;
    adl += serializeTerminologySection(ontologyBag, indent);
    adl += serializeAnnotationsSection(
      getAnnotationsDocumentation(archetype),
      indent
    );
    adl += serializeRmOverlaySection(
      getRmOverlayVisibility(archetype),
      indent
    );
    return adl;
  }
  /**
   * Node id as written in cADL brackets. OPT2 overrides this to map ADL 1.4
   * at-codes onto ADL2 id-codes. Value-set at-/ac-codes are not passed here.
   */
  formatNodeId(nodeId) {
    if (nodeId === void 0 || nodeId === null)
      return "";
    return String(nodeId);
  }
  formatNodeBracket(nodeId) {
    const id = this.formatNodeId(nodeId);
    if (!id)
      return "";
    return `[${id}]`;
  }
  occurrencesClause(occurrences) {
    if (!occurrences)
      return "";
    const lower = scalarText(occurrences.lower) ?? "0";
    const upper = occurrences.upper === void 0 ? "*" : scalarText(occurrences.upper) ?? "*";
    return ` occurrences matches {${lower}..${upper}}`;
  }
  /** `TYPE[id]` plus optional occurrences, with the inline-label hook applied. */
  cObjectHead(rmType, node, level, keyword) {
    const indent = this.getIndent(level);
    const prefix = keyword ? `${keyword} ` : "";
    let line = `${indent}${prefix}${rmType}${this.formatNodeBracket(node.node_id)}`;
    line = this.decorateObjectLine(node, line);
    return line + this.occurrencesClause(node.occurrences);
  }
  serializeCObject(cObject, level) {
    if (cObject instanceof C_ARCHETYPE_ROOT) {
      return this.serializeArchetypeRoot(cObject, level);
    }
    if (cObject instanceof C_COMPLEX_OBJECT) {
      return this.serializeComplexObject(cObject, level);
    }
    if (cObject instanceof ARCHETYPE_SLOT) {
      return this.serializeSlot(cObject, level);
    }
    if (cObject instanceof C_QUANTITY) {
      return this.serializeQuantity(cObject, level);
    }
    if (cObject instanceof C_ORDINAL) {
      return this.serializeOrdinal(cObject, level);
    }
    if (cObject instanceof C_SCALE) {
      return this.serializeScale(cObject, level);
    }
    if (cObject instanceof C_CODED_TEXT) {
      return this.serializeCodedText(cObject, level);
    }
    if (cObject instanceof C_TERMINOLOGY_CODE) {
      return this.serializeTerminologyCode(cObject, level);
    }
    if (cObject instanceof C_PRIMITIVE_OBJECT) {
      return this.serializePrimitiveObject(cObject, level);
    }
    if (cObject instanceof C_PRIMITIVE) {
      return this.serializeBarePrimitive(cObject, level);
    }
    if (cObject instanceof C_COMPLEX_OBJECT_PROXY) {
      return this.serializeProxy(cObject, level);
    }
    const rm = cObject.rm_type_name;
    if (rm)
      return this.cObjectHead(rm, cObject, level) + "\n";
    return "";
  }
  /** `use_node TYPE[id] occurrences matches {..} /target/path` */
  serializeProxy(proxy, level) {
    const head = this.cObjectHead(proxy.rm_type_name ?? "", proxy, level, "use_node");
    return `${head} ${proxy.target_path ?? ""}
`;
  }
  serializeComplexObject(cObject, level) {
    const indent = this.getIndent(level);
    const line = this.cObjectHead(
      cObject.rm_type_name ?? "OBJECT",
      cObject,
      level
    );
    const attrs = cObject.attributes;
    const tuples = cObject.attribute_tuples ?? [];
    if (attrs && attrs.length > 0 || tuples.length > 0) {
      let adl = line + " matches {\n";
      for (const attr of attrs ?? []) {
        adl += this.serializeAttribute(attr, level + 1);
      }
      for (const tuple of tuples) {
        adl += this.serializeAttributeTuple(tuple, level + 1);
      }
      adl += `${indent}}
`;
      return adl;
    }
    return line + "\n";
  }
  serializeArchetypeRoot(root, level) {
    const indent = this.getIndent(level);
    const id = this.formatNodeId(root.node_id);
    const rawRef = root.archetype_ref;
    const ref = rawRef ? /^[A-Za-z0-9_.:-]+$/.test(rawRef) ? rawRef : `"${rawRef.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"` : void 0;
    const inside = id && ref ? `${id}, ${ref}` : id || ref || "";
    const bracket = inside ? `[${inside}]` : "";
    let line = `${indent}use_archetype ${root.rm_type_name}${bracket}`;
    line = this.decorateObjectLine(root, line);
    line += this.occurrencesClause(root.occurrences);
    const attrs = root.attributes;
    const tuples = root.attribute_tuples ?? [];
    if (attrs && attrs.length > 0 || tuples.length > 0) {
      let adl = line + " matches {\n";
      for (const attr of attrs ?? []) {
        adl += this.serializeAttribute(attr, level + 1);
      }
      for (const tuple of tuples) {
        adl += this.serializeAttributeTuple(tuple, level + 1);
      }
      adl += `${indent}}
`;
      return adl;
    }
    return line + "\n";
  }
  /** Hook for OPT2 inline term labels (`-- …`). */
  decorateObjectLine(_node, line) {
    return line;
  }
  serializeAttribute(cAttribute, level) {
    const indent = this.getIndent(level);
    let adl = `${indent}${cAttribute.rm_attribute_name}`;
    const existence = cAttribute.existence;
    if (existence) {
      const u = existence.upper ?? existence.lower;
      adl += ` existence matches {${existence.lower}..${u}}`;
    }
    if (cAttribute instanceof C_MULTIPLE_ATTRIBUTE && cAttribute.cardinality) {
      const card = cAttribute.cardinality;
      const interval = card.interval;
      if (interval) {
        const upperStr = interval.upper === void 0 ? "*" : String(interval.upper);
        let cardBody = `${interval.lower}..${upperStr}`;
        if (card.is_ordered === false)
          cardBody += "; unordered";
        else if (card.is_ordered === true)
          cardBody += "; ordered";
        adl += ` cardinality matches {${cardBody}}`;
      }
    }
    const children = cAttribute.children;
    if (children && children.length > 0) {
      const inline = children.length === 1 ? this.inlinePrimitiveMatch(children[0]) : void 0;
      if (inline) {
        adl += ` matches {${inline}}
`;
      } else {
        adl += " matches {\n";
        for (const child of children) {
          const order = child.sibling_order;
          if (order?.sibling_node_id) {
            const keyword = order.is_before ? "before" : "after";
            adl += `${this.getIndent(level + 1)}${keyword} [${order.sibling_node_id}]
`;
          }
          adl += this.serializeCObject(child, level + 1);
        }
        adl += `${indent}}
`;
      }
    } else {
      adl += "\n";
    }
    return adl;
  }
  serializeSlot(slot, level) {
    const indent = this.getIndent(level);
    let adl = this.cObjectHead(
      slot.rm_type_name ?? "CLUSTER",
      slot,
      level,
      "allow_archetype"
    );
    const includes = slot.includes;
    const excludes = slot.excludes;
    const includeLines = this.slotAssertionLines(includes, "include", level);
    const excludeLines = this.slotAssertionLines(excludes, "exclude", level);
    if (includeLines || excludeLines) {
      adl += " matches {\n";
      adl += includeLines;
      adl += excludeLines;
      adl += `${indent}}
`;
    } else {
      adl += "\n";
    }
    return adl;
  }
  slotAssertionLines(list, keyword, level) {
    if (!list?.length)
      return "";
    const patterns = list.map((c) => c.constraint?.pattern?.trim()).filter((p) => !!p);
    if (!patterns.length)
      return "";
    let adl = `${this.getIndent(level + 1)}${keyword}
`;
    for (const pattern of patterns) {
      adl += `${this.getIndent(level + 2)}archetype_id/value matches {/${pattern}/}
`;
    }
    return adl;
  }
  serializeQuantity(quantity, level) {
    const indent = this.getIndent(level);
    const tupleHost = quantity;
    const existingTuple = tupleHost.attribute_tuples?.find(
      (t) => tupleColumnNames(t).some(
        (c) => c === "units" || c === "magnitude" || c === "precision"
      )
    );
    if (existingTuple) {
      const head2 = this.cObjectHead(
        quantity.rm_type_name || "DV_QUANTITY",
        quantity,
        level
      );
      const lines2 = [];
      const inner2 = this.getIndent(level + 1);
      if (quantity.property) {
        const tid = quantity.property_terminology_id;
        const code = quantity.property;
        const coded = tid || /^(?:at|ac|id)\d/i.test(code);
        const body = coded ? this.formatTermCode(tid, code) : JSON.stringify(code);
        lines2.push(`${inner2}property matches {${body}}`);
      }
      lines2.push(this.serializeAttributeTuple(existingTuple, level + 1).trimEnd());
      if (!lines2.length)
        return head2 + "\n";
      return `${head2} matches {
${lines2.join("\n")}
${indent}}
`;
    }
    const items = (quantity.list ?? []).filter((item) => item);
    const head = this.cObjectHead(
      quantity.rm_type_name || "DV_QUANTITY",
      quantity,
      level
    );
    const lines = [];
    const inner = this.getIndent(level + 1);
    if (quantity.property) {
      const tid = quantity.property_terminology_id;
      const code = quantity.property;
      const coded = tid || /^(?:at|ac|id)\d/i.test(code);
      const body = coded ? this.formatTermCode(tid, code) : JSON.stringify(code);
      lines.push(`${inner}property matches {${body}}`);
    }
    if (items.length && this.quantityItemsShareRanges(items)) {
      const assumed = quantity.assumed_value ?? {};
      const suffix = (value) => value === void 0 ? "" : `; ${JSON.stringify(value)}`;
      const units = items.map((item) => item.units).filter(
        (u) => !!u
      );
      if (units.length) {
        lines.push(
          `${inner}units matches {${units.map((u) => JSON.stringify(u)).join(", ")}${suffix(assumed.units)}}`
        );
      }
      const magnitude = formatInterval(items[0].magnitude);
      if (magnitude) {
        lines.push(
          `${inner}magnitude matches {|${magnitude}|${suffix(assumed.magnitude)}}`
        );
      }
      const precision = formatInterval(items[0].precision);
      if (precision) {
        lines.push(
          `${inner}precision matches {|${precision}|${suffix(assumed.precision)}}`
        );
      }
    } else if (items.length) {
      lines.push(this.quantityTuple(items, level));
    }
    if (!lines.length)
      return head + "\n";
    return `${head} matches {
${lines.join("\n")}
${indent}}
`;
  }
  quantityItemsShareRanges(items) {
    const magnitudes = new Set(items.map(
      (item) => formatInterval(item.magnitude) ?? ""
    ));
    const precisions = new Set(items.map(
      (item) => formatInterval(item.precision) ?? ""
    ));
    return magnitudes.size <= 1 && precisions.size <= 1;
  }
  /** Co-varying units / magnitude / precision (ADL2 tuple constraint). */
  quantityTuple(items, level) {
    const columns = [];
    if (items.some((item) => item.units))
      columns.push("units");
    if (items.some((item) => formatInterval(item.magnitude))) {
      columns.push("magnitude");
    }
    if (items.some((item) => formatInterval(item.precision))) {
      columns.push("precision");
    }
    if (!columns.length)
      columns.push("units");
    const inner = this.getIndent(level + 1);
    const rowIndent = this.getIndent(level + 2);
    const rows = items.map((item) => {
      const cells = columns.map((column) => this.quantityTupleCell(column, item));
      return `${rowIndent}[${cells.join(", ")}]`;
    });
    return `${inner}[${columns.join(", ")}] matches {
${rows.join(",\n")}
${inner}}`;
  }
  quantityTupleCell(column, item) {
    if (column === "units") {
      return item.units ? `{${JSON.stringify(item.units)}}` : `{*}`;
    }
    const text = formatInterval(
      column === "magnitude" ? item.magnitude : item.precision
    );
    return text ? `{|${text}|}` : `{*}`;
  }
  serializeAttributeTuple(tuple, level) {
    const columns = tupleColumnNames(tuple);
    const inner = this.getIndent(level);
    const rowIndent = this.getIndent(level + 1);
    const rows = (tuple.tuples ?? []).map((row) => {
      const cells = (row.members ?? []).map(
        (member) => this.serializeTupleCell(member)
      );
      return `${rowIndent}[${cells.join(", ")}]`;
    });
    return `${inner}[${columns.join(", ")}] matches {
${rows.join(",\n")}
${inner}}
`;
  }
  serializeTupleCell(cell) {
    if (cell instanceof C_COMPLEX_OBJECT) {
      const body = this.serializeCObject(cell, 0).trim().replace(/\s+/g, " ");
      return `{${body}}`;
    }
    if (cell instanceof C_TERMINOLOGY_CODE) {
      const codes = cell.code_list;
      const tid = cell.terminology_id;
      if (codes?.length) {
        const body = codes.map((c) => this.formatTermCode(tid, c)).join(", ");
        return `{${body}}`;
      }
      const code = cell.constraint;
      if (code)
        return `{${this.formatTermCode(tid, code)}}`;
    }
    if (cell instanceof C_PRIMITIVE_OBJECT && cell.item) {
      const assumed = cell.item.assumed_value;
      const suffix = assumed !== void 0 ? `; ${typeof assumed === "string" ? JSON.stringify(assumed) : String(assumed)}` : "";
      if (cell.item instanceof C_STRING && !cell.item.list?.length && cell.item.pattern === "*") {
        return `{*${suffix}}`;
      }
      if (cell.item instanceof C_INTEGER || cell.item instanceof C_REAL) {
        const list = cell.item.list;
        const range = formatInterval(
          cell.item.range
        );
        if (list?.length === 1 && !range)
          return `{${list[0]}${suffix}}`;
        if (range)
          return `{|${range}|${suffix}}`;
        if (list?.length) {
          return `{${list.map((n) => `|${n}|`).join(", ")}${suffix}}`;
        }
      }
      const inline = this.inlinePrimitiveMatch(cell);
      if (inline)
        return `{${inline}${suffix}}`;
      const body = this.primitiveBody(cell.item, cell.rm_type_name);
      if (body) {
        if (body.startsWith("|") && body.endsWith("|")) {
          return `{${body}${suffix}}`;
        }
        if (body.startsWith("/"))
          return `{${body}${suffix}}`;
        return `{${body}${suffix}}`;
      }
      if (suffix)
        return `{*${suffix}}`;
    }
    return "{*}";
  }
  serializeOrdinal(ordinal, level) {
    const tupleHost = ordinal;
    const existingTuple = tupleHost.attribute_tuples?.find((t) => {
      const cols = tupleColumnNames(t);
      return cols.includes("value") || cols.includes("symbol");
    });
    const items = ordinal.list ?? [];
    const tuple = existingTuple ?? (items.length ? buildOrdinalAttributeTuple(items.map((item) => ({
      value: item.value,
      symbol: item.symbol?.code_string ? CODE_PHRASE.from(
        asTerminologyId(item.symbol?.terminology_id) ?? "local",
        item.symbol.code_string
      ) : void 0
    }))) : void 0);
    if (tuple) {
      const head = this.cObjectHead(
        ordinal.rm_type_name || "DV_ORDINAL",
        ordinal,
        level
      );
      const body = this.serializeAttributeTuple(tuple, level + 1).trimEnd();
      return `${head} matches {
${body}
${this.getIndent(level)}}
`;
    }
    if (!items.length) {
      return this.cObjectHead(
        ordinal.rm_type_name || "DV_ORDINAL",
        ordinal,
        level
      ) + "\n";
    }
    let adl = "";
    items.forEach((item, index) => {
      const shell = new C_ORDINAL();
      shell.rm_type_name = ordinal.rm_type_name || "DV_ORDINAL";
      if (index === 0)
        shell.node_id = ordinal.node_id;
      const head = this.cObjectHead(shell.rm_type_name || "DV_ORDINAL", shell, level);
      const inner = this.getIndent(level + 1);
      const lines = [];
      if (item.value !== void 0) {
        lines.push(`${inner}value matches {|${item.value}|}`);
      }
      const code = item.symbol?.code_string;
      if (code) {
        const term = this.formatTermCode(
          asTerminologyId(item.symbol?.terminology_id),
          code
        );
        const deep = this.getIndent(level + 2);
        const deeper = this.getIndent(level + 3);
        lines.push(
          `${inner}symbol matches {
${deep}DV_CODED_TEXT matches {
${deeper}defining_code matches {${term}}
${deep}}
${inner}}`
        );
      }
      if (!lines.length) {
        adl += head + "\n";
        return;
      }
      adl += `${head} matches {
${lines.join("\n")}
${this.getIndent(level)}}
`;
    });
    return adl;
  }
  serializeScale(scale, level) {
    const tupleHost = scale;
    const existingTuple = tupleHost.attribute_tuples?.find((t) => {
      const cols = tupleColumnNames(t);
      return cols.includes("value") || cols.includes("symbol");
    });
    const items = scale.list ?? [];
    if (existingTuple) {
      const head = this.cObjectHead(
        scale.rm_type_name || "DV_SCALE",
        scale,
        level
      );
      const body = this.serializeAttributeTuple(existingTuple, level + 1).trimEnd();
      return `${head} matches {
${body}
${this.getIndent(level)}}
`;
    }
    if (!items.length) {
      return this.cObjectHead(scale.rm_type_name || "DV_SCALE", scale, level) + "\n";
    }
    let adl = "";
    items.forEach((item, index) => {
      const shell = new C_SCALE();
      shell.rm_type_name = scale.rm_type_name || "DV_SCALE";
      if (index === 0)
        shell.node_id = scale.node_id;
      const head = this.cObjectHead(shell.rm_type_name || "DV_SCALE", shell, level);
      const inner = this.getIndent(level + 1);
      const lines = [];
      if (item.value !== void 0) {
        lines.push(`${inner}value matches {|${item.value}|}`);
      }
      const code = item.symbol?.code_string;
      if (code) {
        const term = this.formatTermCode(
          asTerminologyId(item.symbol?.terminology_id),
          code
        );
        const deep = this.getIndent(level + 2);
        const deeper = this.getIndent(level + 3);
        lines.push(
          `${inner}symbol matches {
${deep}DV_CODED_TEXT matches {
${deeper}defining_code matches {${term}}
${deep}}
${inner}}`
        );
      }
      if (!lines.length) {
        adl += head + "\n";
        return;
      }
      adl += `${head} matches {
${lines.join("\n")}
${this.getIndent(level)}}
`;
    });
    return adl;
  }
  serializeCodedText(coded, level) {
    const codes = coded.code_list ?? [];
    const head = this.cObjectHead(
      coded.rm_type_name || "DV_CODED_TEXT",
      coded,
      level
    );
    if (!codes.length)
      return head + "\n";
    const body = codes.map((code) => this.formatTermCode(coded.terminology, code)).join(", ");
    const indent = this.getIndent(level);
    const inner = this.getIndent(level + 1);
    return `${head} matches {
${inner}defining_code matches {${body}}
${indent}}
`;
  }
  /** Local value codes stay `[at…]` / `[ac…]`; external codes are `[term::code]`. */
  formatTermCode(terminologyId, code) {
    const tid = terminologyId?.trim();
    if (tid && tid.toLowerCase() !== "local")
      return `[${tid}::${code}]`;
    return `[${code}]`;
  }
  serializeTerminologyCode(term, level) {
    const indent = this.getIndent(level);
    const runtime = term;
    const codes = runtime.code_list?.length ? runtime.code_list : term.constraint ? [term.constraint] : [];
    if (!codes.length) {
      return `${indent}${term.rm_type_name || "CODE_PHRASE"}
`;
    }
    const body = codes.map((code) => this.formatTermCode(runtime.terminology_id, code)).join(", ");
    const statusName = CONSTRAINT_STATUS_NAMES[term.constraint_status?.value ?? -1];
    return `${indent}${statusName ? statusName + " " : ""}${body}
`;
  }
  serializePrimitiveObject(prim, level) {
    const indent = this.getIndent(level);
    if (prim instanceof C_TERMINOLOGY_CODE) {
      return this.serializeTerminologyCode(prim, level);
    }
    if (prim.item instanceof C_PRIMITIVE) {
      const body = this.primitiveBody(prim.item, prim.rm_type_name);
      if (body && !prim.node_id)
        return `${indent}${body}
`;
      if (body) {
        const head = this.cObjectHead(prim.rm_type_name || "STRING", prim, level);
        return `${head} matches {${body}}
`;
      }
    }
    if (!prim.node_id) {
      const rm = prim.rm_type_name || "STRING";
      return `${indent}${rm === "STRING" ? "/.*/" : rm}
`;
    }
    return this.cObjectHead(prim.rm_type_name || "STRING", prim, level) + "\n";
  }
  serializeBarePrimitive(prim, level) {
    const indent = this.getIndent(level);
    const rm = prim.rm_type_name;
    const body = this.primitiveBody(prim, rm);
    if (body)
      return `${indent}${body}
`;
    if (rm)
      return `${indent}${rm}
`;
    return "";
  }
  /**
   * Single-line `matches {…}` body. Regex constraints must sit immediately
   * after `{`; an indented `/pattern/` is lexed as a path slash.
   */
  inlinePrimitiveMatch(child) {
    if (child instanceof C_PRIMITIVE_OBJECT && !(child instanceof C_TERMINOLOGY_CODE) && !child.node_id && child.item instanceof C_STRING && child.item.pattern && !child.item.list?.length) {
      return this.primitiveBody(child.item, child.rm_type_name);
    }
    let body;
    if (child instanceof C_PRIMITIVE) {
      body = this.primitiveBody(
        child,
        child.rm_type_name
      );
    } else if (child instanceof C_PRIMITIVE_OBJECT && !(child instanceof C_TERMINOLOGY_CODE) && !child.node_id && child.item instanceof C_PRIMITIVE) {
      body = this.primitiveBody(child.item, child.rm_type_name);
    }
    if (body?.includes("/"))
      return body;
    return void 0;
  }
  primitiveBody(prim, rmType) {
    if (prim instanceof C_STRING) {
      const list = prim.list;
      if (list?.length)
        return list.map((item) => JSON.stringify(item)).join(", ");
      const pattern = prim.pattern;
      if (!pattern)
        return void 0;
      const rm = (rmType ?? "").toUpperCase();
      if (rm === "DURATION") {
        if (pattern.includes("/") || isDurationPattern(pattern)) {
          return pattern;
        }
        return `|${pattern}|`;
      }
      if (rm === "INTEGER" || rm === "REAL" || rm === "DATE" || rm === "TIME" || rm === "DATE_TIME") {
        return `|${pattern}|`;
      }
      if (pattern.includes("/") && parseDurationPatternConstraint(pattern)) {
        return pattern;
      }
      return `/${pattern}/`;
    }
    if (prim instanceof C_INTEGER || prim instanceof C_REAL) {
      const list = prim.list;
      const range = formatInterval(
        prim.range
      );
      const parts = [];
      if (range)
        parts.push(`|${range}|`);
      if (list?.length)
        parts.push(...list.map((n) => `|${n}|`));
      return parts.length ? parts.join(", ") : void 0;
    }
    if (prim instanceof C_BOOLEAN) {
      const allowTrue = prim.true_valid;
      const allowFalse = prim.false_valid;
      if (allowTrue === void 0 && allowFalse === void 0)
        return void 0;
      if (allowTrue !== false && allowFalse !== false)
        return "True, False";
      if (allowTrue !== false)
        return "True";
      if (allowFalse !== false)
        return "False";
      return void 0;
    }
    if (prim instanceof C_DURATION) {
      const pattern = temporalPattern(prim);
      const range = formatInterval(prim.range);
      if (pattern && range) {
        return pattern.includes("/") ? pattern : `${pattern}/|${range}|`;
      }
      if (pattern)
        return pattern;
      if (range)
        return `|${range}|`;
      return void 0;
    }
    if (prim instanceof C_DATE || prim instanceof C_TIME || prim instanceof C_DATE_TIME) {
      const parts = [];
      const pattern = temporalPattern(prim);
      if (pattern)
        parts.push(`/${pattern}/`);
      const range = formatInterval(prim.range);
      if (range)
        parts.push(`|${range}|`);
      return parts.length ? parts.join(", ") : void 0;
    }
    return void 0;
  }
  getIndent(level) {
    return (this.config.indent || "    ").repeat(level);
  }
};

// parser/annotation_families.ts
var UNPREFIXED_FAMILY = "(unprefixed)";
var KNOWN_FAMILIES = ["L10n.", "a.", UNPREFIXED_FAMILY];
var LANGUAGE_INDEPENDENT_FAMILIES = ["a."];
function isLanguageIndependentFamily(family) {
  return LANGUAGE_INDEPENDENT_FAMILIES.includes(family);
}
var L10N_FAMILY = "L10n.";
function normalizeFamilyPrefix(raw) {
  const t = raw.trim();
  if (!t)
    return void 0;
  if (t === UNPREFIXED_FAMILY || /^unprefixed$/i.test(t)) {
    return UNPREFIXED_FAMILY;
  }
  const m = t.match(/^([A-Za-z][A-Za-z0-9]*)\.?$/);
  return m ? `${m[1]}.` : void 0;
}
function qualifyKeyForFamily(key, family) {
  const k = key.trim();
  if (!k)
    return void 0;
  if (family === UNPREFIXED_FAMILY) {
    return annotationFamily(k) === UNPREFIXED_FAMILY ? k : void 0;
  }
  if (annotationFamily(k) === family)
    return k;
  if (!k.includes("."))
    return `${family}${k}`;
  return void 0;
}
function annotationFamily(key) {
  const m = key.trim().match(/^([A-Za-z][A-Za-z0-9]*)\./);
  return m ? `${m[1]}.` : UNPREFIXED_FAMILY;
}
function languageCode2(raw) {
  if (raw == null)
    return void 0;
  if (typeof raw === "object") {
    const o = raw;
    return languageCode2(
      o.code_string ?? o.codeString ?? o.value ?? o.language
    );
  }
  const s = String(raw).trim();
  if (!s)
    return void 0;
  const m = /(?:ISO_639(?:-[13])?::)?([A-Za-z]{2,8})$/.exec(s);
  const code = (m?.[1] ?? "").toLowerCase();
  return /^[a-z]{2,8}$/.test(code) ? code : void 0;
}
function addLang(set, raw) {
  const code = languageCode2(raw);
  if (code)
    set.add(code);
}
function addTranslationEntry(set, entry) {
  if (entry == null)
    return;
  if (typeof entry === "string") {
    addLang(set, entry);
    return;
  }
  if (typeof entry !== "object")
    return;
  const o = entry;
  addLang(set, o.language);
  addLang(set, o.code_string);
  addLang(set, o.codeString);
}
function listResourceLanguages(resource) {
  const set = /* @__PURE__ */ new Set();
  if (!resource || typeof resource !== "object")
    return [];
  const rec = resource;
  addLang(set, rec.original_language);
  addLang(set, rec.originalLanguage);
  const translations = rec.translations;
  if (Array.isArray(translations)) {
    for (const t of translations)
      addTranslationEntry(set, t);
  } else if (translations && typeof translations === "object") {
    for (const [k, v] of Object.entries(translations)) {
      addLang(set, k);
      addTranslationEntry(set, v);
    }
  }
  const desc = rec.description;
  if (desc && typeof desc === "object") {
    const details = desc.details;
    if (details && typeof details === "object" && !Array.isArray(details)) {
      for (const k of Object.keys(details))
        addLang(set, k);
    }
    const other = desc.otherDetails ?? desc.other_details;
    if (other && typeof other === "object") {
      addLang(set, other.original_language);
    }
  }
  const onto = rec.ontology;
  const term = onto?.term_definitions ?? onto?.termDefinitions ?? rec.term_definitions ?? rec.termDefinitions;
  if (term && typeof term === "object" && !Array.isArray(term)) {
    for (const k of Object.keys(term))
      addLang(set, k);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}
function originalLanguageOf(resource) {
  if (!resource || typeof resource !== "object")
    return void 0;
  const rec = resource;
  const direct = languageCode2(rec.original_language) ?? languageCode2(rec.originalLanguage);
  if (direct)
    return direct;
  const desc = rec.description;
  if (desc && typeof desc === "object") {
    const other = desc.otherDetails ?? desc.other_details;
    if (other && typeof other === "object") {
      const fromOther = languageCode2(
        other.original_language
      );
      if (fromOther)
        return fromOther;
    }
  }
  return void 0;
}
function orderLanguagesWithOriginal(languages, original) {
  const rest = languages.filter((l) => l !== original).sort((a, b) => a.localeCompare(b));
  if (original && languages.includes(original))
    return [original, ...rest];
  return rest;
}
function listLanguageBags(doc, extra = []) {
  const set = /* @__PURE__ */ new Set();
  for (const lang of extra) {
    if (lang.trim())
      set.add(lang.trim());
  }
  if (doc) {
    for (const lang of Object.keys(doc)) {
      if (lang.trim())
        set.add(lang);
    }
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}
function listFamilies(doc, extra = []) {
  const set = new Set(KNOWN_FAMILIES);
  const extraNorm = [];
  for (const f of extra) {
    const n = normalizeFamilyPrefix(f);
    if (!n || set.has(n))
      continue;
    set.add(n);
    extraNorm.push(n);
  }
  if (doc) {
    for (const bag of Object.values(doc)) {
      for (const atPath of Object.values(bag ?? {})) {
        for (const key of Object.keys(atPath ?? {})) {
          set.add(annotationFamily(key));
        }
      }
    }
  }
  const known = KNOWN_FAMILIES;
  const extras = extraNorm.filter((f) => !known.includes(f)).sort();
  const rest = [...set].filter((f) => !known.includes(f) && !extras.includes(f)).sort();
  return [...known, ...extras, ...rest];
}
function pillsAtPath(doc, path) {
  if (!doc)
    return [];
  const pills = [];
  for (const language of listLanguageBags(doc)) {
    const items = doc[language]?.[path] ?? {};
    for (const [key, value] of Object.entries(items)) {
      pills.push({
        language,
        key,
        value,
        family: annotationFamily(key)
      });
    }
  }
  return pills.sort(
    (a, b) => a.family.localeCompare(b.family) || a.key.localeCompare(b.key) || a.language.localeCompare(b.language)
  );
}
function flattenDefinitionTree(node, out = []) {
  out.push(node);
  for (const child of node.children)
    flattenDefinitionTree(child, out);
  return out;
}
function mergeDocumentation(docs) {
  const out = {};
  for (const doc of docs) {
    if (!doc)
      continue;
    for (const [lang, paths] of Object.entries(doc)) {
      out[lang] ??= {};
      for (const [path, keys] of Object.entries(paths ?? {})) {
        out[lang][path] = { ...out[lang][path], ...keys };
      }
    }
  }
  return out;
}
function documentationViewForTree(tree, getDoc) {
  const out = {};
  for (const node of flattenDefinitionTree(tree)) {
    const src = getDoc(node);
    if (!src)
      continue;
    const srcPath = annotationPathOf(node);
    for (const [lang, paths] of Object.entries(src)) {
      const items = paths?.[srcPath];
      if (!items)
        continue;
      out[lang] ??= {};
      out[lang][node.path] = { ...out[lang][node.path], ...items };
    }
  }
  return out;
}
function l10nSourcesFromTree(tree, doc) {
  return flattenDefinitionTree(tree).map((node) => {
    const localizedNames = {};
    if (doc) {
      for (const bag of Object.values(doc)) {
        const items = bag?.[node.path] ?? {};
        for (const [key, value] of Object.entries(items)) {
          const m = /^L10n\.(.+)$/i.exec(key);
          if (m && value.trim())
            localizedNames[m[1].toLowerCase()] = value;
        }
      }
    }
    return {
      path: node.path,
      archetypeRef: node.archetypeRef,
      localizedNames
    };
  });
}
var LANGUAGE_OUTLINE = {
  en: "#2563eb",
  sv: "#ca8a04",
  de: "#dc2626",
  fr: "#16a34a",
  nb: "#7c3aed",
  nn: "#6d28d9",
  da: "#db2777",
  fi: "#0891b2",
  es: "#ea580c",
  it: "#0d9488",
  nl: "#4f46e5",
  pt: "#c026d3"
};
var FAMILY_FILL = {
  "L10n.": "#ede9fe",
  "a.": "#d1fae5",
  [UNPREFIXED_FAMILY]: "#e2e8f0"
};
function hashHue(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++)
    h = h * 31 + s.charCodeAt(i) >>> 0;
  return h % 360;
}
function languageOutlineColor(language) {
  const key = language.toLowerCase();
  return LANGUAGE_OUTLINE[key] ?? `hsl(${hashHue(key)} 70% 38%)`;
}
function familyFillColor(family) {
  return FAMILY_FILL[family] ?? `hsl(${hashHue(family)} 45% 90%)`;
}
function familyLegendLabel(family) {
  if (family === UNPREFIXED_FAMILY)
    return "unprefixed";
  return family;
}

// parser/clinical_model_annotations.ts
function termBagForLanguage(table, language) {
  if (!table)
    return {};
  return table[language] ?? table.en ?? Object.values(table)[0] ?? {};
}
function collectTemplateTerms(resource, language) {
  const ontology = resource.ontology;
  return termBagForLanguage(ontology?.term_definitions, language);
}
function collectArchetypeTerms(resource, language) {
  return archetypeTermBagsForLanguage(
    resource,
    language
  );
}
function mergeArchetypeOntologyTerms(archetypeTerms, archetypeId, archetype, language) {
  if (archetypeTerms[archetypeId] && Object.keys(archetypeTerms[archetypeId]).length) {
    return;
  }
  const ontology = archetype.ontology;
  const bag = termBagForLanguage(ontology?.term_definitions, language);
  if (!Object.keys(bag).length)
    return;
  archetypeTerms[archetypeId] = {
    ...archetypeTerms[archetypeId] ?? {},
    ...bag
  };
}
function clinicalLabelForObject(obj, ctx, nameFallbackNodeId) {
  const meta2 = obj;
  return resolveLocatableLabel(
    obj.node_id,
    nameFallbackNodeId ?? meta2[TERM_NAME_FALLBACK_NODE_ID_KEY],
    ctx.templateTerms,
    ctx.archetypeTerms,
    meta2[TERM_ARCHETYPE_SCOPE_KEY] ?? ctx.termScope
  );
}
function definitionNodeLabel(obj, ctx, technical, nameFallbackNodeId) {
  return clinicalLabelForObject(obj, ctx, nameFallbackNodeId) ?? technical;
}
function installResolvedTermBags(ctx, ref, filled) {
  const table = termTableForArchetype(filled, {
    resolve: (id) => ctx.resolveArchetype?.(id)
  });
  const bag = termBagForLanguage(table, ctx.language);
  if (Object.keys(bag).length) {
    ctx.archetypeTerms[ref] = bag;
    const templateId = readTemplateId(filled);
    if (templateId && templateId !== ref)
      ctx.archetypeTerms[templateId] = bag;
    const archetypeId = filled.archetype_id?.value;
    if (archetypeId && archetypeId !== ref && archetypeId !== templateId && !Object.keys(ctx.archetypeTerms[archetypeId] ?? {}).length) {
      ctx.archetypeTerms[archetypeId] = bag;
    }
  }
  return conceptNodeId(bag, filled.definition?.node_id);
}
function conceptNodeId(bag, definitionNodeId) {
  if (definitionNodeId && bag[definitionNodeId]?.text)
    return definitionNodeId;
  if (bag["at0000.1"]?.text)
    return "at0000.1";
  if (bag["at0000"]?.text)
    return "at0000";
  return definitionNodeId;
}
function overlayOwnerId(filled, ref) {
  if (filled instanceof TEMPLATE) {
    return readTemplateId(filled) ?? ref;
  }
  return filled.archetype_id?.value ?? ref;
}
function seedArchetypeTermsFromResolver(archetypeTerms, archetypeIds, resolveArchetype, language) {
  if (!resolveArchetype)
    return;
  for (const id of archetypeIds) {
    if (!id)
      continue;
    const arch = resolveArchetype(id);
    if (arch)
      mergeArchetypeOntologyTerms(archetypeTerms, id, arch, language);
  }
}
function stampTermScopeOnSubtree(obj, scope) {
  const meta2 = obj;
  if (!meta2[TERM_ARCHETYPE_SCOPE_KEY]) {
    meta2[TERM_ARCHETYPE_SCOPE_KEY] = scope;
  }
  if (obj instanceof C_COMPLEX_OBJECT) {
    for (const attr of readAttributes(obj)) {
      for (const child of readAttributeChildren(attr)) {
        stampTermScopeOnSubtree(child, scope);
      }
    }
  }
}
function prepareTemplateTermContext(resource, language, archetypeTerms, resolveArchetype) {
  if (!(resource instanceof TEMPLATE || resource instanceof OPERATIONAL_TEMPLATE)) {
    return void 0;
  }
  applyOperationalTemplateTermScopes(
    resource,
    language
  );
  Object.assign(
    archetypeTerms,
    collectArchetypeTerms(resource, language)
  );
  if (resource instanceof TEMPLATE) {
    const parentId = resource.parent_archetype_id?.value;
    const specializedId = resource.archetype_id?.value;
    seedArchetypeTermsFromResolver(
      archetypeTerms,
      [parentId, specializedId],
      resolveArchetype,
      language
    );
    const scope = parentId ?? specializedId;
    if (scope && resource.definition) {
      stampTermScopeOnSubtree(resource.definition, scope);
    }
    return scope;
  }
  return void 0;
}
function annotationPathOf(node) {
  return node.annotationPath ?? node.path;
}
function asAnnotationDocumentation(doc) {
  if (!doc || typeof doc !== "object")
    return void 0;
  return doc;
}
function getResourceDocumentation(resource) {
  return asAnnotationDocumentation(getAnnotationsDocumentation(resource));
}
function ensureResourceAnnotations(resource) {
  let ann = resource.annotations;
  if (!ann) {
    ann = new RESOURCE_ANNOTATIONS();
    resource.annotations = ann;
  }
  const bag = ann;
  let doc = bag.documentation;
  if (!doc) {
    doc = {};
    bag.documentation = doc;
  }
  return doc;
}
function countAnnotationKeysAtPath(doc, path) {
  if (!doc)
    return 0;
  let total = 0;
  for (const lang of Object.keys(doc)) {
    const atPath = doc[lang]?.[path];
    if (atPath)
      total += Object.keys(atPath).length;
  }
  return total;
}
function getPathAnnotations(doc, path, language = "en") {
  return { ...doc?.[language]?.[path] ?? {} };
}
function setPathAnnotation(resource, path, key, value, language = "en") {
  const doc = ensureResourceAnnotations(resource);
  if (!doc[language])
    doc[language] = {};
  if (!doc[language][path])
    doc[language][path] = {};
  doc[language][path][key] = value;
}
function removePathAnnotation(resource, path, key, language = "en") {
  const doc = getResourceDocumentation(resource);
  if (!doc?.[language]?.[path])
    return;
  delete doc[language][path][key];
  if (Object.keys(doc[language][path]).length === 0) {
    delete doc[language][path];
  }
}
function joinConstraintPath(parentPath, attributeName, nodeId) {
  const segment = `${attributeName}[${nodeId}]`;
  if (!parentPath)
    return `/${segment}`;
  return `${parentPath}/${segment}`;
}
function readAttributes(obj) {
  const attrs = obj.attributes;
  return attrs ?? [];
}
function readAttributeChildren(attr) {
  const children = attr.children;
  return children ?? [];
}
function overlayRelativePath(fullPath, overlayRootPath) {
  if (!overlayRootPath)
    return void 0;
  if (fullPath === overlayRootPath)
    return "";
  if (fullPath.startsWith(overlayRootPath)) {
    return fullPath.slice(overlayRootPath.length);
  }
  return void 0;
}
function childrenOfComplex(obj, parentPath, doc, ctx) {
  const children = [];
  for (const attr of readAttributes(obj)) {
    const attrName = attr.rm_attribute_name ?? "attr";
    for (const child of readAttributeChildren(attr)) {
      const childPath = joinConstraintPath(
        parentPath,
        attrName,
        child.node_id ?? "?"
      );
      children.push(buildObjectSubtree(child, childPath, doc, ctx));
    }
  }
  return children;
}
function finishNode(node, ctx) {
  const annotationPath = overlayRelativePath(node.path, ctx.overlayRootPath);
  if (ctx.overlayId)
    node.overlayId = ctx.overlayId;
  if (annotationPath !== void 0)
    node.annotationPath = annotationPath;
  return node;
}
function buildObjectSubtree(obj, parentPath, doc, ctx) {
  if (obj instanceof C_ARCHETYPE_ROOT) {
    const path2 = parentPath;
    const keyCount2 = countAnnotationKeysAtPath(doc, path2);
    const ref = obj.archetype_ref;
    const filled = ref && ctx.resolveArchetype ? ctx.resolveArchetype(ref) : void 0;
    const conceptFallback = filled && ref ? installResolvedTermBags(ctx, ref, filled) : void 0;
    const scope = ref ?? ctx.termScope;
    const nodeCtx = scope ? { ...ctx, termScope: scope } : ctx;
    const technical = ref ? `use ${ref}` : `${obj.rm_type_name ?? "ARCHETYPE_ROOT"}[${obj.node_id ?? "?"}]`;
    const label = definitionNodeLabel(obj, nodeCtx, technical, conceptFallback);
    let children = childrenOfComplex(obj, parentPath, doc, nodeCtx);
    if (!children.length && filled?.definition && ref) {
      const overlayDoc = getResourceDocumentation(filled);
      const overlayId = overlayOwnerId(filled, ref);
      const overlayCtx = {
        ...ctx,
        resolveArchetype: ctx.resolveArchetype,
        overlayId,
        overlayRootPath: path2,
        termScope: ref
      };
      children = childrenOfComplex(
        filled.definition,
        parentPath,
        overlayDoc,
        overlayCtx
      );
    }
    return finishNode({
      id: path2 || "/root",
      path: path2,
      label,
      rmType: obj.rm_type_name,
      nodeId: obj.node_id,
      hasAnnotations: keyCount2 > 0,
      annotationKeyCount: keyCount2,
      isArchetypeRoot: true,
      archetypeRef: ref,
      children
    }, ctx);
  }
  if (obj instanceof C_COMPLEX_OBJECT) {
    const path2 = parentPath;
    const lookupPath2 = overlayRelativePath(path2, ctx.overlayRootPath) ?? path2;
    const keyCount2 = countAnnotationKeysAtPath(doc, lookupPath2);
    const technical = `${obj.rm_type_name ?? "OBJECT"}[${obj.node_id ?? "?"}]`;
    const label = definitionNodeLabel(obj, ctx, technical);
    return finishNode({
      id: path2 || "/root",
      path: path2,
      label,
      rmType: obj.rm_type_name,
      nodeId: obj.node_id,
      hasAnnotations: keyCount2 > 0,
      annotationKeyCount: keyCount2,
      children: childrenOfComplex(obj, parentPath, doc, ctx)
    }, ctx);
  }
  if (obj instanceof C_PRIMITIVE_OBJECT) {
    const path2 = parentPath;
    const lookupPath2 = overlayRelativePath(path2, ctx.overlayRootPath) ?? path2;
    const keyCount2 = countAnnotationKeysAtPath(doc, lookupPath2);
    const technical = `${obj.rm_type_name ?? "PRIMITIVE"}[${obj.node_id ?? "?"}]`;
    const label = definitionNodeLabel(obj, ctx, technical);
    return finishNode({
      id: path2,
      path: path2,
      label,
      rmType: obj.rm_type_name,
      nodeId: obj.node_id,
      hasAnnotations: keyCount2 > 0,
      annotationKeyCount: keyCount2,
      children: []
    }, ctx);
  }
  const path = parentPath;
  const lookupPath = overlayRelativePath(path, ctx.overlayRootPath) ?? path;
  const keyCount = countAnnotationKeysAtPath(doc, lookupPath);
  return finishNode({
    id: path || "/unknown",
    path,
    label: "constraint",
    hasAnnotations: keyCount > 0,
    annotationKeyCount: keyCount,
    children: []
  }, ctx);
}
function buildDefinitionTree(resource, options = {}) {
  const definition = resource.definition;
  if (!definition)
    return void 0;
  const doc = getResourceDocumentation(resource);
  const language = options.language ?? originalLanguageOf(resource) ?? "en";
  const templateTerms = collectTemplateTerms(resource, language);
  const archetypeTerms = collectArchetypeTerms(resource, language);
  const templateScope = prepareTemplateTermContext(
    resource,
    language,
    archetypeTerms,
    options.resolveArchetype
  );
  let termScope = templateScope;
  if (!termScope && resource instanceof ARCHETYPE && !(resource instanceof TEMPLATE)) {
    termScope = resource.archetype_id?.value;
    if (termScope) {
      mergeArchetypeOntologyTerms(
        archetypeTerms,
        termScope,
        resource,
        language
      );
    }
  }
  return buildObjectSubtree(definition, "", doc, {
    resolveArchetype: options.resolveArchetype,
    language,
    templateTerms,
    archetypeTerms,
    termScope
  });
}
function serializeAnnotatedResource(resource) {
  return new ADL2Serializer().serialize(resource);
}
function resolveAnnotatedResource(repository, loadResult) {
  if (!loadResult?.archetypeId && !loadResult?.path)
    return void 0;
  const id = loadResult.archetypeId;
  if (!id)
    return void 0;
  switch (loadResult.kind) {
    case "archetype":
      return repository.get(id);
    case "template":
    case "template_json":
      return repository.getTemplate(id);
    case "operational_template":
      return repository.getOperationalTemplate(id);
    default:
      return repository.get(id) ?? repository.getTemplate(id);
  }
}

// parser/template_json_annotations.ts
function archetypeIdFromJsonField(value) {
  if (typeof value === "string" && value.trim())
    return value.trim();
  if (value && typeof value === "object") {
    const v = value.value;
    if (typeof v === "string" && v.trim())
      return v.trim();
  }
  return void 0;
}
function documentationToBetterAnnotations(documentation) {
  if (!documentation)
    return void 0;
  const languages = Object.keys(documentation);
  if (!languages.length)
    return void 0;
  let keyCount = 0;
  for (const lang of languages) {
    const paths = documentation[lang] ?? {};
    for (const path of Object.keys(paths)) {
      keyCount += Object.keys(paths[path] ?? {}).length;
    }
  }
  if (keyCount === 0)
    return void 0;
  return {
    "@type": "RESOURCE_ANNOTATIONS",
    documentation: structuredClone(documentation)
  };
}
function applyAnnotationsToNode(node, documentation) {
  const next = documentationToBetterAnnotations(documentation);
  if (next)
    node.annotations = next;
  else
    delete node.annotations;
}
function patchTemplateJsonAnnotations(originalText, documentationByArchetypeId) {
  const root = JSON.parse(originalText);
  const rootId = archetypeIdFromJsonField(
    root.archetypeId ?? root.archetype_id
  );
  if (rootId && documentationByArchetypeId.has(rootId)) {
    applyAnnotationsToNode(root, documentationByArchetypeId.get(rootId));
  }
  const overlays = root.templateOverlays ?? root.template_overlays;
  if (Array.isArray(overlays)) {
    for (const raw of overlays) {
      if (!raw || typeof raw !== "object")
        continue;
      const overlay = raw;
      const id = archetypeIdFromJsonField(
        overlay.archetypeId ?? overlay.archetype_id
      );
      if (!id || !documentationByArchetypeId.has(id))
        continue;
      applyAnnotationsToNode(overlay, documentationByArchetypeId.get(id));
    }
  }
  return `${JSON.stringify(root, null, 2)}
`;
}
function listTemplateJsonArchetypeIds(text) {
  const root = JSON.parse(text);
  const ids = [];
  const rootId = archetypeIdFromJsonField(
    root.archetypeId ?? root.archetype_id
  );
  if (rootId)
    ids.push(rootId);
  const overlays = root.templateOverlays ?? root.template_overlays;
  if (Array.isArray(overlays)) {
    for (const raw of overlays) {
      if (!raw || typeof raw !== "object")
        continue;
      const id = archetypeIdFromJsonField(
        raw.archetypeId ?? raw.archetype_id
      );
      if (id)
        ids.push(id);
    }
  }
  return ids;
}

// parser/clinical_model_workspace.ts
var ClinicalModelWorkspace = class _ClinicalModelWorkspace {
  workspace = new TemplateWorkspace();
  dirtyPaths = /* @__PURE__ */ new Set();
  githubSource;
  get repository() {
    return this.workspace.repository;
  }
  getWarnings() {
    return this.workspace.getWarnings();
  }
  listFiles() {
    return this.workspace.listFiles().map((f) => ({
      ...f,
      dirty: this.dirtyPaths.has(f.path)
    }));
  }
  getFile(path) {
    const f = this.workspace.getFile(path);
    if (!f)
      return void 0;
    return { ...f, dirty: this.dirtyPaths.has(f.path) };
  }
  getActivePath() {
    return this.workspace.getActivePath();
  }
  setActivePath(path) {
    this.workspace.setActivePath(path);
  }
  getGenerationRootPath() {
    return this.workspace.getGenerationRootPath();
  }
  setGenerationRootPath(path) {
    this.workspace.setGenerationRootPath(path);
  }
  /** Underlying workspace (e.g. for demo converter integration). */
  get templateWorkspace() {
    return this.workspace;
  }
  addFile(path, content) {
    const result = this.workspace.addFile(path, content);
    this.dirtyPaths.delete(normalizeClinicalModelPath(path));
    return result;
  }
  addFiles(entries) {
    const results = entries.map((e) => this.addFile(e.path, e.content));
    return results;
  }
  /**
   * Update editor content and re-parse into the repository.
   * Marks the file dirty until replaced by `addFile` from external source.
   */
  updateFileContent(path, content) {
    const normalized = normalizeClinicalModelPath(path);
    this.dirtyPaths.add(normalized);
    return this.workspace.addFile(normalized, content);
  }
  /** Current text for download / save (edited content if dirty). */
  exportFile(path) {
    return this.workspace.getFile(path)?.content;
  }
  exportEntries() {
    return this.workspace.listFiles().map((f) => ({
      path: f.path,
      content: f.content
    }));
  }
  /** Build a ZIP-friendly map path → content. */
  exportAsMap() {
    const out = {};
    for (const { path, content } of this.exportEntries()) {
      out[path] = content;
    }
    return out;
  }
  clear() {
    this.workspace.clear();
    this.dirtyPaths.clear();
    this.githubSource = void 0;
  }
  static suggestGenerationRoot(files) {
    return TemplateWorkspace.suggestGenerationRoot(files);
  }
  resolveOperational(options) {
    return this.workspace.resolveOperational(options);
  }
  /**
   * Load a filtered file tree from a public GitHub repo branch (read-only).
   */
  async loadFromGitHub(spec, options) {
    const ref = typeof spec === "string" ? parseGitHubRepoSpec(spec) : spec;
    const tree = await loadGitHubRepoTree(ref, options);
    const loadResults = this.addFiles(tree.entries);
    if (!this.getGenerationRootPath()) {
      const suggested = _ClinicalModelWorkspace.suggestGenerationRoot(
        this.listFiles()
      );
      if (suggested)
        this.setGenerationRootPath(suggested);
    }
    return { ...tree, loadResults };
  }
  /**
   * Load a single `.t.json` from a GitHub blob/raw URL and recursively fetch
   * nested templates, archetypes, and parent archetype chains from the same branch.
   */
  async loadFromGitHubTemplateUrl(templateUrl, options) {
    return this.loadFromGitHubClinicalModelUrl(templateUrl, options);
  }
  /**
   * Load a clinical model file (`.t.json`, `.adl`, `.adls`) from GitHub and
   * recursively fetch dependencies from the same branch.
   */
  async loadFromGitHubClinicalModelUrl(fileUrl, options) {
    const closure = await loadGitHubClinicalModelClosure(fileUrl, options);
    const loadResults = this.addFiles(closure.entries);
    this.setGenerationRootPath(closure.rootPath);
    this.setActivePath(closure.rootPath);
    this.githubSource = { url: fileUrl, ref: closure.source };
    return { ...closure, loadResults };
  }
  getGitHubSource() {
    return this.githubSource ? { ...this.githubSource, ref: { ...this.githubSource.ref } } : void 0;
  }
  setGitHubBlobSha(sha) {
    if (!this.githubSource)
      return;
    this.githubSource = { ...this.githubSource, blobSha: sha };
  }
  isDirty(path) {
    if (path)
      return this.dirtyPaths.has(normalizeClinicalModelPath(path));
    return this.dirtyPaths.size > 0;
  }
  /**
   * Serialize the active annotations back into file text.
   * ADL/ADLS → ADL2 text; `.t.json` → annotation-only patch of the stored JSON.
   */
  exportAnnotatedFile(path) {
    const file = this.getFile(path);
    if (!file)
      return void 0;
    const lower = path.toLowerCase();
    if (lower.endsWith(".t.json")) {
      const docs = /* @__PURE__ */ new Map();
      for (const id of listTemplateJsonArchetypeIds(file.content)) {
        const res = this.repository.get(id) ?? this.repository.getTemplate(id);
        docs.set(id, res ? getResourceDocumentation(res) : void 0);
      }
      return patchTemplateJsonAnnotations(file.content, docs);
    }
    if (/\.(adl|adls)$/i.test(path)) {
      const id = file.loadResult?.archetypeId;
      if (!id)
        return file.content;
      const res = this.repository.get(id) ?? this.repository.getTemplate(id);
      if (!res)
        return file.content;
      return serializeAnnotatedResource(res);
    }
    return file.content;
  }
  /** Persist annotated content for `path` back into the workspace (marks dirty). */
  persistAnnotatedFile(path) {
    const text = this.exportAnnotatedFile(path);
    if (text === void 0)
      return void 0;
    return this.updateFileContent(path, text);
  }
  /** Load entries extracted from a ZIP (same filter as GitHub loader). */
  loadFromZipEntries(entries) {
    const batch = entries.filter((e) => isClinicalModelPath(e.path)).map((e) => ({
      path: normalizeClinicalModelPath(e.path),
      content: e.content
    }));
    return this.addFiles(batch);
  }
};

// parser/copy_original_annotations.ts
function copyItemId(item) {
  return `${item.ownerId ?? ""}
${item.path}
${item.key}`;
}
function listCopyItemsFromDocumentation(doc, sourceLanguage, targetLanguage, ownerId) {
  if (!doc || !sourceLanguage || !targetLanguage)
    return [];
  if (sourceLanguage === targetLanguage)
    return [];
  const src = doc[sourceLanguage];
  if (!src)
    return [];
  const items = [];
  for (const path of Object.keys(src).sort((a, b) => a.localeCompare(b))) {
    const keys = src[path] ?? {};
    for (const key of Object.keys(keys).sort((a, b) => a.localeCompare(b))) {
      const value = keys[key] ?? "";
      if (!value.trim())
        continue;
      const existing = doc[targetLanguage]?.[path]?.[key];
      items.push({
        path,
        key,
        family: annotationFamily(key),
        value,
        ownerId,
        existingTargetValue: existing
      });
    }
  }
  return items;
}
function groupCopyItemsByFamily(items) {
  const byFamily = /* @__PURE__ */ new Map();
  for (const item of items) {
    const list = byFamily.get(item.family) ?? [];
    list.push(item);
    byFamily.set(item.family, list);
  }
  const known = listFamilies(void 0);
  const families = [
    ...known.filter((f) => byFamily.has(f)),
    ...[...byFamily.keys()].filter((f) => !known.includes(f)).sort()
  ];
  return families.map((family) => ({
    family,
    items: byFamily.get(family) ?? []
  }));
}
function defaultCopySelection(items) {
  return new Set(
    items.filter((item) => isLanguageIndependentFamily(item.family)).map(copyItemId)
  );
}
function applyCopyItems(resource, items, targetLanguage) {
  if (!targetLanguage)
    return 0;
  for (const item of items) {
    setPathAnnotation(
      resource,
      item.path,
      item.key,
      item.value,
      targetLanguage
    );
  }
  return items.length;
}

// examples/taaat-app/src/family_store.ts
var FAMILY_STORE_KEY = "ehrtslib-taaat-families-v2";
var LEGACY_PALETTE_KEY = "ehrtslib-taaat-palette-v1";
function defaultAutomationFavourites() {
  return [
    {
      key: "a.id",
      values: ["tobacco_user", "tobacco_details"]
    },
    {
      key: "a.rule",
      values: ["tobacco_user = 'Y' implies exists THIS"]
    },
    {
      key: "a.rule.adl",
      values: ["tobacco_user = 'Y' implies exists tobacco_details"]
    },
    {
      key: "a.rule.adl2",
      values: [
        "check tobacco_user = 'Y' implies defined (tobacco_details)"
      ]
    },
    {
      key: "a.rule.cambio-style",
      values: [
        "tobacco_user == 'Y' ASSIGN tobacco_details.hidden = false OTHERWISE tobacco_details.hidden = true"
      ]
    },
    {
      key: "a.rule.better-style",
      values: [
        "tobacco_user = 'Y' THEN tobacco_details show OTHERWISE tobacco_details hide"
      ]
    }
  ];
}
function defaultUnprefixedFavourites() {
  return [
    { key: "comment", values: [] },
    { key: "design note", values: [] },
    { key: "requirements note", values: [] },
    { key: "ui", values: ["passthrough"] },
    { key: "medline ref", values: [] }
  ];
}
function defaultFamilyStore() {
  return {
    extraFamilies: [],
    palettes: {
      [UNPREFIXED_FAMILY]: defaultUnprefixedFavourites(),
      "a.": defaultAutomationFavourites()
    }
  };
}
function asFavouriteEntry(raw) {
  if (typeof raw !== "object" || raw === null)
    return void 0;
  const rec = raw;
  const key = typeof rec.key === "string" ? rec.key.trim() : "";
  if (!key)
    return void 0;
  const values = [];
  if (Array.isArray(rec.values)) {
    for (const v of rec.values) {
      if (v == null)
        continue;
      const s = String(v).trim();
      if (s && !values.includes(s))
        values.push(s);
    }
  } else if (typeof rec.value === "string" && rec.value.trim()) {
    values.push(rec.value.trim());
  }
  return { key, values };
}
function normalizeStore(raw) {
  const extra = [
    ...new Set(
      raw.extraFamilies.map((f) => f.trim()).filter((f) => f.length > 0)
    )
  ];
  const palettes = {};
  for (const [family, entries] of Object.entries(raw.palettes ?? {})) {
    if (family === L10N_FAMILY)
      continue;
    const seen = /* @__PURE__ */ new Set();
    const list = [];
    for (const e of entries ?? []) {
      if (seen.has(e.key))
        continue;
      seen.add(e.key);
      list.push({ key: e.key, values: [...e.values] });
    }
    palettes[family] = list;
  }
  return { extraFamilies: extra, palettes };
}
function withDefaultPalettes(store) {
  const palettes = { ...store.palettes };
  if (!palettes[UNPREFIXED_FAMILY]?.length) {
    palettes[UNPREFIXED_FAMILY] = defaultUnprefixedFavourites();
  }
  if (!palettes["a."]?.length) {
    palettes["a."] = defaultAutomationFavourites();
  }
  return { extraFamilies: store.extraFamilies, palettes };
}
function migrateLegacyPalette(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed))
      return void 0;
    const palettes = {};
    for (const item of parsed) {
      const entry = asFavouriteEntry(item);
      if (!entry)
        continue;
      const family = annotationFamily(entry.key);
      if (family === L10N_FAMILY)
        continue;
      palettes[family] ??= [];
      const existing = palettes[family].find((e) => e.key === entry.key);
      if (existing) {
        for (const v of entry.values) {
          if (!existing.values.includes(v))
            existing.values.push(v);
        }
      } else {
        palettes[family].push(entry);
      }
    }
    return { extraFamilies: [], palettes };
  } catch {
    return void 0;
  }
}
function loadFamilyStore(storage = localStorage) {
  try {
    const v2 = storage.getItem(FAMILY_STORE_KEY);
    if (v2) {
      const parsed = JSON.parse(v2);
      return withDefaultPalettes(normalizeStore(coerceStore(parsed)));
    }
    const v1 = storage.getItem(LEGACY_PALETTE_KEY);
    if (v1) {
      const migrated = migrateLegacyPalette(v1);
      if (migrated)
        return withDefaultPalettes(normalizeStore(migrated));
    }
  } catch {
  }
  return defaultFamilyStore();
}
function coerceStore(parsed) {
  if (Array.isArray(parsed)) {
    return migrateLegacyPalette(JSON.stringify(parsed)) ?? defaultFamilyStore();
  }
  if (typeof parsed !== "object" || parsed === null) {
    return defaultFamilyStore();
  }
  const rec = parsed;
  const extraFamilies = Array.isArray(rec.extraFamilies) ? rec.extraFamilies.filter((f) => typeof f === "string") : [];
  const palettes = {};
  const rawPalettes = rec.palettes;
  if (rawPalettes && typeof rawPalettes === "object") {
    for (const [family, entries] of Object.entries(
      rawPalettes
    )) {
      if (!Array.isArray(entries))
        continue;
      palettes[family] = entries.map(asFavouriteEntry).filter((e) => !!e);
    }
  }
  return { extraFamilies, palettes };
}
function saveFamilyStore(store, storage = localStorage) {
  storage.setItem(FAMILY_STORE_KEY, JSON.stringify(normalizeStore(store)));
}
function parseFamilyStoreJson(text) {
  const parsed = JSON.parse(text);
  if (parsed == null || typeof parsed !== "object") {
    throw new Error("Families file must be a JSON object or array");
  }
  if (Array.isArray(parsed) && parsed.length === 0) {
    throw new Error("No valid family favourites");
  }
  const store = withDefaultPalettes(normalizeStore(coerceStore(parsed)));
  const hasEntries = Object.values(store.palettes).some((e) => e.length > 0) || store.extraFamilies.length > 0;
  if (!hasEntries)
    throw new Error("No valid family favourites");
  return store;
}
function exportFamilyStoreJson(store) {
  return JSON.stringify(normalizeStore(store), null, 2);
}
function favouritesForFamily(store, family) {
  if (family === L10N_FAMILY)
    return [];
  return store.palettes[family] ?? [];
}
function upsertFavourite(store, family, key, value) {
  if (family === L10N_FAMILY)
    return store;
  const palettes = { ...store.palettes };
  const entries = [...palettes[family] ?? []];
  const i = entries.findIndex((e) => e.key === key);
  const nextValue = value?.trim() || void 0;
  if (i >= 0) {
    const values = [...entries[i].values];
    if (nextValue && !values.includes(nextValue))
      values.push(nextValue);
    entries[i] = { key, values };
  } else {
    entries.push({ key, values: nextValue ? [nextValue] : [] });
  }
  palettes[family] = entries;
  return { ...store, palettes };
}
function removeFavourite(store, family, key) {
  const palettes = { ...store.palettes };
  palettes[family] = (palettes[family] ?? []).filter((e) => e.key !== key);
  return { ...store, palettes };
}
function addExtraFamily(store, family) {
  if (family === L10N_FAMILY || family === UNPREFIXED_FAMILY || KNOWN_FAMILIES.includes(family)) {
    return store;
  }
  if (store.extraFamilies.includes(family))
    return store;
  return {
    ...store,
    extraFamilies: [...store.extraFamilies, family]
  };
}
function removeExtraFamily(store, family) {
  const palettes = { ...store.palettes };
  delete palettes[family];
  return {
    extraFamilies: store.extraFamilies.filter((f) => f !== family),
    palettes
  };
}

// examples/taaat-app/src/examples.ts
var TAAAT_EXAMPLES = [
  {
    id: "accident-report-vitals",
    label: "Accident report + vital signs (Ehrlibs)",
    url: "https://github.com/Ehrlibs/openEHR-model-examples/blob/main/local/theme-packs/sport-event-details/templates/Accident%20report%20including%20vital%20signs.t.json",
    kind: "template"
  },
  {
    id: "simple-diagnose-and-vitals",
    label: "Simple diagnose and vitals (Ehrlibs)",
    url: "https://github.com/Ehrlibs/openEHR-model-examples/blob/main/local/theme-packs/simple-diagnose-and-vitals/simple-diagnose-and-vitals.t.json",
    kind: "template"
  },
  {
    id: "mdt-lung",
    label: "MDT Lung cancer (Region Stockholm)",
    url: "https://github.com/regionstockholm/CKM-mirror-via-modellbibliotek/blob/MultiDiciplinery_Tumor_meetings/local/Diagnostic_MDT_Lung_cancer.t.json",
    kind: "template"
  },
  {
    id: "composition-review",
    label: "COMPOSITION.review (Region Stockholm)",
    url: "https://github.com/regionstockholm/CKM-mirror-via-modellbibliotek/blob/main/local/archetypes/composition/openEHR-EHR-COMPOSITION.review.v0.adl",
    kind: "archetype"
  }
];
var DEFAULT_TEMPLATE_EXAMPLE_ID = "accident-report-vitals";
var DEFAULT_ARCHETYPE_EXAMPLE_ID = "composition-review";
function examplesForKind(kind) {
  return TAAAT_EXAMPLES.filter((e) => e.kind === kind);
}
function getExample(id, kind) {
  return TAAAT_EXAMPLES.find(
    (e) => e.id === id && (kind == null || e.kind === kind)
  );
}
function exampleMatchingUrl(url, kind) {
  const trimmed = url.trim();
  if (!trimmed)
    return void 0;
  return TAAAT_EXAMPLES.find(
    (e) => e.url === trimmed && (kind == null || e.kind === kind)
  );
}
function defaultExampleUrl(kind) {
  const id = kind === "archetype" ? DEFAULT_ARCHETYPE_EXAMPLE_ID : DEFAULT_TEMPLATE_EXAMPLE_ID;
  return getExample(id, kind)?.url ?? examplesForKind(kind)[0]?.url ?? "";
}

// examples/taaat-app/src/outline-tree.ts
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function depthOf(path) {
  if (!path || path === "/")
    return 0;
  return path.split("/").filter(Boolean).length;
}
function visiblePills(pills, enabledLanguages2, enabledFamilies2) {
  return pills.filter(
    (p) => enabledLanguages2.has(p.language) && enabledFamilies2.has(p.family)
  );
}
function pillHtml(pill, originalLanguage) {
  const fill = familyFillColor(pill.family);
  const outline = languageOutlineColor(pill.language);
  const isOriginal = Boolean(
    originalLanguage && pill.language === originalLanguage
  );
  const title = `${pill.language} / ${pill.key} = ${pill.value}${isOriginal ? " (original language)" : ""}`;
  const origClass = isOriginal ? " is-original" : "";
  return `<span class="ann-pill${origClass}" title="${escapeHtml(title)}" style="background:${fill};border-color:${outline}">
    <span class="ann-pill-lang">${escapeHtml(pill.language)}</span>
    <span class="ann-pill-key">${escapeHtml(pill.key)}</span>
    <span class="ann-pill-val">${escapeHtml(pill.value)}</span>
  </span>`;
}
function renderOutline(options) {
  const { container, tree, doc, selectedPath, filterText: filterText2, onSelect } = options;
  const scroll = container.scrollTop;
  container.innerHTML = "";
  const list = document.createElement("div");
  list.className = "outline-list";
  const q = filterText2.trim().toLowerCase();
  const nodes = flattenDefinitionTree(tree);
  let shown = 0;
  for (const node of nodes) {
    const hay = `${node.label} ${node.rmType ?? ""} ${node.archetypeRef ?? ""} ${node.path}`.toLowerCase();
    if (q && !hay.includes(q))
      continue;
    shown++;
    const row = document.createElement("button");
    row.type = "button";
    row.className = "outline-row";
    if (node.path === selectedPath)
      row.classList.add("is-selected");
    if (node.isArchetypeRoot)
      row.classList.add("is-archetype-root");
    row.style.setProperty("--depth", String(depthOf(node.path)));
    const ownerDoc = options.documentationForNode?.(node) ?? doc;
    const pills = visiblePills(
      pillsAtPath(ownerDoc, annotationPathOf(node)),
      options.enabledLanguages,
      options.enabledFamilies
    );
    const rm = node.rmType ? `<span class="rm-chip">${escapeHtml(node.rmType)}</span>` : "";
    row.innerHTML = `
      <span class="outline-main">
        <span class="outline-name">${escapeHtml(node.label)}</span>
        ${rm}
      </span>
      <span class="outline-pills">${pills.map((p) => pillHtml(p, options.originalLanguage)).join("")}</span>
    `;
    row.addEventListener("click", () => onSelect(node));
    list.appendChild(row);
  }
  if (!shown) {
    const empty = document.createElement("p");
    empty.className = "tree-empty";
    empty.textContent = q ? "No nodes match the filter." : "Empty definition tree.";
    container.appendChild(empty);
    return;
  }
  container.appendChild(list);
  container.scrollTop = scroll;
}

// parser/l10n_annotation_generate.ts
function l10nAnnotationKey(language) {
  return `L10n.${language}`;
}
function isL10nKey(key) {
  return /^L10n\./i.test(key);
}
function countArchetypeRefs(nodes) {
  const counts = /* @__PURE__ */ new Map();
  for (const node of nodes) {
    const ref = node.archetypeRef?.trim();
    if (!ref)
      continue;
    counts.set(ref, (counts.get(ref) ?? 0) + 1);
  }
  return counts;
}
function eligibleNodes(nodes, repeatedOnly) {
  if (!repeatedOnly) {
    return nodes.filter((n) => n.path && n.localizedNames);
  }
  const counts = countArchetypeRefs(nodes);
  return nodes.filter((n) => {
    if (!n.path || !n.localizedNames)
      return false;
    const ref = n.archetypeRef?.trim();
    return !!ref && (counts.get(ref) ?? 0) > 1;
  });
}
function proposeL10nWrites(doc, nodes, options) {
  const bags = [...new Set(
    options.languageBags.map((l) => l.trim()).filter(Boolean)
  )];
  if (!bags.length)
    return [];
  const repeatedOnly = options.repeatedOccurrencesOnly !== false;
  const writes = [];
  for (const node of eligibleNodes(nodes, repeatedOnly)) {
    const names = node.localizedNames ?? {};
    for (const [lang, text] of Object.entries(names)) {
      const value = text?.trim();
      if (!value)
        continue;
      const key = l10nAnnotationKey(lang);
      if (!isL10nKey(key))
        continue;
      const targetBags = options.copyToAllLanguageBags === false ? bags.filter((b) => b.toLowerCase() === lang.toLowerCase()) : bags;
      if (!targetBags.length)
        continue;
      for (const bag of targetBags) {
        const existing = doc?.[bag]?.[node.path]?.[key];
        if (existing === void 0) {
          writes.push({
            languageBag: bag,
            path: node.path,
            key,
            value,
            kind: "add"
          });
          continue;
        }
        if (existing === value) {
          writes.push({
            languageBag: bag,
            path: node.path,
            key,
            value,
            kind: "unchanged",
            existingValue: existing
          });
          continue;
        }
        writes.push({
          languageBag: bag,
          path: node.path,
          key,
          value,
          kind: "conflict",
          existingValue: existing
        });
      }
    }
  }
  return writes;
}

// examples/taaat-app/src/sl.ts
function slEl(tag, props = {}) {
  const el = document.createElement(tag);
  applySl(el, props);
  return el;
}
function applySl(el, props) {
  for (const [k, v] of Object.entries(props)) {
    if (v === void 0)
      continue;
    if (k === "className" || k === "class")
      el.className = String(v);
    else if (k === "text")
      el.textContent = String(v);
    else if (k === "html")
      el.innerHTML = String(v);
    else if (k === "style" && typeof v === "string") {
      el.setAttribute("style", v);
    } else {
      el[k] = v;
    }
  }
}
function slValue(el) {
  if (!el)
    return "";
  return String(el.value ?? "");
}

// examples/taaat-app/src/inspector.ts
function createInspectorState() {
  return {
    overwriteL10n: false,
    repeatedOnly: true,
    copyToAllBags: true,
    lastWrites: [],
    openFamilies: /* @__PURE__ */ new Set([L10N_FAMILY, "a.", UNPREFIXED_FAMILY])
  };
}
function escapeHtml2(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function familyHelp(family) {
  if (family === L10N_FAMILY) {
    return `Better/AD workaround for repeated renamed nodes in ADL 1.4 OPT: key <code>L10n.{lang}</code> = translated occurrence name. Generation copies those keys into every language bag and never touches the definition tree. <a href="https://discourse.openehr.org/t/limitation-preventing-multilingual-repeated-parts-in-the-opt-operational-template-export-format/2760" target="_blank" rel="noopener">discourse #2760</a>`;
  }
  if (family === "a.") {
    return `Automation / UI-hint namespace (letter \u201Ca\u201D from \u201Cautomation\u201D). These keys are language-independent: maintain them in the original language, then use <strong>Copy original to\u2026</strong> when an export needs another language bag. Favourites below follow the tobacco-use examples on <a href="https://discourse.openehr.org/t/agreeing-on-optional-user-interface-hints-in-templates/2406/19" target="_blank" rel="noopener">discourse #2406/19</a>: <code>a.id</code>, <code>a.rule</code>, <code>a.rule.adl</code>, <code>a.rule.adl2</code>, Cambio- and Better-style rules.`;
  }
  if (family === UNPREFIXED_FAMILY) {
    return `Keys without a dotted prefix (<code>comment</code>, <code>design note</code>, <code>ui</code>, \u2026). Favourites for this family are stored in this browser.`;
  }
  return `Keys prefixed with <code>${escapeHtml2(family)}</code>. Favourites for this family are stored in this browser.`;
}
function writeBagsFor(opts) {
  const bags = opts.languages.filter((l) => opts.enabledLanguages.has(l));
  return bags.length ? bags : opts.languages;
}
function setOnEnabledBags(resource, path, key, value, bags) {
  for (const lang of bags) {
    setPathAnnotation(resource, path, key, value, lang);
  }
}
function defaultKeyForFamily(family, languages) {
  if (family === UNPREFIXED_FAMILY)
    return "comment";
  if (family === L10N_FAMILY) {
    const lang = languages[0] ?? "en";
    return `L10n.${lang}`;
  }
  if (family === "a.")
    return "a.id";
  return `${family}key`;
}
function displayBagsForFamily(family, languages, enabledLanguages2, originalLanguage) {
  let bags = languages.filter((l) => enabledLanguages2.has(l));
  const logic = isLanguageIndependentFamily(family);
  if (logic && originalLanguage) {
    if (!bags.includes(originalLanguage))
      bags = [originalLanguage, ...bags];
  }
  bags = orderLanguagesWithOriginal(bags, originalLanguage);
  if (!bags.length) {
    bags = orderLanguagesWithOriginal(languages, originalLanguage);
  }
  return bags;
}
function renderRowsForFamily(opts, family, body) {
  const {
    resource,
    node,
    doc,
    languages,
    enabledLanguages: enabledLanguages2,
    originalLanguage,
    onChange
  } = opts;
  if (!resource || !node) {
    const hint = document.createElement("p");
    hint.className = "muted";
    hint.textContent = "Select a node to edit keys on this family.";
    body.appendChild(hint);
    return;
  }
  const path = annotationPathOf(node);
  const displayBags = displayBagsForFamily(
    family,
    languages,
    enabledLanguages2,
    originalLanguage
  );
  const logicFamily = isLanguageIndependentFamily(family);
  const addBags = logicFamily && originalLanguage ? [originalLanguage] : displayBags;
  const pills = pillsAtPath(doc, path).filter((p) => p.family === family);
  const keys = [...new Set(pills.map((p) => p.key))];
  const table = document.createElement("table");
  table.className = "family-table";
  table.innerHTML = `<thead><tr><th>Key</th>${displayBags.map((l) => {
    const isOrig = Boolean(originalLanguage && l === originalLanguage);
    const origClass = isOrig ? " is-original" : "";
    const title = isOrig ? ' title="Original language"' : "";
    return `<th${title}><span class="lang-swatch${origClass}" style="border-color:${languageOutlineColor(l)}"></span>${escapeHtml2(l)}</th>`;
  }).join("")}<th></th></tr></thead><tbody></tbody>`;
  const tbody = table.querySelector("tbody");
  const addRow = (key) => {
    const tr = document.createElement("tr");
    const keyTd = document.createElement("td");
    const keyInp = slEl("sl-input", {
      className: "ann-key",
      size: "small",
      value: key
    });
    keyTd.appendChild(keyInp);
    tr.appendChild(keyTd);
    const values = {};
    for (const lang of displayBags) {
      const td = document.createElement("td");
      const copyOnly = Boolean(
        logicFamily && originalLanguage && lang !== originalLanguage
      );
      const inp = slEl("sl-input", {
        size: "small",
        value: getPathAnnotations(doc, path, lang)[key] ?? "",
        style: `border-left: 3px solid ${languageOutlineColor(lang)}`
      });
      if (copyOnly) {
        inp.disabled = true;
        inp.title = "Language-independent key \u2014 edit in the original language, then copy";
      }
      values[lang] = inp;
      td.appendChild(inp);
      tr.appendChild(td);
    }
    const delTd = document.createElement("td");
    const del = slEl("sl-button", {
      variant: "text",
      size: "small",
      text: "\xD7"
    });
    del.title = logicFamily ? "Remove this key from the original language and any copied bags" : "Remove this key from enabled language bags";
    del.addEventListener("click", () => {
      const k = keyInp.value.trim() || key;
      for (const lang of displayBags) {
        removePathAnnotation(resource, path, k, lang);
      }
      onChange();
    });
    delTd.appendChild(del);
    tr.appendChild(delTd);
    const writableBags = (bags) => bags.filter(
      (lang) => !(logicFamily && originalLanguage && lang !== originalLanguage)
    );
    const commit = () => {
      const nextKey = keyInp.value.trim();
      if (!nextKey)
        return;
      const mutate = writableBags(displayBags);
      if (nextKey !== key) {
        for (const lang of displayBags) {
          removePathAnnotation(resource, path, key, lang);
        }
      }
      for (const lang of mutate) {
        setPathAnnotation(
          resource,
          path,
          nextKey,
          values[lang].value,
          lang
        );
      }
      onChange();
    };
    keyInp.addEventListener("sl-change", commit);
    for (const [lang, inp] of Object.entries(values)) {
      if (logicFamily && originalLanguage && lang !== originalLanguage) {
        continue;
      }
      inp.addEventListener("sl-change", commit);
    }
    tbody.appendChild(tr);
  };
  for (const key of keys)
    addRow(key);
  if (!keys.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No keys in this family on the selected node.";
    body.appendChild(empty);
  } else {
    body.appendChild(table);
  }
  const addBtn = slEl("sl-button", {
    variant: "default",
    size: "small",
    text: "Add key"
  });
  addBtn.addEventListener("click", () => {
    if (!addBags.length)
      return;
    const defaultKey = defaultKeyForFamily(family, languages);
    let next = defaultKey;
    let n = 2;
    while (addBags.some((l) => getPathAnnotations(doc, path, l)[next] !== void 0)) {
      next = `${defaultKey}-${n++}`;
    }
    setOnEnabledBags(resource, path, next, "", addBags);
    onChange();
  });
  body.appendChild(addBtn);
}
function renderL10nGenerate(opts, body) {
  const box = document.createElement("div");
  box.className = "l10n-generate";
  const heading = document.createElement("h4");
  heading.textContent = "Generate L10n annotations";
  const help = document.createElement("p");
  help.className = "muted";
  help.innerHTML = "Writes only <code>L10n.*</code> keys from names already present as <code>L10n.{lang}</code> on repeated archetype occurrences. Other families and the constraint tree are left alone.";
  box.append(heading, help);
  const flags = [
    {
      field: "repeatedOnly",
      label: "Repeated archetype occurrences only"
    },
    {
      field: "copyToAllBags",
      label: "Copy into every language bag"
    },
    {
      field: "overwriteL10n",
      label: "Overwrite existing L10n.* values that differ"
    }
  ];
  for (const flag of flags) {
    const cb = slEl("sl-checkbox", {
      checked: opts.state[flag.field],
      text: flag.label
    });
    cb.addEventListener("sl-change", () => {
      opts.state[flag.field] = cb.checked;
    });
    box.appendChild(cb);
  }
  const actions = document.createElement("div");
  actions.className = "gen-actions";
  const applyBtn = slEl("sl-button", {
    variant: "primary",
    size: "small",
    text: "Apply L10n",
    disabled: !opts.tree || !opts.resource
  });
  const previewBtn = slEl("sl-button", {
    variant: "default",
    size: "small",
    text: "Preview writes",
    disabled: !opts.tree
  });
  actions.append(previewBtn, applyBtn);
  box.appendChild(actions);
  const preview = document.createElement("div");
  preview.className = "gen-preview";
  box.appendChild(preview);
  const run = (apply) => {
    if (!opts.tree || !opts.resource)
      return;
    const getDoc = opts.documentationForNode ?? (() => opts.doc);
    const viewDoc = documentationViewForTree(opts.tree, getDoc);
    const sources = l10nSourcesFromTree(opts.tree, viewDoc);
    const writes = proposeL10nWrites(viewDoc, sources, {
      languageBags: opts.languages,
      overwrite: opts.state.overwriteL10n,
      repeatedOccurrencesOnly: opts.state.repeatedOnly,
      copyToAllLanguageBags: opts.state.copyToAllBags
    });
    opts.state.lastWrites = writes;
    if (apply) {
      for (const w of writes) {
        if (w.kind === "unchanged")
          continue;
        if (w.kind === "conflict" && !opts.state.overwriteL10n)
          continue;
        if (!/^L10n\./i.test(w.key))
          continue;
        const targetNode = flattenDefinitionTree(opts.tree).find(
          (n) => n.path === w.path
        );
        const owner = targetNode && opts.resourceForNode ? opts.resourceForNode(targetNode) : opts.resource;
        if (!owner)
          continue;
        const writePath = targetNode ? annotationPathOf(targetNode) : w.path;
        setPathAnnotation(owner, writePath, w.key, w.value, w.languageBag);
      }
      opts.onChange();
      return;
    }
    paintPreview(preview, writes);
  };
  previewBtn.addEventListener("click", () => run(false));
  applyBtn.addEventListener("click", () => run(true));
  if (opts.state.lastWrites.length) {
    paintPreview(preview, opts.state.lastWrites);
  }
  body.appendChild(box);
}
function paintPreview(el, writes) {
  const add = writes.filter((w) => w.kind === "add").length;
  const same = writes.filter((w) => w.kind === "unchanged").length;
  const conflict = writes.filter((w) => w.kind === "conflict").length;
  const rows = writes.filter((w) => w.kind !== "unchanged").slice(0, 40);
  el.innerHTML = `
    <p class="gen-counts">add ${add} \xB7 unchanged ${same} \xB7 conflict ${conflict}</p>
    <table class="gen-table">
      <thead><tr><th>kind</th><th>bag</th><th>key</th><th>value</th></tr></thead>
      <tbody>
        ${rows.map(
    (w) => `<tr class="kind-${w.kind}"><td>${w.kind}</td><td>${escapeHtml2(w.languageBag)}</td><td>${escapeHtml2(w.key)}</td><td>${escapeHtml2(w.value)}</td></tr>`
  ).join("")}
      </tbody>
    </table>
  `;
}
function renderFamilyFavourites(opts, family, body) {
  if (family === L10N_FAMILY)
    return;
  const box = document.createElement("div");
  box.className = "family-favourites";
  const heading = document.createElement("h4");
  heading.textContent = "Favourites";
  const hint = document.createElement("p");
  hint.className = "muted";
  hint.textContent = isLanguageIndependentFamily(family) ? "Saved in this browser. Apply writes onto the original-language bag; copy to other bags with Copy original to\u2026" : "Saved in this browser. Apply writes the key (and the selected value, if any) onto the selected node in every enabled language bag.";
  box.append(heading, hint);
  const entries = favouritesForFamily(opts.familyStore, family);
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "muted";
    empty.textContent = "No favourites in this family yet.";
    box.appendChild(empty);
  }
  const canApply = Boolean(opts.resource && opts.node);
  const writeBags = isLanguageIndependentFamily(family) && opts.originalLanguage ? [opts.originalLanguage] : writeBagsFor(opts);
  for (const entry of entries) {
    const row = document.createElement("div");
    row.className = "fav-row";
    const keyEl = document.createElement("code");
    keyEl.className = "fav-key";
    keyEl.textContent = entry.key;
    row.appendChild(keyEl);
    let valueSelect;
    if (entry.values.length) {
      valueSelect = slEl("sl-select", {
        size: "small",
        hoist: true,
        className: "fav-values",
        value: entry.values[0]
      });
      valueSelect.setAttribute("aria-label", `Values for ${entry.key}`);
      for (const value of entry.values) {
        const opt = document.createElement("sl-option");
        opt.value = value;
        opt.textContent = value;
        valueSelect.appendChild(opt);
      }
      row.appendChild(valueSelect);
    }
    const apply = slEl("sl-button", {
      size: "small",
      variant: "default",
      text: "Apply",
      disabled: !canApply || !writeBags.length
    });
    apply.title = canApply ? "Apply to selected node" : "Select a tree node first";
    apply.addEventListener("click", () => {
      if (!opts.resource || !opts.node || !writeBags.length)
        return;
      const value = valueSelect ? slValue(valueSelect) : "";
      setOnEnabledBags(
        opts.resource,
        annotationPathOf(opts.node),
        entry.key,
        value,
        writeBags
      );
      opts.onChange();
    });
    const remove = slEl("sl-button", {
      size: "small",
      variant: "text",
      text: "\xD7"
    });
    remove.title = "Remove favourite key";
    remove.addEventListener("click", () => {
      opts.onFamilyStoreChange(
        removeFavourite(opts.familyStore, family, entry.key)
      );
    });
    row.append(apply, remove);
    box.appendChild(row);
  }
  const add = document.createElement("div");
  add.className = "fav-add";
  const keyInp = slEl("sl-input", {
    size: "small",
    placeholder: family === UNPREFIXED_FAMILY ? "Key" : "Key (id or a.id)",
    className: "fav-add-key"
  });
  const valInp = slEl("sl-input", {
    size: "small",
    placeholder: "Value (optional; adds to this key\u2019s list)",
    className: "fav-add-value"
  });
  const addBtn = slEl("sl-button", {
    size: "small",
    variant: "default",
    text: "Add favourite"
  });
  addBtn.addEventListener("click", () => {
    const qualified = qualifyKeyForFamily(slValue(keyInp), family);
    if (!qualified) {
      keyInp.setAttribute(
        "help-text",
        family === UNPREFIXED_FAMILY ? "Use an unprefixed key, or pick another family." : `Key must belong to ${family}`
      );
      return;
    }
    opts.onFamilyStoreChange(
      upsertFavourite(opts.familyStore, family, qualified, slValue(valInp))
    );
  });
  add.append(keyInp, valInp, addBtn);
  box.appendChild(add);
  const isKnown = KNOWN_FAMILIES.includes(family);
  const isExtra = opts.familyStore.extraFamilies.includes(family);
  if (!isKnown && isExtra) {
    const removeFam = slEl("sl-button", {
      size: "small",
      variant: "text",
      text: "Remove family",
      className: "fav-remove-family"
    });
    removeFam.addEventListener("click", () => {
      opts.onFamilyStoreChange(removeExtraFamily(opts.familyStore, family));
    });
    box.appendChild(removeFam);
  }
  body.appendChild(box);
}
function renderInspector(opts) {
  const { host, doc, node, state, familyStore: familyStore2 } = opts;
  const families = listFamilies(doc, familyStore2.extraFamilies);
  host.innerHTML = "";
  for (const family of families) {
    const details = slEl("sl-details", {
      className: "family-acc",
      open: state.openFamilies.has(family)
    });
    details.dataset.family = family;
    details.addEventListener("sl-show", () => {
      state.openFamilies.add(family);
    });
    details.addEventListener("sl-hide", () => {
      state.openFamilies.delete(family);
    });
    const summary = document.createElement("span");
    summary.slot = "summary";
    summary.className = "family-summary";
    const count = node ? pillsAtPath(doc, annotationPathOf(node)).filter(
      (p) => p.family === family
    ).length : 0;
    summary.innerHTML = `
      <span class="family-swatch" style="background:${familyFillColor(family)}"></span>
      <span>${escapeHtml2(familyLegendLabel(family))}</span>
      <span class="family-count">${count}</span>
    `;
    const body = document.createElement("div");
    body.className = "family-acc-body";
    const help = document.createElement("p");
    help.className = "family-help";
    help.innerHTML = familyHelp(family);
    body.appendChild(help);
    renderRowsForFamily(opts, family, body);
    if (family === L10N_FAMILY) {
      renderL10nGenerate(opts, body);
    } else {
      renderFamilyFavourites(opts, family, body);
    }
    details.append(summary, body);
    host.appendChild(details);
  }
}

// examples/taaat-app/src/copy-dialog.ts
function escapeHtml3(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function itemLabel(item, target, showOwner) {
  const path = item.path || "(definition root)";
  const owner = showOwner && item.ownerId ? `${item.ownerId} \xB7 ` : "";
  let extra = "";
  if (item.existingTargetValue != null) {
    extra = item.existingTargetValue === item.value ? ` \u2014 ${target} already matches` : ` \u2014 ${target} currently \u201C${item.existingTargetValue}\u201D`;
  }
  return `${owner}${item.key} @ ${path} = ${item.value}${extra}`;
}
function mountCopyOriginalDialog(host) {
  const dialog = slEl("sl-dialog", {
    className: "copy-original-dialog"
  });
  dialog.id = "copy-original-dialog";
  dialog.label = "Copy original-language annotations";
  const body = document.createElement("div");
  body.className = "copy-dialog-body";
  dialog.appendChild(body);
  const cancel = slEl("sl-button", {
    variant: "default",
    size: "small",
    text: "Cancel"
  });
  cancel.slot = "footer";
  const apply = slEl("sl-button", {
    variant: "primary",
    size: "small",
    text: "Copy selected"
  });
  apply.slot = "footer";
  apply.id = "copy-original-apply";
  dialog.append(cancel, apply);
  let items = [];
  let selected = /* @__PURE__ */ new Set();
  let target = "";
  const setAll = (ids, on) => {
    for (const id of ids) {
      if (on)
        selected.add(id);
      else
        selected.delete(id);
    }
  };
  const paint = () => {
    const source = host.sourceLanguage() ?? "";
    const targets = host.targetLanguages();
    if (!target || !targets.includes(target))
      target = targets[0] ?? "";
    items = target ? host.collectItems(target) : [];
    const knownIds = new Set(items.map(copyItemId));
    selected = new Set([...selected].filter((id) => knownIds.has(id)));
    body.innerHTML = "";
    const lead = document.createElement("p");
    lead.className = "copy-dialog-lead";
    lead.innerHTML = `Copy from original language <strong>${escapeHtml3(source || "?")}</strong> into another bag. Language-independent families such as <code>a.</code> are selected by default; natural-language keys stay unchecked.`;
    body.appendChild(lead);
    const targetRow = document.createElement("div");
    targetRow.className = "copy-target-row";
    const targetLabel = document.createElement("label");
    targetLabel.textContent = "Target language";
    const select = slEl("sl-select", {
      size: "small",
      hoist: true,
      className: "copy-target-select"
    });
    select.id = "copy-original-target";
    select.value = target;
    for (const lang of targets) {
      const opt = document.createElement("sl-option");
      opt.value = lang;
      opt.textContent = lang;
      select.appendChild(opt);
    }
    select.addEventListener("sl-change", () => {
      target = slValue(select);
      selected = defaultCopySelection(host.collectItems(target));
      paint();
    });
    targetRow.append(targetLabel, select);
    body.appendChild(targetRow);
    const globalBtns = document.createElement("div");
    globalBtns.className = "copy-select-bar";
    const allBtn = slEl("sl-button", {
      size: "small",
      variant: "default",
      text: "Select all"
    });
    allBtn.id = "copy-select-all";
    allBtn.addEventListener("click", () => {
      setAll(items.map(copyItemId), true);
      paint();
    });
    const noneBtn = slEl("sl-button", {
      size: "small",
      variant: "default",
      text: "Select none"
    });
    noneBtn.id = "copy-select-none";
    noneBtn.addEventListener("click", () => {
      selected.clear();
      paint();
    });
    const count = document.createElement("span");
    count.className = "muted";
    count.textContent = `${selected.size} of ${items.length} selected`;
    globalBtns.append(allBtn, noneBtn, count);
    body.appendChild(globalBtns);
    if (!targets.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "No other language bags on this model.";
      body.appendChild(empty);
      apply.disabled = true;
      return;
    }
    if (!items.length) {
      const empty = document.createElement("p");
      empty.className = "muted";
      empty.textContent = "The original language bag has no annotation values to copy.";
      body.appendChild(empty);
      apply.disabled = true;
      return;
    }
    apply.disabled = selected.size === 0;
    const showOwner = new Set(items.map((i) => i.ownerId ?? "")).size > 1;
    const groups = groupCopyItemsByFamily(items);
    for (const group of groups) {
      const details = document.createElement("sl-details");
      details.className = "copy-family";
      details.open = true;
      const ids = group.items.map(copyItemId);
      const nOn = ids.filter((id) => selected.has(id)).length;
      const summary = document.createElement("span");
      summary.slot = "summary";
      summary.className = "copy-family-summary";
      summary.innerHTML = `<span>${escapeHtml3(familyLegendLabel(group.family))}</span><span class="copy-family-count">${nOn}/${ids.length}</span>`;
      details.appendChild(summary);
      const famBar = document.createElement("div");
      famBar.className = "copy-select-bar copy-family-bar";
      const famAll = slEl("sl-button", {
        size: "small",
        variant: "text",
        text: "All in family"
      });
      famAll.dataset.family = group.family;
      famAll.addEventListener("click", () => {
        setAll(ids, true);
        paint();
      });
      const famNone = slEl("sl-button", {
        size: "small",
        variant: "text",
        text: "None in family"
      });
      famNone.dataset.family = group.family;
      famNone.addEventListener("click", () => {
        setAll(ids, false);
        paint();
      });
      famBar.append(famAll, famNone);
      details.appendChild(famBar);
      const list = document.createElement("div");
      list.className = "copy-item-list";
      for (const item of group.items) {
        const id = copyItemId(item);
        const cb = slEl("sl-checkbox", {
          checked: selected.has(id),
          text: itemLabel(item, target, showOwner)
        });
        cb.dataset.copyId = id;
        cb.addEventListener("sl-change", () => {
          if (cb.checked)
            selected.add(id);
          else
            selected.delete(id);
          apply.disabled = selected.size === 0;
          count.textContent = `${selected.size} of ${items.length} selected`;
          const on = ids.filter((fid) => selected.has(fid)).length;
          summary.querySelector(".copy-family-count").textContent = `${on}/${ids.length}`;
        });
        list.appendChild(cb);
      }
      details.appendChild(list);
      body.appendChild(details);
    }
  };
  cancel.addEventListener("click", () => dialog.hide());
  apply.addEventListener("click", () => {
    const chosen = items.filter((item) => selected.has(copyItemId(item)));
    if (!target || !chosen.length)
      return;
    host.applyItems(target, chosen);
    dialog.hide();
  });
  document.body.appendChild(dialog);
  return {
    dialog,
    open: () => {
      target = host.targetLanguages()[0] ?? "";
      items = target ? host.collectItems(target) : [];
      selected = defaultCopySelection(items);
      paint();
      dialog.label = `Copy original (${host.sourceLanguage() ?? "?"}) annotations`;
      dialog.show();
    }
  };
}

// parser/github_contents.ts
function apiHeaders(token) {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "ehrtslib-taaat",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  if (token)
    headers.Authorization = `Bearer ${token}`;
  return headers;
}
function encodeUtf8Base64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  const chunk = 32768;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}
function decodeUtf8Base64(b64) {
  const binary = atob(b64.replace(/\n/g, ""));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++)
    bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}
function contentsUrl(ref) {
  const path = ref.path.split("/").map(encodeURIComponent).join("/");
  const q = new URLSearchParams({ ref: ref.ref });
  return `https://api.github.com/repos/${ref.owner}/${ref.repo}/contents/${path}?${q}`;
}
async function getGitHubFileContents(ref, options) {
  const fetchFn = options?.fetch ?? globalThis.fetch;
  const res = await fetchFn(contentsUrl(ref), {
    headers: apiHeaders(options?.token)
  });
  if (!res.ok) {
    throw new Error(
      `GitHub contents ${ref.owner}/${ref.repo}/${ref.path}@${ref.ref}: ${res.status} ${res.statusText}`
    );
  }
  const json = await res.json();
  if (!json.sha || json.content == null) {
    throw new Error("GitHub contents response missing sha/content");
  }
  const encoding = json.encoding === "base64" ? "base64" : "utf-8";
  const content = encoding === "base64" ? decodeUtf8Base64(json.content) : json.content;
  return {
    path: json.path ?? ref.path,
    sha: json.sha,
    content,
    encoding,
    htmlUrl: json.html_url
  };
}
async function commitGitHubFile(input) {
  const fetchFn = input.fetch ?? globalThis.fetch;
  const path = input.ref.path.split("/").map(encodeURIComponent).join("/");
  const url = `https://api.github.com/repos/${input.ref.owner}/${input.ref.repo}/contents/${path}`;
  const res = await fetchFn(url, {
    method: "PUT",
    headers: {
      ...apiHeaders(input.token),
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      message: input.message,
      content: encodeUtf8Base64(input.content),
      sha: input.sha,
      branch: input.ref.ref
    })
  });
  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const err = await res.json();
      if (err.message)
        detail = `${detail}: ${err.message}`;
    } catch {
    }
    throw new Error(`GitHub commit failed: ${detail}`);
  }
  const json = await res.json();
  return {
    contentSha: json.content?.sha ?? "",
    commitSha: json.commit?.sha ?? "",
    htmlUrl: json.content?.html_url
  };
}
async function getGitHubAuthenticatedUser(token, options) {
  const fetchFn = options?.fetch ?? globalThis.fetch;
  const res = await fetchFn("https://api.github.com/user", {
    headers: apiHeaders(token)
  });
  if (!res.ok) {
    throw new Error(`GitHub auth failed: ${res.status} ${res.statusText}`);
  }
  const json = await res.json();
  if (!json.login)
    throw new Error("GitHub /user response missing login");
  return { login: json.login };
}

// examples/taaat-app/src/main.ts
var workspace = new ClinicalModelWorkspace();
var activeFilePath;
var activeResource;
var selectedNode;
var familyStore = loadFamilyStore();
var filterText = "";
var enabledLanguages = /* @__PURE__ */ new Set();
var enabledFamilies = /* @__PURE__ */ new Set();
var knownLanguages = /* @__PURE__ */ new Set();
var knownFamilies = /* @__PURE__ */ new Set();
var inspectorState = createInspectorState();
var GITHUB_TOKEN_KEY = "taaat-github-token";
var SOURCE_MODE_KEY = "taaat-source-mode";
var githubToken = sessionStorage.getItem(GITHUB_TOKEN_KEY) ?? void 0;
var githubLogin;
var $ = (id) => document.getElementById(id);
function getLoadMode() {
  const group = $("load-mode");
  return group?.value === "archetype" ? "archetype" : "template";
}
function getSourceMode() {
  const group = $("source-mode");
  return group?.value === "local" ? "local" : "github";
}
function applySourceMode(mode) {
  const group = $("source-mode");
  if (group)
    group.value = mode;
  const local = $("local-workflow");
  const github = $("github-workflow");
  if (local)
    local.hidden = mode !== "local";
  if (github)
    github.hidden = mode !== "github";
  sessionStorage.setItem(SOURCE_MODE_KEY, mode);
  setStatus(
    mode === "local" ? "Choose local .adl / .t.json files, then Download the annotated file." : "Pick an example or paste a GitHub URL. Token is optional for public read; required to commit."
  );
}
function setStatus(msg, isError = false) {
  const el = $("status-bar");
  if (!el)
    return;
  el.textContent = msg;
  el.variant = isError ? "danger" : "primary";
  el.open = true;
}
function listEditableFiles() {
  return workspace.listFiles().filter((f) => {
    const k = f.loadResult?.kind;
    return k === "archetype" || k === "template" || k === "template_json";
  }).map((f) => ({
    path: f.path,
    kind: f.loadResult?.kind ?? "?"
  }));
}
function refreshFileSelect() {
  const select = $("file-select");
  if (!select)
    return;
  const files = listEditableFiles();
  select.innerHTML = "";
  files.forEach((f, i) => {
    const opt = document.createElement("sl-option");
    opt.textContent = `${f.path} (${f.kind})`;
    select.appendChild(opt);
    opt.value = String(i);
  });
  const idx = files.findIndex((f) => f.path === activeFilePath);
  const nextIdx = idx >= 0 ? idx : files.length ? 0 : -1;
  if (nextIdx >= 0) {
    activeFilePath = files[nextIdx].path;
    select.value = String(nextIdx);
  } else {
    select.value = "";
  }
}
function loadActiveResource() {
  activeFilePath = workspace.getActivePath() ?? activeFilePath;
  if (!activeFilePath) {
    activeResource = void 0;
    return;
  }
  const file = workspace.getFile(activeFilePath);
  activeResource = resolveAnnotatedResource(
    workspace.repository,
    file?.loadResult
  );
}
function persistResourceToWorkspace() {
  if (!activeFilePath)
    return;
  workspace.persistAnnotatedFile(activeFilePath);
  updateGitHubActionState();
}
function resourcesForCopy() {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  const add = (res, id) => {
    if (!res || seen.has(res))
      return;
    seen.add(res);
    out.push({ id, resource: res });
  };
  add(activeResource, activeFilePath ?? "active");
  const tree = currentTree();
  if (tree) {
    for (const node of flattenDefinitionTree(tree)) {
      add(
        ownerForNode(node),
        node.overlayId ?? activeFilePath ?? "active"
      );
    }
  }
  return out;
}
function collectCopyItems(targetLanguage) {
  const source = currentOriginalLanguage();
  if (!source)
    return [];
  const items = [];
  for (const { id, resource } of resourcesForCopy()) {
    items.push(
      ...listCopyItemsFromDocumentation(
        getResourceDocumentation(resource),
        source,
        targetLanguage,
        id
      )
    );
  }
  return items;
}
function applyCopySelection(targetLanguage, items) {
  const byOwner = /* @__PURE__ */ new Map();
  for (const item of items) {
    const id = item.ownerId ?? "";
    const list = byOwner.get(id) ?? [];
    list.push(item);
    byOwner.set(id, list);
  }
  for (const { id, resource } of resourcesForCopy()) {
    const group = byOwner.get(id) ?? [];
    if (group.length)
      applyCopyItems(resource, group, targetLanguage);
  }
  const persistPaths = /* @__PURE__ */ new Set();
  if (activeFilePath)
    persistPaths.add(activeFilePath);
  for (const file of listEditableFiles()) {
    const loaded = workspace.getFile(file.path);
    const res = resolveAnnotatedResource(
      workspace.repository,
      loaded?.loadResult
    );
    if (res && resourcesForCopy().some((r) => r.resource === res)) {
      persistPaths.add(file.path);
    }
  }
  for (const path of persistPaths)
    workspace.persistAnnotatedFile(path);
  updateGitHubActionState();
  refreshWorkspace();
  setStatus(
    `Copied ${items.length} annotation${items.length === 1 ? "" : "s"} from ${currentOriginalLanguage() ?? "?"} to ${targetLanguage}`
  );
}
function setupCopyOriginal() {
  const mounted = mountCopyOriginalDialog({
    sourceLanguage: () => currentOriginalLanguage(),
    targetLanguages: () => workspaceLanguages().filter((l) => l !== currentOriginalLanguage()),
    collectItems: collectCopyItems,
    applyItems: applyCopySelection
  });
  $("copy-original-btn")?.addEventListener("click", () => {
    if (!currentOriginalLanguage()) {
      setStatus("Load a model with an original language first.", true);
      return;
    }
    mounted.open();
  });
}
function resetFacets() {
  enabledLanguages.clear();
  enabledFamilies.clear();
  knownLanguages.clear();
  knownFamilies.clear();
}
function modelLanguages() {
  const set = /* @__PURE__ */ new Set();
  const addFrom = (res) => {
    for (const lang of listResourceLanguages(res))
      set.add(lang);
  };
  if (activeResource)
    addFrom(activeResource);
  for (const id of workspace.repository.listIds()) {
    const arch = workspace.repository.get(id);
    if (arch)
      addFrom(arch);
  }
  for (const template of workspace.repository.listTemplates()) {
    addFrom(template);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}
function currentOriginalLanguage() {
  return originalLanguageOf(activeResource);
}
function workspaceLanguages() {
  return orderLanguagesWithOriginal(
    listLanguageBags(workspaceDocumentation(), modelLanguages()),
    currentOriginalLanguage()
  );
}
function syncFacets() {
  for (const l of workspaceLanguages()) {
    if (!knownLanguages.has(l)) {
      knownLanguages.add(l);
      enabledLanguages.add(l);
    }
  }
  for (const f of listFamilies(
    workspaceDocumentation(),
    familyStore.extraFamilies
  )) {
    if (!knownFamilies.has(f)) {
      knownFamilies.add(f);
      enabledFamilies.add(f);
    }
  }
}
function currentTree() {
  if (!activeResource)
    return void 0;
  return buildDefinitionTree(activeResource, {
    // resolve() also finds Better templates nested by template id.
    resolveArchetype: (id) => workspace.repository.resolve(id),
    language: currentOriginalLanguage()
  });
}
function ownerForNode(node) {
  if (node.overlayId) {
    const overlay = workspace.repository.resolve(node.overlayId);
    if (overlay)
      return overlay;
  }
  return activeResource;
}
function documentationForNode(node) {
  const owner = ownerForNode(node);
  return owner ? getResourceDocumentation(owner) : void 0;
}
function workspaceDocumentation() {
  const docs = [];
  if (activeResource)
    docs.push(getResourceDocumentation(activeResource));
  const seen = /* @__PURE__ */ new Set();
  for (const id of workspace.repository.listIds()) {
    const arch = workspace.repository.get(id);
    const key = arch?.archetype_id?.value ?? id;
    if (!arch || seen.has(key) || arch === activeResource)
      continue;
    seen.add(key);
    docs.push(getResourceDocumentation(arch));
  }
  for (const template of workspace.repository.listTemplates()) {
    const key = template.template_id ?? template.archetype_id?.value ?? "";
    if (!key || seen.has(key) || template === activeResource)
      continue;
    seen.add(key);
    docs.push(getResourceDocumentation(template));
  }
  return mergeDocumentation(docs);
}
function renderLegend() {
  syncFacets();
  const original = currentOriginalLanguage();
  const langHost = $("legend-languages");
  const famHost = $("legend-families");
  if (langHost) {
    langHost.innerHTML = "";
    for (const lang of workspaceLanguages()) {
      const isOriginal = Boolean(original && lang === original);
      const btn = slEl("sl-button", {
        size: "small",
        pill: true,
        className: `legend-chip legend-lang${isOriginal ? " is-original" : ""}`,
        text: lang
      });
      btn.setAttribute(
        "aria-pressed",
        enabledLanguages.has(lang) ? "true" : "false"
      );
      btn.style.setProperty("--lang-outline", languageOutlineColor(lang));
      btn.title = isOriginal ? `Original language ${lang} \u2014 thicker outline; logic/UI keys are maintained here` : `Language bag ${lang} \u2014 from the model's supported languages`;
      btn.addEventListener("click", () => {
        if (enabledLanguages.has(lang) && enabledLanguages.size === 1)
          return;
        if (enabledLanguages.has(lang))
          enabledLanguages.delete(lang);
        else
          enabledLanguages.add(lang);
        refreshWorkspace();
      });
      langHost.appendChild(btn);
    }
  }
  const copyBtn = $("copy-original-btn");
  if (copyBtn) {
    const targets = workspaceLanguages().filter((l) => l !== original);
    copyBtn.disabled = !original || targets.length === 0;
    copyBtn.title = original ? `Copy annotations from original language ${original} into another bag` : "Load a model with an original language and at least one translation";
  }
  if (famHost) {
    famHost.innerHTML = "";
    for (const family of listFamilies(
      workspaceDocumentation(),
      familyStore.extraFamilies
    )) {
      const btn = slEl("sl-button", {
        size: "small",
        pill: true,
        className: "legend-chip legend-family",
        text: familyLegendLabel(family)
      });
      btn.setAttribute(
        "aria-pressed",
        enabledFamilies.has(family) ? "true" : "false"
      );
      btn.style.setProperty("--family-fill", familyFillColor(family));
      btn.title = `Family ${familyLegendLabel(family)} \u2014 fill colour on pills`;
      btn.addEventListener("click", () => {
        if (enabledFamilies.has(family) && enabledFamilies.size === 1)
          return;
        if (enabledFamilies.has(family))
          enabledFamilies.delete(family);
        else
          enabledFamilies.add(family);
        refreshWorkspace();
      });
      famHost.appendChild(btn);
    }
  }
}
function flattenFind(node, path) {
  if (node.path === path)
    return node;
  for (const child of node.children) {
    const hit = flattenFind(child, path);
    if (hit)
      return hit;
  }
  return void 0;
}
function refreshTree() {
  const container = $("tree-container");
  if (!container)
    return;
  if (!activeResource) {
    container.innerHTML = '<p class="tree-empty">Load a model to see the tree.</p>';
    return;
  }
  const tree = currentTree();
  if (!tree) {
    container.innerHTML = '<p class="tree-empty">No definition tree (empty or unparsed model).</p>';
    return;
  }
  if (selectedNode) {
    selectedNode = flattenFind(tree, selectedNode.path) ?? selectedNode;
  }
  renderOutline({
    container,
    tree,
    doc: getResourceDocumentation(activeResource),
    documentationForNode,
    selectedPath: selectedNode?.path,
    filterText,
    enabledLanguages,
    enabledFamilies,
    originalLanguage: currentOriginalLanguage(),
    onSelect: (node) => {
      selectedNode = node;
      refreshWorkspace();
    }
  });
}
function persistFamilyStore(next) {
  familyStore = next;
  saveFamilyStore(familyStore);
  for (const f of familyStore.extraFamilies) {
    if (!knownFamilies.has(f)) {
      knownFamilies.add(f);
      enabledFamilies.add(f);
    }
    inspectorState.openFamilies.add(f);
  }
  refreshWorkspace();
}
function refreshInspector() {
  const title = $("selected-title");
  const pathEl = $("selected-path");
  const host = $("family-accordions");
  if (!host)
    return;
  const tree = currentTree();
  if (!activeResource || !selectedNode) {
    if (title)
      title.textContent = "Annotations";
    if (pathEl) {
      pathEl.textContent = activeResource ? "Select a node in the tree" : "Load a model, then select a node";
    }
    renderInspector({
      host,
      resource: activeResource,
      tree,
      node: void 0,
      doc: activeResource ? ensureResourceAnnotations(activeResource) : {},
      languages: workspaceLanguages(),
      enabledLanguages,
      state: inspectorState,
      familyStore,
      onChange: () => {
        persistResourceToWorkspace();
        refreshWorkspace();
      },
      onFamilyStoreChange: persistFamilyStore,
      resourceForNode: (node) => ownerForNode(node) ?? activeResource,
      documentationForNode
    });
    return;
  }
  const owner = ownerForNode(selectedNode) ?? activeResource;
  const bag = ensureResourceAnnotations(owner);
  if (title)
    title.textContent = selectedNode.label;
  if (pathEl)
    pathEl.textContent = selectedNode.path || "(definition root)";
  renderInspector({
    host,
    resource: owner,
    tree,
    node: selectedNode,
    doc: bag,
    languages: workspaceLanguages(),
    enabledLanguages,
    originalLanguage: currentOriginalLanguage(),
    state: inspectorState,
    familyStore,
    resourceForNode: (node) => ownerForNode(node) ?? owner,
    documentationForNode,
    onChange: () => {
      persistResourceToWorkspace();
      refreshWorkspace();
    },
    onFamilyStoreChange: persistFamilyStore
  });
}
function refreshWorkspace() {
  renderLegend();
  refreshTree();
  refreshInspector();
}
function populateExampleSelect(kind) {
  const select = $("github-example");
  if (!select)
    return;
  const currentUrl = slValue($("github-url"));
  select.innerHTML = "";
  const custom = document.createElement("sl-option");
  custom.value = "";
  custom.textContent = "Custom URL\u2026";
  select.appendChild(custom);
  for (const example of examplesForKind(kind)) {
    const opt = document.createElement("sl-option");
    opt.value = example.id;
    opt.textContent = example.label;
    opt.title = example.url;
    select.appendChild(opt);
  }
  const match = exampleMatchingUrl(currentUrl, kind);
  select.value = match?.id ?? "";
}
function syncUrlFromKind(kind) {
  const urlInput = $("github-url");
  const exampleSelect = $("github-example");
  if (!urlInput)
    return;
  urlInput.placeholder = kind === "template" ? "GitHub URL to a .t.json template\u2026" : "GitHub URL to an .adl / .adls archetype\u2026";
  const current = slValue(urlInput).trim();
  const match = exampleMatchingUrl(current);
  if (!current || match && match.kind !== kind) {
    urlInput.value = defaultExampleUrl(kind);
  }
  if (exampleSelect) {
    const next = exampleMatchingUrl(slValue(urlInput), kind);
    exampleSelect.value = next?.id ?? "";
  }
}
function setupLoadBar() {
  const loadBtn = $("load-github-btn");
  const urlInput = $("github-url");
  const exampleSelect = $("github-example");
  if (!loadBtn || !urlInput)
    return;
  const storedSource = sessionStorage.getItem(SOURCE_MODE_KEY);
  applySourceMode(storedSource === "local" ? "local" : "github");
  $("source-mode")?.addEventListener("sl-change", () => {
    applySourceMode(getSourceMode());
  });
  populateExampleSelect(getLoadMode());
  syncUrlFromKind(getLoadMode());
  $("load-mode")?.addEventListener("sl-change", () => {
    const kind = getLoadMode();
    populateExampleSelect(kind);
    syncUrlFromKind(kind);
  });
  exampleSelect?.addEventListener("sl-change", () => {
    const id = slValue(exampleSelect);
    const example = examplesForKind(getLoadMode()).find((e) => e.id === id);
    if (example)
      urlInput.value = example.url;
  });
  urlInput.addEventListener("sl-input", () => {
    if (!exampleSelect)
      return;
    const match = exampleMatchingUrl(slValue(urlInput), getLoadMode());
    exampleSelect.value = match?.id ?? "";
  });
  loadBtn.addEventListener("click", async () => {
    const url = slValue(urlInput).trim();
    if (!url) {
      setStatus("Paste a GitHub blob or raw URL.", true);
      return;
    }
    loadBtn.loading = true;
    setStatus("Loading\u2026");
    try {
      workspace.clear();
      const result = await workspace.loadFromGitHubClinicalModelUrl(url, {
        maxFiles: 200,
        githubToken,
        onProgress: (e) => setStatus(e.message)
      });
      try {
        if (githubToken && result.source) {
          const meta2 = await getGitHubFileContents(result.source, {
            token: githubToken
          });
          workspace.setGitHubBlobSha(meta2.sha);
        }
      } catch {
      }
      updateGitHubActionState();
      const mode = getLoadMode();
      const files = listEditableFiles();
      if (mode === "template") {
        activeFilePath = result.rootPath;
      } else {
        const arch = files.find((f) => f.kind === "archetype");
        activeFilePath = arch?.path ?? result.rootPath;
      }
      refreshFileSelect();
      resetFacets();
      loadActiveResource();
      selectedNode = void 0;
      refreshWorkspace();
      const warn = result.warnings.length ? ` (${result.warnings.length} warnings)` : "";
      setStatus(`Loaded ${result.fetched} files${warn}`);
    } catch (e) {
      setStatus(e.message, true);
    } finally {
      loadBtn.loading = false;
    }
  });
}
function setupFileSelect() {
  $("file-select")?.addEventListener("sl-change", (e) => {
    const idx = Number(slValue(e.target));
    const files = listEditableFiles();
    activeFilePath = Number.isFinite(idx) ? files[idx]?.path : void 0;
    loadActiveResource();
    selectedNode = void 0;
    resetFacets();
    refreshWorkspace();
    setStatus(
      activeFilePath ? `Editing ${activeFilePath}` : "No file selected"
    );
  });
}
function setupFamilyTools() {
  $("add-family-btn")?.addEventListener("click", () => {
    const raw = slValue($("add-family-prefix"));
    const prefix = normalizeFamilyPrefix(raw);
    if (!prefix) {
      setStatus("Use a prefix like fhir. or ui.", true);
      return;
    }
    if (KNOWN_FAMILIES.includes(prefix)) {
      enabledFamilies.add(prefix);
      inspectorState.openFamilies.add(prefix);
      refreshWorkspace();
      setStatus(
        `Family ${prefix === UNPREFIXED_FAMILY ? "unprefixed" : prefix} is already listed.`
      );
    } else {
      persistFamilyStore(addExtraFamily(familyStore, prefix));
      setStatus(`Added family ${prefix}`);
    }
    const inp = $("add-family-prefix");
    if (inp)
      inp.value = "";
  });
  $("families-export-btn")?.addEventListener("click", () => {
    downloadText(exportFamilyStoreJson(familyStore), "taaat-families.json");
  });
  $("families-import-btn")?.addEventListener("click", () => {
    $("families-upload-input")?.click();
  });
  $("families-upload-input")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file)
      return;
    try {
      persistFamilyStore(parseFamilyStoreJson(await file.text()));
      setStatus("Families imported");
    } catch (err) {
      setStatus(`Invalid families file: ${err.message}`, true);
    }
    e.target.value = "";
  });
}
function downloadText(content, filename) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}
function downloadFileName(path) {
  const base = path.split("/").pop() ?? path;
  return base;
}
function setupDownload() {
  $("download-file-btn")?.addEventListener("click", () => {
    if (!activeFilePath)
      return;
    const text = workspace.exportAnnotatedFile(activeFilePath);
    if (text == null) {
      setStatus("Nothing to download.", true);
      return;
    }
    downloadText(text, downloadFileName(activeFilePath));
    setStatus(`Downloaded ${downloadFileName(activeFilePath)}`);
  });
}
function updateGitHubActionState() {
  const commitBtn = $("github-commit-btn");
  const userEl = $("github-user");
  const source = workspace.getGitHubSource();
  const canCommit = Boolean(
    githubToken && source && activeFilePath && (activeFilePath === source.ref.path || activeFilePath.endsWith("/" + source.ref.path) || source.ref.path.endsWith(activeFilePath))
  );
  if (commitBtn)
    commitBtn.disabled = !canCommit;
  if (userEl) {
    if (githubLogin) {
      userEl.hidden = false;
      userEl.textContent = `Signed in as ${githubLogin}`;
    } else {
      userEl.hidden = true;
      userEl.textContent = "";
    }
  }
}
function setupGitHubAuth() {
  const tokenInput = $("github-token");
  if (tokenInput && githubToken)
    tokenInput.value = githubToken;
  $("github-login-btn")?.addEventListener("click", async () => {
    const token = (tokenInput ? slValue(tokenInput) : "").trim() || githubToken;
    if (!token) {
      setStatus(
        "Paste a GitHub personal access token with contents:write.",
        true
      );
      return;
    }
    try {
      const user = await getGitHubAuthenticatedUser(token);
      githubToken = token;
      githubLogin = user.login;
      sessionStorage.setItem(GITHUB_TOKEN_KEY, token);
      setStatus(`GitHub: signed in as ${user.login}`);
      updateGitHubActionState();
    } catch (e) {
      githubLogin = void 0;
      setStatus(e.message, true);
      updateGitHubActionState();
    }
  });
  $("github-commit-btn")?.addEventListener("click", async () => {
    const source = workspace.getGitHubSource();
    if (!githubToken || !source || !activeFilePath) {
      setStatus("Load from GitHub and sign in before committing.", true);
      return;
    }
    const content = workspace.exportAnnotatedFile(activeFilePath);
    if (content == null) {
      setStatus("Nothing to commit.", true);
      return;
    }
    const commitBtn = $("github-commit-btn");
    if (commitBtn)
      commitBtn.loading = true;
    try {
      let sha = source.blobSha;
      if (!sha) {
        const current = await getGitHubFileContents(source.ref, {
          token: githubToken
        });
        sha = current.sha;
      }
      const message = `Annotate ${source.ref.path.split("/").pop() ?? source.ref.path} via TAAAT`;
      const result = await commitGitHubFile({
        ref: source.ref,
        content,
        message,
        sha,
        token: githubToken
      });
      workspace.setGitHubBlobSha(result.contentSha || void 0);
      workspace.updateFileContent(activeFilePath, content);
      workspace.addFile(activeFilePath, content);
      setStatus(
        `Committed to ${source.ref.owner}/${source.ref.repo}@${source.ref.ref}` + (result.commitSha ? ` (${result.commitSha.slice(0, 7)})` : "")
      );
      updateGitHubActionState();
    } catch (e) {
      setStatus(e.message, true);
    } finally {
      if (commitBtn)
        commitBtn.loading = false;
    }
  });
  updateGitHubActionState();
}
function setupFilter() {
  $("tree-filter")?.addEventListener("sl-input", (e) => {
    filterText = slValue(e.target);
    refreshTree();
  });
}
function setupLocalFiles() {
  const input = $("local-files");
  const btn = $("local-files-btn");
  if (!input)
    return;
  btn?.addEventListener("click", () => input.click());
  input.addEventListener("change", async () => {
    const files = input.files;
    if (!files?.length)
      return;
    workspace.clear();
    for (const file of files) {
      workspace.addFile(file.name, await file.text());
    }
    const editable = listEditableFiles();
    activeFilePath = editable[0]?.path;
    resetFacets();
    refreshFileSelect();
    reloadUi();
    setStatus(`Loaded ${files.length} local file(s)`);
    input.value = "";
  });
}
function reloadUi() {
  loadActiveResource();
  refreshFileSelect();
  refreshWorkspace();
}
var TAAAT_README_URL = "https://github.com/ErikSundvall/ehrtslib/blob/main/examples/taaat-app/README.md";
function displayBuildInfo() {
  const buildInfoElem = document.getElementById("build-info");
  if (!buildInfoElem || typeof define_BUILD_INFO_default === "undefined")
    return;
  const deployment = detectAppDeployment(globalThis.location?.pathname ?? "");
  buildInfoElem.textContent = formatBuildLabel(
    "TAAAT",
    define_BUILD_INFO_default,
    deployment?.app === "taaat" ? deployment : null
  );
}
function initApp() {
  displayBuildInfo();
  void bindRecommendedVersionNotice(document, {
    app: "taaat",
    tutorialUrl: `${TAAAT_README_URL}#tutorial`,
    readmeUrl: TAAAT_README_URL
  });
  setupLoadBar();
  setupFileSelect();
  setupFamilyTools();
  setupDownload();
  setupGitHubAuth();
  setupFilter();
  setupLocalFiles();
  setupCopyOriginal();
  refreshWorkspace();
  updateGitHubActionState();
}
if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initApp);
  globalThis.__TAAAT__ = {
    workspace,
    reloadUi,
    getActiveResource: () => activeResource,
    getSelectedNode: () => selectedNode,
    exportAnnotatedFile: (path) => workspace.exportAnnotatedFile(path ?? activeFilePath ?? ""),
    getGitHubSource: () => workspace.getGitHubSource(),
    originalLanguage: () => currentOriginalLanguage()
  };
}
export {
  initApp,
  reloadUi
};
