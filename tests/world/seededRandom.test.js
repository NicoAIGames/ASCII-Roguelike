import test from "node:test";
import assert from "node:assert/strict";

import {
    SeededRandom,
    normalizeSeed,
    deriveSeed,
    createWorldSeed,
} from "../../src/world/seededRandom.js";

test("same seed produces the same random sequence", () => {
    const first = new SeededRandom(12345);
    const second = new SeededRandom(12345);

    for (let i = 0; i < 100; i++) {
        assert.equal(first.next(), second.next());
    }
});

test("128-bit hexadecimal seeds produce reproducible sequences", () => {
    const seed = "0123456789abcdef0123456789abcdef";

    const first = new SeededRandom(seed);
    const second = new SeededRandom(seed);

    for (let i = 0; i < 100; i++) {
        assert.equal(first.nextUint32(), second.nextUint32());
    }
});

test("different seeds produce different sequences", () => {
    const first = new SeededRandom(12345);
    const second = new SeededRandom(54321);

    const firstSequence = Array.from({ length: 20 }, () => first.nextUint32());

    const secondSequence = Array.from({ length: 20 }, () =>
        second.nextUint32(),
    );

    assert.notDeepEqual(firstSequence, secondSequence);
});

test("numeric seeds normalize to 128-bit hexadecimal strings", () => {
    assert.equal(normalizeSeed(1), "00000000000000000000000000000001");
});

test("seed normalization accepts hexadecimal strings", () => {
    assert.equal(
        normalizeSeed("0123456789ABCDEF0123456789ABCDEF"),
        "0123456789abcdef0123456789abcdef",
    );
});

test("seed normalization rejects invalid seeds", () => {
    assert.throws(() => normalizeSeed("123"), TypeError);
    assert.throws(() => normalizeSeed(1.5), TypeError);
    assert.throws(() => normalizeSeed(Number.MAX_SAFE_INTEGER + 1), TypeError);
});

test("derived seeds are deterministic", () => {
    const first = deriveSeed(12345, "level", 1, "layout");
    const second = deriveSeed(12345, "level", 1, "layout");

    assert.equal(first, second);
    assert.equal(first.length, 32);
});

test("different levels receive different derived seeds", () => {
    const levelOne = deriveSeed(12345, "level", 1, "layout");
    const levelTwo = deriveSeed(12345, "level", 2, "layout");

    assert.notEqual(levelOne, levelTwo);
});

test("different generation systems receive different derived seeds", () => {
    const layoutSeed = deriveSeed(12345, "level", 1, "layout");
    const enemySeed = deriveSeed(12345, "level", 1, "enemies");

    assert.notEqual(layoutSeed, enemySeed);
});

test("generation subsystems have independent random sequences", () => {
    const layoutSeed = deriveSeed(12345, "level", 1, "layout");
    const enemySeed = deriveSeed(12345, "level", 1, "enemies");

    const layoutRandom = new SeededRandom(layoutSeed);
    const enemyRandom = new SeededRandom(enemySeed);

    // Consume many values from layout generation.
    for (let i = 0; i < 1000; i++) {
        layoutRandom.next();
    }

    // Enemy generation starts from its own independent seed.
    const enemyValue = enemyRandom.next();

    const freshEnemyRandom = new SeededRandom(enemySeed);

    assert.equal(enemyValue, freshEnemyRandom.next());
});

test("integer generation respects inclusive bounds", () => {
    const random = new SeededRandom(12345);

    for (let i = 0; i < 1000; i++) {
        const value = random.nextInt(3, 8);

        assert.ok(value >= 3);
        assert.ok(value <= 8);
        assert.ok(Number.isInteger(value));
    }
});

test("shuffle is reproducible", () => {
    const first = new SeededRandom(12345);
    const second = new SeededRandom(12345);

    const firstArray = [1, 2, 3, 4, 5, 6, 7, 8];
    const secondArray = [1, 2, 3, 4, 5, 6, 7, 8];

    first.shuffle(firstArray);
    second.shuffle(secondArray);

    assert.deepEqual(firstArray, secondArray);
});

test("world seed generation returns a 128-bit hexadecimal seed", () => {
    const seed = createWorldSeed();

    assert.match(seed, /^[0-9a-f]{32}$/);
});
