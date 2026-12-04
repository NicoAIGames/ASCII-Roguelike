const MASK_128 = (1n << 128n) - 1n;
const MASK_64 = (1n << 64n) - 1n;

const FNV_OFFSET_128 = 0x6c62272e07bb014262b821756295c58dn;
const FNV_PRIME_128 = 0x0000000001000000000000000000013bn;

/**
 * Converts an integer or 32-character hexadecimal seed
 * into a canonical 128-bit hexadecimal string.
 */
export function normalizeSeed(seed) {
    if (typeof seed === "number") {
        if (!Number.isSafeInteger(seed)) {
            throw new TypeError("Numeric seeds must be safe integers.");
        }

        let value = BigInt(seed);

        // Wrap integers modulo 2^128 so negative seeds map cleanly into [0, 2^128).
        value = ((value % (MASK_128 + 1n)) + (MASK_128 + 1n)) % (MASK_128 + 1n);

        return value.toString(16).padStart(32, "0");
    }

    if (typeof seed === "string") {
        const normalized = seed.startsWith("0x") ? seed.slice(2) : seed;

        if (!/^[0-9a-fA-F]{32}$/.test(normalized)) {
            throw new TypeError(
                "String seeds must contain exactly 32 hexadecimal characters.",
            );
        }

        return normalized.toLowerCase();
    }

    throw new TypeError(
        "Seed must be a safe integer or a 128-bit hexadecimal string.",
    );
}

/**
 * Derives an independent 128-bit seed from a parent seed
 * and a sequence of labels.
 *
 * This is deterministic, not cryptographic.
 */
export function deriveSeed(parentSeed, ...labels) {
    const normalizedParent = normalizeSeed(parentSeed);

    let hash = FNV_OFFSET_128;

    const input = [
        "traditional-roguelike",
        normalizedParent,
        ...labels.map((label) => {
            if (typeof label !== "string" && typeof label !== "number") {
                throw new TypeError(
                    "Seed derivation labels must be strings or numbers.",
                );
            }

            return String(label);
        }),
    ].join("|");

    for (let i = 0; i < input.length; i++) {
        const code = input.charCodeAt(i);

        hash ^= BigInt(code);
        hash = (hash * FNV_PRIME_128) & MASK_128;
    }

    return hash.toString(16).padStart(32, "0");
}

/**
 * Creates a new unpredictable 128-bit seed.
 *
 * Requires the platform's cryptographic random number generator.
 * Deterministic generation itself does not use this function.
 */
export function createWorldSeed() {
    const cryptoObject = globalThis.crypto;

    if (!cryptoObject || typeof cryptoObject.getRandomValues !== "function") {
        throw new Error(
            "A cryptographically secure random number generator is unavailable.",
        );
    }

    const bytes = new Uint8Array(16);
    cryptoObject.getRandomValues(bytes);

    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
        "",
    );
}

/**
 * xoshiro128** deterministic pseudo-random number generator.
 *
 * Its complete internal state is 128 bits.
 */
export class SeededRandom {
    /** Initializes the 4×32-bit state words from the normalized 128-bit hex seed. */
    constructor(seed) {
        const normalized = normalizeSeed(seed);

        this.state = [];

        for (let i = 0; i < 4; i++) {
            const start = i * 8;

            this.state.push(
                Number.parseInt(normalized.slice(start, start + 8), 16) >>> 0,
            );
        }

        // xoshiro must never have an all-zero state.
        if (this.state.every((value) => value === 0)) {
            this.state[0] = 1;
        }
    }

    /** Performs an unsigned 32-bit left bit rotation. */
    rotateLeft(value, shift) {
        return ((value << shift) | (value >>> (32 - shift))) >>> 0;
    }

    /** Advances the xoshiro128** state and returns the next unsigned 32-bit integer. */
    nextUint32() {
        const s = this.state;

        const result =
            Math.imul(this.rotateLeft(Math.imul(s[1], 5) >>> 0, 7), 9) >>> 0;

        const temporary = s[1] << 9;

        s[2] ^= s[0];
        s[3] ^= s[1];
        s[1] ^= s[2];
        s[0] ^= s[3];

        s[2] ^= temporary;
        s[3] = this.rotateLeft(s[3], 11);

        return result;
    }

    /** Returns a uniformly distributed float in [0, 1). */
    next() {
        return this.nextUint32() / 4294967296;
    }

    /**
     * Returns an integer in the inclusive range [min, max].
     * Rejection sampling avoids modulo bias.
     */
    nextInt(min, max) {
        if (
            !Number.isSafeInteger(min) ||
            !Number.isSafeInteger(max) ||
            max < min
        ) {
            throw new RangeError(
                "Random integer bounds must be safe integers with max >= min.",
            );
        }

        const range = max - min + 1;

        if (range > 4294967296) {
            throw new RangeError(
                "Random integer ranges cannot exceed 2^32 values.",
            );
        }

        if (range === 1) {
            return min;
        }

        // Largest multiple of `range` within 2^32; values >= limit are rejected for uniformity.
        const limit = Math.floor(4294967296 / range) * range;

        let value;

        do {
            value = this.nextUint32();
        } while (value >= limit);

        return min + (value % range);
    }

    /** Performs an in-place Fisher-Yates shuffle on `array` and returns it. */
    shuffle(array) {
        for (let i = array.length - 1; i > 0; i--) {
            const j = this.nextInt(0, i);

            [array[i], array[j]] = [array[j], array[i]];
        }

        return array;
    }
}
