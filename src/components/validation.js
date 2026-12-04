/**
 * Asserts that a value is a finite JavaScript number (not NaN or ±Infinity).
 *
 * @param {*} value - Value to validate.
 * @param {string} name - Parameter label used in error messages.
 */
export function requireFiniteNumber(value, name) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new TypeError(`${name} must be a finite number.`);
    }
}

/**
 * Asserts that a value is a finite number `>= 0`.
 *
 * @param {*} value - Value to validate.
 * @param {string} name - Parameter label used in error messages.
 */
export function requireNonNegative(value, name) {
    requireFiniteNumber(value, name);

    if (value < 0) {
        throw new RangeError(`${name} cannot be negative.`);
    }
}

/**
 * Asserts that a value is a finite number strictly greater than zero (`> 0`).
 *
 * @param {*} value - Value to validate.
 * @param {string} name - Parameter label used in error messages.
 */
export function requirePositive(value, name) {
    requireFiniteNumber(value, name);

    if (value <= 0) {
        throw new RangeError(`${name} must be greater than zero.`);
    }
}

/**
 * Asserts that a value is a finite number within the closed unit interval `[0, 1]`.
 *
 * @param {*} value - Value to validate.
 * @param {string} name - Parameter label used in error messages.
 */
export function requireUnitInterval(value, name) {
    requireFiniteNumber(value, name);

    if (value < 0 || value > 1) {
        throw new RangeError(`${name} must be between 0 and 1.`);
    }
}

/**
 * Asserts that a value is a string containing at least one non-whitespace character.
 *
 * @param {*} value - Value to validate.
 * @param {string} name - Parameter label used in error messages.
 */
export function requireNonEmptyString(value, name) {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new TypeError(`${name} must be a non-empty string.`);
    }
}
