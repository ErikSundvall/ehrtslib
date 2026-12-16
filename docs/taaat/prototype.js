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
  constructor(init2) {
    if (init2 === void 0 || init2 === null)
      return;
    const applyRmInit2 = rmInitLate.applyRmInit;
    if (!applyRmInit2) {
      throw new Error("ehrtslib apply_rm_init.ts is not loaded; import base/mod.ts or openehr_base.ts");
    }
    applyRmInit2(this, init2);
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
  const meta = {
    name: row.name,
    typeName: row.typeName,
    multiplicity: { min: row.min, max: row.max },
    mandatory: row.mandatory,
    declaredIn,
    polymorphic: row.polymorphic
  };
  if (row.documentation) {
    meta.documentation = row.documentation;
  }
  return meta;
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
var DV_CODED_TEXT_RE = /^([^:]+)::([^|]+)\|([^|]*)\|$/;
function isTerseDvCodedTextString(str) {
  if (!str || typeof str !== "string")
    return false;
  return DV_CODED_TEXT_RE.test(str);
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
function applyRmInitObject(instance, init2) {
  const typeName = openEhrTypeName(instance) || "object";
  const byName = new Map(attributesFor(typeName).map((attr) => [attr.name, attr]));
  for (const key of Object.keys(init2)) {
    const value = init2[key];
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
function applyRmInit(instance, init2) {
  installAssignmentCoercion(instance);
  if (init2 === void 0 || init2 === null)
    return;
  if (typeof init2 !== "object" || Array.isArray(init2)) {
    const typeName = openEhrTypeName(instance) || "object";
    throw new Error(`RM init for ${typeName} must be a plain object`);
  }
  if (initStack.has(init2)) {
    const typeName = openEhrTypeName(instance) || "object";
    throw new Error(`Circular init object while applying RM type ${typeName}`);
  }
  initStack.add(init2);
  try {
    applyRmInitObject(instance, init2);
  } finally {
    initStack.delete(init2);
  }
}
rmInitLate.applyRmInit = applyRmInit;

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

// parser/annotation_families.ts
var UNPREFIXED_FAMILY = "(unprefixed)";
var FAMILY_FILL = {
  "L10n.": "#ede9fe",
  "a.": "#d1fae5",
  [UNPREFIXED_FAMILY]: "#e2e8f0"
};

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
function applyL10nWrites(doc, writes, overwrite = false) {
  const result = {
    applied: 0,
    skippedUnchanged: 0,
    skippedConflict: 0,
    skippedNonL10n: 0
  };
  for (const write of writes) {
    if (!isL10nKey(write.key)) {
      result.skippedNonL10n++;
      continue;
    }
    if (write.kind === "unchanged") {
      result.skippedUnchanged++;
      continue;
    }
    if (write.kind === "conflict" && !overwrite) {
      result.skippedConflict++;
      continue;
    }
    if (!doc[write.languageBag])
      doc[write.languageBag] = {};
    if (!doc[write.languageBag][write.path]) {
      doc[write.languageBag][write.path] = {};
    }
    doc[write.languageBag][write.path][write.key] = write.value;
    result.applied++;
  }
  return result;
}

// examples/taaat-app/src/prototype/sample-model.ts
var PROTO_LANGUAGES = ["en", "sv", "fr"];
function cloneSampleTree() {
  return structuredClone(SAMPLE_TREE);
}
function cloneSampleDocumentation() {
  return structuredClone(SAMPLE_DOCUMENTATION);
}
function flattenNodes(node, out = []) {
  out.push(node);
  for (const child of node.children)
    flattenNodes(child, out);
  return out;
}
function findNode(node, path) {
  if (node.path === path)
    return node;
  for (const child of node.children) {
    const hit = findNode(child, path);
    if (hit)
      return hit;
  }
  return void 0;
}
function asL10nSources(root) {
  return flattenNodes(root).map((n) => ({
    path: n.path,
    localizedNames: n.localizedNames,
    archetypeRef: n.archetypeRef
  }));
}
function countArchetypeRefs2(root) {
  const counts = /* @__PURE__ */ new Map();
  for (const n of flattenNodes(root)) {
    if (!n.archetypeRef)
      continue;
    counts.set(n.archetypeRef, (counts.get(n.archetypeRef) ?? 0) + 1);
  }
  return counts;
}
function isRepeated(node, counts) {
  if (!node.archetypeRef)
    return false;
  return (counts.get(node.archetypeRef) ?? 0) > 1;
}
function l10nCoverage(doc, node, languages) {
  const present = [];
  const missing = [];
  for (const lang of languages) {
    const key = `L10n.${lang}`;
    const has = languages.some((bag) => doc[bag]?.[node.path]?.[key]);
    if (has)
      present.push(lang);
    else
      missing.push(lang);
  }
  return { present, missing };
}
var SAMPLE_TREE = {
  id: "root",
  path: "/",
  name: "Home care encounter",
  rmType: "COMPOSITION",
  nodeId: "openEHR-EHR-COMPOSITION.encounter.v1",
  archetypeRef: "openEHR-EHR-COMPOSITION.encounter.v1",
  occurrences: "1..1",
  localizedNames: {
    en: "Home care encounter",
    sv: "Hemv\xE5rdsbes\xF6k",
    fr: "Rencontre de soins \xE0 domicile"
  },
  children: [
    {
      id: "ctx",
      path: "/context",
      name: "Context",
      rmType: "EVENT_CONTEXT",
      occurrences: "0..1",
      localizedNames: { en: "Context", sv: "Kontext", fr: "Contexte" },
      children: [
        {
          id: "setting",
          path: "/context/setting",
          name: "Setting",
          rmType: "DV_CODED_TEXT",
          nodeId: "setting",
          occurrences: "1..1",
          localizedNames: { en: "Setting", sv: "Milj\xF6", fr: "Cadre" },
          children: []
        }
      ]
    },
    {
      id: "eq",
      path: "/content[openEHR-EHR-SECTION.adhoc.v1 and name/value='Medical equipment at home']",
      name: "Medical equipment at home",
      rmType: "SECTION",
      nodeId: "at0000",
      archetypeRef: "openEHR-EHR-SECTION.adhoc.v1",
      occurrences: "0..1",
      localizedNames: {
        en: "Medical equipment at home",
        sv: "Medicinsk utrustning i hemmet",
        fr: "\xC9quipement m\xE9dical \xE0 domicile"
      },
      children: [
        {
          id: "eq-note",
          path: "/content[openEHR-EHR-SECTION.adhoc.v1 and name/value='Medical equipment at home']/items[at0001]",
          name: "Narrative",
          rmType: "ELEMENT",
          nodeId: "at0001",
          occurrences: "0..1",
          localizedNames: { en: "Narrative", sv: "Ber\xE4ttelse", fr: "R\xE9cit" },
          children: []
        }
      ]
    },
    {
      id: "soc",
      path: "/content[openEHR-EHR-SECTION.adhoc.v1 and name/value='Social situation']",
      name: "Social situation",
      rmType: "SECTION",
      nodeId: "at0000",
      archetypeRef: "openEHR-EHR-SECTION.adhoc.v1",
      occurrences: "0..1",
      localizedNames: {
        en: "Social situation",
        sv: "Social situation",
        fr: "Situation sociale"
      },
      children: [
        {
          id: "soc-note",
          path: "/content[openEHR-EHR-SECTION.adhoc.v1 and name/value='Social situation']/items[at0001]",
          name: "Narrative",
          rmType: "ELEMENT",
          nodeId: "at0001",
          occurrences: "0..1",
          localizedNames: { en: "Narrative", sv: "Ber\xE4ttelse", fr: "R\xE9cit" },
          children: []
        }
      ]
    },
    {
      id: "bp",
      path: "/content[openEHR-EHR-OBSERVATION.blood_pressure.v2]",
      name: "Blood pressure",
      rmType: "OBSERVATION",
      nodeId: "at0000",
      archetypeRef: "openEHR-EHR-OBSERVATION.blood_pressure.v2",
      occurrences: "0..1",
      localizedNames: {
        en: "Blood pressure",
        sv: "Blodtryck",
        fr: "Pression art\xE9rielle"
      },
      children: [
        {
          id: "bp-data",
          path: "/content[openEHR-EHR-OBSERVATION.blood_pressure.v2]/data[at0001]",
          name: "Data",
          rmType: "HISTORY",
          nodeId: "at0001",
          occurrences: "1..1",
          localizedNames: { en: "Data", sv: "Data", fr: "Donn\xE9es" },
          children: [
            {
              id: "bp-any",
              path: "/content[openEHR-EHR-OBSERVATION.blood_pressure.v2]/data[at0001]/events[at0002]",
              name: "Any event",
              rmType: "POINT_EVENT",
              nodeId: "at0002",
              occurrences: "0..*",
              localizedNames: {
                en: "Any event",
                sv: "Valfri h\xE4ndelse",
                fr: "Tout \xE9v\xE9nement"
              },
              children: [
                {
                  id: "sys",
                  path: "/content[openEHR-EHR-OBSERVATION.blood_pressure.v2]/data[at0001]/events[at0002]/data[at0003]/items[at0004]",
                  name: "Systolic",
                  rmType: "ELEMENT",
                  nodeId: "at0004",
                  occurrences: "1..1",
                  localizedNames: {
                    en: "Systolic",
                    sv: "Systoliskt",
                    fr: "Systolique"
                  },
                  children: []
                },
                {
                  id: "dia",
                  path: "/content[openEHR-EHR-OBSERVATION.blood_pressure.v2]/data[at0001]/events[at0002]/data[at0003]/items[at0005]",
                  name: "Diastolic",
                  rmType: "ELEMENT",
                  nodeId: "at0005",
                  occurrences: "1..1",
                  localizedNames: {
                    en: "Diastolic",
                    sv: "Diastoliskt",
                    fr: "Diastolique"
                  },
                  children: []
                }
              ]
            }
          ]
        }
      ]
    },
    {
      id: "dx",
      path: "/content[openEHR-EHR-EVALUATION.problem_diagnosis.v1]",
      name: "Problem/Diagnosis",
      rmType: "EVALUATION",
      nodeId: "at0000",
      archetypeRef: "openEHR-EHR-EVALUATION.problem_diagnosis.v1",
      occurrences: "0..*",
      localizedNames: {
        en: "Problem/Diagnosis",
        sv: "Problem/diagnos",
        fr: "Probl\xE8me/diagnostic"
      },
      children: [
        {
          id: "dx-name",
          path: "/content[openEHR-EHR-EVALUATION.problem_diagnosis.v1]/data[at0001]/items[at0002]",
          name: "Diagnosis name",
          rmType: "ELEMENT",
          nodeId: "at0002",
          occurrences: "1..1",
          localizedNames: {
            en: "Diagnosis name",
            sv: "Diagnosnamn",
            fr: "Nom du diagnostic"
          },
          children: []
        }
      ]
    }
  ]
};
var SAMPLE_DOCUMENTATION = {
  en: {
    "/content[openEHR-EHR-SECTION.adhoc.v1 and name/value='Medical equipment at home']": {
      "design note": "Renamed occurrence \u2014 needs L10n on OPT export",
      "L10n.en": "Medical equipment at home"
    },
    "/content[openEHR-EHR-OBSERVATION.blood_pressure.v2]/data[at0001]/events[at0002]/data[at0003]/items[at0004]": {
      ui: "passthrough",
      comment: "mmHg"
    }
  },
  sv: {
    "/content[openEHR-EHR-SECTION.adhoc.v1 and name/value='Medical equipment at home']": {
      "design note": "Renamed occurrence \u2014 needs L10n on OPT export"
    }
  },
  fr: {}
};

// examples/taaat-app/src/prototype/session.ts
function createSession() {
  const tree = cloneSampleTree();
  return {
    tree,
    documentation: cloneSampleDocumentation(),
    languages: [...PROTO_LANGUAGES],
    selectedPath: tree.path,
    editorLanguage: "en",
    overwrite: false,
    repeatedOnly: true,
    copyToAllBags: true,
    lastWrites: []
  };
}
function selectedNode(session2) {
  return findNode(session2.tree, session2.selectedPath);
}
function setAnnotation(session2, path, key, value, language = session2.editorLanguage) {
  const k = key.trim();
  if (!k)
    return;
  session2.documentation[language] ??= {};
  session2.documentation[language][path] ??= {};
  session2.documentation[language][path][k] = value;
}
function previewL10n(session2) {
  const writes = proposeL10nWrites(session2.documentation, asL10nSources(session2.tree), {
    languageBags: session2.languages,
    overwrite: session2.overwrite,
    repeatedOccurrencesOnly: session2.repeatedOnly,
    copyToAllLanguageBags: session2.copyToAllBags
  });
  session2.lastWrites = writes;
  return writes;
}
function applyL10n(session2) {
  const writes = previewL10n(session2);
  const result = applyL10nWrites(
    session2.documentation,
    writes,
    session2.overwrite
  );
  session2.lastResult = result;
  return result;
}
function resetSession(session2) {
  const fresh = createSession();
  session2.tree = fresh.tree;
  session2.documentation = fresh.documentation;
  session2.selectedPath = fresh.selectedPath;
  session2.lastWrites = [];
  session2.lastResult = void 0;
}
function sessionSnapshot(session2) {
  return {
    selectedPath: session2.selectedPath,
    editorLanguage: session2.editorLanguage,
    generate: {
      overwrite: session2.overwrite,
      repeatedOnly: session2.repeatedOnly,
      copyToAllBags: session2.copyToAllBags,
      lastResult: session2.lastResult ?? null,
      writeCounts: {
        add: session2.lastWrites.filter((w) => w.kind === "add").length,
        unchanged: session2.lastWrites.filter((w) => w.kind === "unchanged").length,
        conflict: session2.lastWrites.filter((w) => w.kind === "conflict").length
      }
    },
    documentation: session2.documentation
  };
}
function escapeHtml(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// examples/taaat-app/src/prototype/switcher.ts
function currentVariantKey(keys, fallback) {
  const params = new URLSearchParams(location.search);
  const raw = params.get("variant")?.toUpperCase();
  return raw && keys.includes(raw) ? raw : fallback;
}
function setVariantInUrl(key) {
  const url = new URL(location.href);
  url.searchParams.set("variant", key);
  history.replaceState({}, "", url);
}
function mountPrototypeSwitcher(host, variants, current, onChange) {
  host.innerHTML = "";
  host.className = "proto-switcher";
  host.setAttribute("aria-label", "Prototype variant switcher");
  const prev = document.createElement("button");
  prev.type = "button";
  prev.className = "proto-switcher-btn";
  prev.textContent = "\u2190";
  prev.title = "Previous variant";
  const label = document.createElement("span");
  label.className = "proto-switcher-label";
  const next = document.createElement("button");
  next.type = "button";
  next.className = "proto-switcher-btn";
  next.textContent = "\u2192";
  next.title = "Next variant";
  const paint = (key) => {
    const def = variants.find((v) => v.key === key) ?? variants[0];
    label.textContent = `${def.key} \u2014 ${def.name}`;
  };
  paint(current);
  const cycle = (delta) => {
    const i = variants.findIndex((v) => v.key === currentVariantKey(
      variants.map((v2) => v2.key),
      variants[0].key
    ));
    const nextKey = variants[(i + delta + variants.length) % variants.length].key;
    setVariantInUrl(nextKey);
    onChange(nextKey);
  };
  prev.addEventListener("click", () => cycle(-1));
  next.addEventListener("click", () => cycle(1));
  host.append(prev, label, next);
  document.addEventListener("keydown", (event) => {
    const t = event.target;
    if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) {
      return;
    }
    if (event.key === "ArrowLeft")
      cycle(-1);
    if (event.key === "ArrowRight")
      cycle(1);
  });
}

// examples/taaat-app/src/prototype/widgets.ts
function renderGeneratePanel(session2, rerender, options) {
  const wrap = document.createElement("section");
  wrap.className = "gen-panel";
  wrap.innerHTML = `
    <h3>Generate L10n annotations</h3>
    <p class="gen-help">
      Writes only <code>L10n.{lang}</code> keys into
      <code>annotations.documentation</code>. Definition, terminology, and
      other keys (e.g. <code>design note</code>) are left alone.
      See <a href="https://discourse.openehr.org/t/2760" target="_blank" rel="noopener">discourse #2760</a>.
    </p>
    <label><input type="checkbox" data-flag="repeatedOnly"${session2.repeatedOnly ? " checked" : ""}>
      Repeated archetype occurrences only (OPT 1.4 gap)</label>
    <label><input type="checkbox" data-flag="copyToAllBags"${session2.copyToAllBags ? " checked" : ""}>
      Copy into every language bag (needed for any primary-language OPT export)</label>
    <label><input type="checkbox" data-flag="overwrite"${session2.overwrite ? " checked" : ""}>
      Overwrite existing L10n.* values that differ</label>
    <div class="gen-actions">
      <button type="button" class="btn" data-act="preview">Preview writes</button>
      <button type="button" class="btn btn-primary" data-act="apply">Apply L10n</button>
    </div>
    <div class="gen-preview"></div>
  `;
  wrap.querySelectorAll("input[data-flag]").forEach((inp) => {
    inp.addEventListener("change", () => {
      const flag = inp.dataset.flag;
      session2[flag] = inp.checked;
      rerender();
    });
  });
  wrap.querySelector("[data-act=preview]")?.addEventListener("click", () => {
    previewL10n(session2);
    rerender();
  });
  wrap.querySelector("[data-act=apply]")?.addEventListener("click", () => {
    applyL10n(session2);
    rerender();
  });
  const preview = wrap.querySelector(".gen-preview");
  if (session2.lastWrites.length) {
    const adds = session2.lastWrites.filter((w) => w.kind === "add").length;
    const same = session2.lastWrites.filter((w) => w.kind === "unchanged").length;
    const conflicts = session2.lastWrites.filter((w) => w.kind === "conflict").length;
    const rows = (options?.compact ? session2.lastWrites.filter((w) => w.kind !== "unchanged") : session2.lastWrites).slice(0, 40);
    preview.innerHTML = `
      <p class="gen-counts">
        add ${adds} \xB7 unchanged ${same} \xB7 conflict ${conflicts}
        ${session2.lastResult ? ` \xB7 applied ${session2.lastResult.applied}` : ""}
      </p>
      <table class="gen-table">
        <thead><tr><th>kind</th><th>bag</th><th>key</th><th>value</th></tr></thead>
        <tbody>
          ${rows.map(
      (w) => `<tr class="kind-${w.kind}">
              <td>${w.kind}</td>
              <td>${escapeHtml(w.languageBag)}</td>
              <td>${escapeHtml(w.key)}</td>
              <td>${escapeHtml(w.value)}${w.existingValue && w.kind === "conflict" ? ` <s>${escapeHtml(w.existingValue)}</s>` : ""}</td>
            </tr>`
    ).join("")}
        </tbody>
      </table>
    `;
  } else {
    preview.innerHTML = `<p class="muted">Preview lists the exact L10n.* writes before they land.</p>`;
  }
  return wrap;
}
function renderAnnotationEditor(session2, rerender) {
  const wrap = document.createElement("section");
  wrap.className = "ann-editor";
  const path = session2.selectedPath;
  const rows = Object.entries(
    session2.documentation[session2.editorLanguage]?.[path] ?? {}
  );
  wrap.innerHTML = `
    <h3>Annotations</h3>
    <p class="path-display" title="${escapeHtml(path)}">${escapeHtml(path)}</p>
    <div class="ann-toolbar">
      <label>Language bag
        <select data-lang>
          ${session2.languages.map(
    (l) => `<option value="${l}"${l === session2.editorLanguage ? " selected" : ""}>${l}</option>`
  ).join("")}
        </select>
      </label>
      <button type="button" class="btn" data-act="add">Add row</button>
    </div>
    <table class="ann-table">
      <thead><tr><th>Key</th><th>Value</th><th></th></tr></thead>
      <tbody>
        ${rows.map(
    ([k, v], i) => `<tr>
          <td><input data-i="${i}" data-f="key" value="${escapeHtml(k)}"></td>
          <td><input data-i="${i}" data-f="value" value="${escapeHtml(v)}"></td>
          <td><button type="button" data-del="${escapeHtml(k)}">\xD7</button></td>
        </tr>`
  ).join("") || `<tr><td colspan="3" class="muted">No annotations in this language bag.</td></tr>`}
      </tbody>
    </table>
  `;
  wrap.querySelector("[data-lang]")?.addEventListener(
    "change",
    (e) => {
      session2.editorLanguage = e.target.value;
      rerender();
    }
  );
  wrap.querySelector("[data-act=add]")?.addEventListener("click", () => {
    session2.documentation[session2.editorLanguage] ??= {};
    session2.documentation[session2.editorLanguage][path] ??= {};
    const bag = session2.documentation[session2.editorLanguage][path];
    let key = "comment";
    let n = 2;
    while (bag[key] !== void 0) {
      key = `comment-${n++}`;
    }
    bag[key] = "";
    rerender();
  });
  wrap.querySelectorAll("input[data-i]").forEach((inp) => {
    inp.addEventListener("change", () => {
      const i = Number(inp.dataset.i);
      const prevKey = rows[i]?.[0];
      if (!prevKey)
        return;
      const keyInp = wrap.querySelector(
        `input[data-i="${i}"][data-f="key"]`
      );
      const valInp = wrap.querySelector(
        `input[data-i="${i}"][data-f="value"]`
      );
      const nextKey = keyInp?.value.trim() ?? prevKey;
      const nextVal = valInp?.value ?? "";
      const bag = session2.documentation[session2.editorLanguage]?.[path];
      if (!bag)
        return;
      if (nextKey !== prevKey)
        delete bag[prevKey];
      if (nextKey)
        bag[nextKey] = nextVal;
      rerender();
    });
  });
  wrap.querySelectorAll("button[data-del]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.del ?? "";
      const bag = session2.documentation[session2.editorLanguage]?.[path];
      if (bag)
        delete bag[key];
      rerender();
    });
  });
  return wrap;
}
function rmClass(rmType) {
  return "rm-" + rmType.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
function nodeBadgesHtml(session2, path, archetypeRef) {
  const counts = countArchetypeRefs2(session2.tree);
  const repeated = archetypeRef ? isRepeated({
    id: "",
    path,
    name: "",
    rmType: "",
    occurrences: "",
    localizedNames: {},
    children: [],
    archetypeRef
  }, counts) : false;
  const bags = session2.languages;
  const missing = bags.filter((lang) => {
    const key = `L10n.${lang}`;
    return !bags.some((b) => session2.documentation[b]?.[path]?.[key]);
  });
  const extra = Object.keys(
    session2.documentation[session2.editorLanguage]?.[path] ?? {}
  ).filter((k) => !/^L10n\./i.test(k)).length;
  const bits = [];
  if (repeated)
    bits.push(`<span class="badge badge-repeat">repeated</span>`);
  if (missing.length && repeated) {
    bits.push(
      `<span class="badge badge-gap">L10n missing ${escapeHtml(missing.join(","))}</span>`
    );
  }
  if (extra)
    bits.push(`<span class="badge badge-ann">${extra} other</span>`);
  return bits.join(" ");
}

// examples/taaat-app/src/prototype/variant-a.ts
var VARIANT_A = { key: "A", name: "Outline explorer" };
function renderVariantA(host, session2, rerender) {
  host.className = "variant variant-a";
  host.innerHTML = "";
  const teach = document.createElement("aside");
  teach.className = "teach-rail";
  teach.innerHTML = `
    <p><strong>What you are looking at</strong> is the template <em>definition tree</em> \u2014 every constrainable node, all visible. The live TAAAT D3 view collapses children, so repeated sections disappear.</p>
    <p><strong>Amber \u201Crepeated\u201D</strong> marks the OPT 1.4 gap: two uses of <code>SECTION.adhoc</code> with different names. Ontology can store only one translation set per archetype id.</p>
    <p><strong>Generate L10n</strong> adds <code>L10n.sv</code> / <code>L10n.fr</code> path annotations and copies them into every language bag. It will not delete the existing <code>design note</code>.</p>
  `;
  const treePane = document.createElement("div");
  treePane.className = "outline-pane";
  const filter = document.createElement("input");
  filter.className = "outline-filter";
  filter.placeholder = "Filter nodes\u2026";
  const list = document.createElement("div");
  list.className = "outline-list";
  treePane.append(filter, list);
  const paintList = (q = "") => {
    list.innerHTML = "";
    const counts = countArchetypeRefs2(session2.tree);
    const query = q.trim().toLowerCase();
    for (const node2 of flattenNodes(session2.tree)) {
      const hay = `${node2.name} ${node2.rmType} ${node2.archetypeRef ?? ""} ${node2.path}`.toLowerCase();
      if (query && !hay.includes(query))
        continue;
      const depth = Math.max(0, node2.path.split("/").filter(Boolean).length);
      const row = document.createElement("button");
      row.type = "button";
      row.className = `outline-row ${rmClass(node2.rmType)}`;
      if (node2.path === session2.selectedPath)
        row.classList.add("is-selected");
      if (isRepeated(node2, counts))
        row.classList.add("is-repeated");
      row.style.paddingLeft = `${8 + depth * 14}px`;
      const cov = l10nCoverage(session2.documentation, node2, session2.languages);
      row.innerHTML = `
        <span class="outline-name">${escapeHtml(node2.name)}</span>
        <span class="rm-chip">${escapeHtml(node2.rmType)}</span>
        <span class="occ">${escapeHtml(node2.occurrences)}</span>
        ${nodeBadgesHtml(session2, node2.path, node2.archetypeRef)}
        ${cov.present.length ? `<span class="l10n-dots">${cov.present.map((l) => `<abbr title="L10n.${l}">${l}</abbr>`).join(" ")}</span>` : ""}
      `;
      row.addEventListener("click", () => {
        session2.selectedPath = node2.path;
        rerender();
      });
      list.appendChild(row);
    }
  };
  paintList();
  filter.addEventListener("input", () => paintList(filter.value));
  const inspector = document.createElement("div");
  inspector.className = "inspector";
  const node = selectedNode(session2);
  const head = document.createElement("header");
  head.className = "inspector-head";
  head.innerHTML = node ? `<h2>${escapeHtml(node.name)}</h2>
       <p>${escapeHtml(node.rmType)} \xB7 ${escapeHtml(node.occurrences)}${node.archetypeRef ? ` \xB7 <code>${escapeHtml(node.archetypeRef)}</code>` : ""}</p>` : `<h2>Select a node</h2>`;
  inspector.append(
    head,
    renderAnnotationEditor(session2, rerender),
    renderGeneratePanel(session2, rerender)
  );
  host.append(teach, treePane, inspector);
}

// examples/taaat-app/src/prototype/variant-b.ts
var VARIANT_B = { key: "B", name: "Annotation matrix" };
function renderVariantB(host, session2, rerender) {
  host.className = "variant variant-b";
  host.innerHTML = "";
  const toolbar = document.createElement("div");
  toolbar.className = "matrix-toolbar";
  const search = document.createElement("input");
  search.placeholder = "Filter rows\u2026";
  search.className = "matrix-search";
  const hint = document.createElement("p");
  hint.className = "matrix-hint";
  hint.textContent = "Every template node is a row \u2014 nothing is collapsed. Edit L10n cells in place. Other annotation keys stay in the last columns.";
  toolbar.append(search, hint, renderGeneratePanel(session2, rerender, { compact: true }));
  const scroller = document.createElement("div");
  scroller.className = "matrix-scroll";
  const table = document.createElement("table");
  table.className = "matrix";
  const langs = session2.languages;
  table.innerHTML = `
    <thead>
      <tr>
        <th class="sticky">Node</th>
        <th>RM</th>
        <th>Occ</th>
        ${langs.map((l) => `<th>L10n.${l}</th>`).join("")}
        <th>Other keys (${session2.editorLanguage})</th>
      </tr>
    </thead>
    <tbody></tbody>
  `;
  const tbody = table.querySelector("tbody");
  const counts = countArchetypeRefs2(session2.tree);
  const paint = (q = "") => {
    tbody.innerHTML = "";
    const query = q.trim().toLowerCase();
    for (const node of flattenNodes(session2.tree)) {
      const hay = `${node.name} ${node.rmType} ${node.path}`.toLowerCase();
      if (query && !hay.includes(query))
        continue;
      const depth = Math.max(0, node.path.split("/").filter(Boolean).length);
      const tr = document.createElement("tr");
      tr.className = rmClass(node.rmType);
      if (node.path === session2.selectedPath)
        tr.classList.add("is-selected");
      if (isRepeated(node, counts))
        tr.classList.add("is-repeated");
      const other = Object.entries(
        session2.documentation[session2.editorLanguage]?.[node.path] ?? {}
      ).filter(([k]) => !/^L10n\./i.test(k));
      const nameTd = document.createElement("td");
      nameTd.className = "sticky";
      nameTd.style.paddingLeft = `${8 + depth * 12}px`;
      nameTd.innerHTML = `<button type="button" class="matrix-name">${escapeHtml(node.name)}</button>
        ${isRepeated(node, counts) ? `<span class="badge badge-repeat">repeated</span>` : ""}
        <div class="matrix-path">${escapeHtml(node.path)}</div>`;
      nameTd.querySelector("button")?.addEventListener("click", () => {
        session2.selectedPath = node.path;
        rerender();
      });
      tr.appendChild(nameTd);
      const rm = document.createElement("td");
      rm.textContent = node.rmType;
      const occ = document.createElement("td");
      occ.textContent = node.occurrences;
      tr.append(rm, occ);
      for (const lang of langs) {
        const td = document.createElement("td");
        const input = document.createElement("input");
        input.className = "matrix-l10n";
        const existing = session2.languages.map((bag) => session2.documentation[bag]?.[node.path]?.[`L10n.${lang}`]).find((v) => v != null);
        const suggested = node.localizedNames[lang] ?? "";
        input.value = existing ?? "";
        input.placeholder = suggested && !existing ? suggested : "";
        if (!existing && suggested && isRepeated(node, counts)) {
          input.classList.add("is-missing");
        }
        input.addEventListener("change", () => {
          if (!input.value.trim()) {
            for (const bag of session2.languages) {
              const slot = session2.documentation[bag]?.[node.path];
              if (slot)
                delete slot[`L10n.${lang}`];
            }
          } else {
            const bags = session2.copyToAllBags ? session2.languages : [session2.editorLanguage];
            for (const bag of bags) {
              setAnnotation(session2, node.path, `L10n.${lang}`, input.value, bag);
            }
          }
          session2.selectedPath = node.path;
          rerender();
        });
        td.appendChild(input);
        tr.appendChild(td);
      }
      const otherTd = document.createElement("td");
      otherTd.className = "matrix-other";
      otherTd.innerHTML = other.length ? other.map(
        ([k, v]) => `<code>${escapeHtml(k)}</code>=${escapeHtml(v)}`
      ).join("<br>") : `<button type="button" class="btn-link" data-add>add key\u2026</button>`;
      otherTd.querySelector("[data-add]")?.addEventListener("click", () => {
        const key = "comment";
        setAnnotation(session2, node.path, key, "", session2.editorLanguage);
        session2.selectedPath = node.path;
        rerender();
      });
      tr.appendChild(otherTd);
      tbody.appendChild(tr);
    }
  };
  paint();
  search.addEventListener("input", () => paint(search.value));
  scroller.appendChild(table);
  host.append(toolbar, scroller);
}

// examples/taaat-app/src/prototype/variant-c.ts
var VARIANT_C = { key: "C", name: "Map + review queue" };
function tile(node, session2, rerender, counts) {
  const el = document.createElement("div");
  el.className = `tile ${rmClass(node.rmType)}`;
  if (node.path === session2.selectedPath)
    el.classList.add("is-selected");
  if (isRepeated(node, counts))
    el.classList.add("is-repeated");
  const cov = l10nCoverage(session2.documentation, node, session2.languages);
  if (isRepeated(node, counts) && cov.missing.length) {
    el.classList.add("needs-l10n");
  }
  const head = document.createElement("button");
  head.type = "button";
  head.className = "tile-head";
  head.innerHTML = `
    <span class="tile-name">${escapeHtml(node.name)}</span>
    <span class="rm-chip">${escapeHtml(node.rmType)}</span>
    ${isRepeated(node, counts) ? `<span class="badge badge-repeat">repeated</span>` : ""}
    <span class="tile-langs">${session2.languages.map((l) => {
    const on = !cov.missing.includes(l);
    return `<abbr class="${on ? "on" : "off"}" title="L10n.${l}">${l}</abbr>`;
  }).join("")}</span>
  `;
  head.addEventListener("click", (e) => {
    e.stopPropagation();
    session2.selectedPath = node.path;
    rerender();
  });
  el.appendChild(head);
  if (node.children.length) {
    const kids = document.createElement("div");
    kids.className = "tile-children";
    for (const child of node.children) {
      kids.appendChild(tile(child, session2, rerender, counts));
    }
    el.appendChild(kids);
  }
  return el;
}
function renderVariantC(host, session2, rerender) {
  host.className = "variant variant-c";
  host.innerHTML = "";
  const map = document.createElement("div");
  map.className = "template-map";
  const counts = countArchetypeRefs2(session2.tree);
  map.appendChild(tile(session2.tree, session2, rerender, counts));
  const rail = document.createElement("div");
  rail.className = "review-rail";
  const node = selectedNode(session2);
  const queue = document.createElement("section");
  queue.className = "review-queue";
  const repeated = [];
  const walk = (n) => {
    if (isRepeated(n, counts))
      repeated.push(n);
    n.children.forEach(walk);
  };
  walk(session2.tree);
  queue.innerHTML = `
    <h3>L10n review queue</h3>
    <p class="muted">Repeated occurrences that OPT ontology cannot translate independently.</p>
    <ul>
      ${repeated.map((n) => {
    const cov = l10nCoverage(session2.documentation, n, session2.languages);
    const active = n.path === session2.selectedPath ? ' class="is-active"' : "";
    return `<li${active}><button type="button" data-path="${escapeHtml(n.path)}">${escapeHtml(n.name)}</button>
        <span>${cov.missing.length ? `missing ${escapeHtml(cov.missing.join(", "))}` : "covered"}</span></li>`;
  }).join("")}
    </ul>
  `;
  queue.querySelectorAll("button[data-path]").forEach((btn) => {
    btn.addEventListener("click", () => {
      session2.selectedPath = btn.dataset.path ?? session2.selectedPath;
      rerender();
    });
  });
  const selected = document.createElement("header");
  selected.className = "review-selected";
  selected.innerHTML = node ? `<h2>${escapeHtml(node.name)}</h2><p class="path-display">${escapeHtml(node.path)}</p>` : `<h2>Pick a tile</h2>`;
  rail.append(
    selected,
    queue,
    renderAnnotationEditor(session2, rerender),
    renderGeneratePanel(session2, rerender, { compact: true })
  );
  host.append(map, rail);
}

// examples/taaat-app/src/prototype/main.ts
var VARIANTS = [VARIANT_A, VARIANT_B, VARIANT_C];
var KEYS = VARIANTS.map((v) => v.key);
var session = createSession();
function render() {
  const key = currentVariantKey(KEYS, "A");
  const mount = document.getElementById("variant-root");
  if (!mount)
    return;
  if (key === "B")
    renderVariantB(mount, session, render);
  else if (key === "C")
    renderVariantC(mount, session, render);
  else
    renderVariantA(mount, session, render);
  const pre = document.getElementById("proto-state-json");
  if (pre) {
    pre.textContent = JSON.stringify(sessionSnapshot(session), null, 2);
  }
  const label = document.querySelector(".proto-switcher-label");
  const def = VARIANTS.find((v) => v.key === key) ?? VARIANTS[0];
  if (label)
    label.textContent = `${def.key} \u2014 ${def.name}`;
}
function init() {
  let key = currentVariantKey(KEYS, "A");
  setVariantInUrl(key);
  const switcherHost = document.getElementById("proto-switcher");
  if (switcherHost) {
    mountPrototypeSwitcher(switcherHost, VARIANTS, key, (next) => {
      key = next;
      render();
    });
  }
  document.getElementById("proto-reset")?.addEventListener("click", () => {
    resetSession(session);
    render();
  });
  document.getElementById("proto-state-toggle")?.addEventListener(
    "click",
    () => {
      document.getElementById("proto-state")?.classList.toggle("is-open");
    }
  );
  render();
}
document.addEventListener("DOMContentLoaded", init);
