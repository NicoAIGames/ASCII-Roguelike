export class MaterialRegistry {
    constructor() {
        this.materials = new Map();
    }

    register(definition) {
        this.validate(definition);

        if (this.materials.has(definition.id)) {
            throw new Error(`Material already registered: ${definition.id}`);
        }

        const stored = structuredClone(definition);
        this.materials.set(stored.id, this.deepFreeze(stored));

        return this.materials.get(definition.id);
    }

    get(id) {
        return this.materials.get(id);
    }

    has(id) {
        return this.materials.has(id);
    }

    getAll() {
        return [...this.materials.values()];
    }

    validate(definition) {
        if (!definition || typeof definition !== "object") {
            throw new TypeError("Material definition must be an object.");
        }

        if (typeof definition.id !== "string" || definition.id.trim() === "") {
            throw new TypeError("Material ID must be a non-empty string.");
        }

        if (
            typeof definition.name !== "string" ||
            definition.name.trim() === ""
        ) {
            throw new TypeError("Material name must be a non-empty string.");
        }

        const categories = ["physical", "thermal", "combustion", "electrical"];

        for (const category of categories) {
            if (
                !definition[category] ||
                typeof definition[category] !== "object"
            ) {
                throw new TypeError(
                    `Material must define ${category} properties.`,
                );
            }
        }

        const { densityKgPerM3, hardness, porosity } = definition.physical;

        this.requirePositive(densityKgPerM3, "densityKgPerM3");
        this.requireNonNegative(hardness, "hardness");
        this.requireUnitInterval(porosity, "porosity");

        const {
            specificHeatCapacityJPerKgK,
            conductivityWPerMK,
            meltingPointC,
        } = definition.thermal;

        this.requirePositive(
            specificHeatCapacityJPerKgK,
            "specificHeatCapacityJPerKgK",
        );
        this.requireNonNegative(conductivityWPerMK, "conductivityWPerMK");

        if (meltingPointC !== null) {
            this.requireFinite(meltingPointC, "meltingPointC");
        }

        const {
            flammability,
            ignitionTemperatureC,
            heatOfCombustionJPerKg,
            smokeYield,
        } = definition.combustion;

        this.requireUnitInterval(flammability, "flammability");
        this.requireUnitInterval(smokeYield, "smokeYield");

        if (flammability > 0) {
            this.requireFinite(ignitionTemperatureC, "ignitionTemperatureC");
            this.requirePositive(
                heatOfCombustionJPerKg,
                "heatOfCombustionJPerKg",
            );
        } else if (
            ignitionTemperatureC !== null ||
            heatOfCombustionJPerKg !== null
        ) {
            throw new Error(
                "Non-flammable materials must use null ignition " +
                    "temperature and combustion energy.",
            );
        }

        this.requireNonNegative(
            definition.electrical.conductivitySPerM,
            "conductivitySPerM",
        );

        if (definition.interactionModifiers !== undefined) {
            if (!Array.isArray(definition.interactionModifiers)) {
                throw new TypeError("interactionModifiers must be an array.");
            }

            const ids = new Set();

            for (const rule of definition.interactionModifiers) {
                if (typeof rule.id !== "string" || rule.id.trim() === "") {
                    throw new TypeError(
                        "Material interaction rule needs an ID.",
                    );
                }

                if (ids.has(rule.id)) {
                    throw new Error(
                        `Duplicate material interaction rule: ${rule.id}`,
                    );
                }

                ids.add(rule.id);

                if (
                    typeof rule.interactionType !== "string" ||
                    rule.interactionType.trim() === ""
                ) {
                    throw new TypeError(
                        "Material interaction rule needs an interaction type.",
                    );
                }

                if (
                    !["multiply", "add", "set", "immune", "absorb"].includes(
                        rule.mode,
                    )
                ) {
                    throw new TypeError(
                        `Invalid material interaction mode: ${rule.mode}`,
                    );
                }

                const value = rule.value ?? 0;

                if (typeof value !== "number" || !Number.isFinite(value)) {
                    throw new TypeError(
                        "Material interaction value must be finite.",
                    );
                }

                if (rule.mode === "multiply" || rule.mode === "set") {
                    if (value < 0) {
                        throw new RangeError(
                            "Material interaction value cannot be negative.",
                        );
                    }
                }

                if (rule.mode === "absorb" && (value < 0 || value > 1)) {
                    throw new RangeError("Absorption must be between 0 and 1.");
                }
            }
        }

        if (
            !Array.isArray(definition.tags) ||
            definition.tags.some(
                (tag) => typeof tag !== "string" || tag.trim() === "",
            )
        ) {
            throw new TypeError("Material tags must be non-empty strings.");
        }
    }

    requireFinite(value, name) {
        if (typeof value !== "number" || !Number.isFinite(value)) {
            throw new TypeError(`${name} must be a finite number.`);
        }
    }

    requirePositive(value, name) {
        this.requireFinite(value, name);

        if (value <= 0) {
            throw new RangeError(`${name} must be greater than zero.`);
        }
    }

    requireNonNegative(value, name) {
        this.requireFinite(value, name);

        if (value < 0) {
            throw new RangeError(`${name} cannot be negative.`);
        }
    }

    requireUnitInterval(value, name) {
        this.requireFinite(value, name);

        if (value < 0 || value > 1) {
            throw new RangeError(`${name} must be between 0 and 1.`);
        }
    }

    deepFreeze(object) {
        Object.freeze(object);

        for (const value of Object.values(object)) {
            if (value && typeof value === "object" && !Object.isFrozen(value)) {
                this.deepFreeze(value);
            }
        }

        return object;
    }
}
