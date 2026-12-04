export function requireFiniteNumber(value, name) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
        throw new TypeError(`${name} must be a finite number.`);
    }
}

export function requireNonNegative(value, name) {
    requireFiniteNumber(value, name);

    if (value < 0) {
        throw new RangeError(`${name} cannot be negative.`);
    }
}

export function requirePositive(value, name) {
    requireFiniteNumber(value, name);

    if (value <= 0) {
        throw new RangeError(`${name} must be greater than zero.`);
    }
}

export function requireUnitInterval(value, name) {
    requireFiniteNumber(value, name);

    if (value < 0 || value > 1) {
        throw new RangeError(`${name} must be between 0 and 1.`);
    }
}

export function requireNonEmptyString(value, name) {
    if (typeof value !== "string" || value.trim().length === 0) {
        throw new TypeError(`${name} must be a non-empty string.`);
    }
}
