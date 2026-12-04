import { MaterialComponent } from "../components/materialComponent.js";
import { MaterialRegistry } from "./materialRegistry.js";

/**
 * Computes derived physical and thermal properties for an entity's composite
 * MaterialComponent by resolving each part against a MaterialRegistry.
 */
export class MaterialProperties {
    /**
     * @param {MaterialComponent} materialComponent - The entity's material parts composition.
     * @param {MaterialRegistry} registry - Registry providing material physical/thermal definitions.
     */
    constructor(materialComponent, registry) {
        if (!(materialComponent instanceof MaterialComponent)) {
            throw new TypeError("Expected a MaterialComponent.");
        }

        if (!(registry instanceof MaterialRegistry)) {
            throw new TypeError("Expected a MaterialRegistry.");
        }

        this.materialComponent = materialComponent;
        this.registry = registry;
    }

    /**
     * Resolves every component part against the registry and normalizes its
     * quantity into both mass (kg) and volume (m^3) using material density.
     *
     * @returns {Array<object>} Resolved part descriptors including material definitions, massKg, and volumeM3.
     */
    getParts() {
        return this.materialComponent.parts.map((part) => {
            const material = this.registry.get(part.materialId);

            if (!material) {
                throw new Error(`Unknown material: ${part.materialId}`);
            }

            let massKg;
            let volumeM3;

            // Convert whichever unit the part specifies into both mass and volume
            // via density = mass / volume.
            if (part.unit === "mass") {
                massKg = part.quantity;
                volumeM3 = massKg / material.physical.densityKgPerM3;
            } else {
                volumeM3 = part.quantity;
                massKg = volumeM3 * material.physical.densityKgPerM3;
            }

            return {
                id: part.id,
                materialId: part.materialId,
                role: part.role,
                material,
                massKg,
                volumeM3,
            };
        });
    }

    /**
     * Returns the combined mass of all parts in kilograms.
     *
     * @returns {number} Total mass in kg.
     */
    getTotalMassKg() {
        return this.getParts().reduce((total, part) => total + part.massKg, 0);
    }

    /**
     * Returns the combined volume of all parts in cubic meters.
     *
     * @returns {number} Total volume in m^3.
     */
    getTotalVolumeM3() {
        return this.getParts().reduce(
            (total, part) => total + part.volumeM3,
            0,
        );
    }

    /**
     * Returns the total mass (kg) contributed by parts matching `materialId`.
     *
     * @param {string} materialId - Material identifier to filter by.
     * @returns {number} Mass in kg for the specified material.
     */
    getMaterialMassKg(materialId) {
        return this.getParts()
            .filter((part) => part.materialId === materialId)
            .reduce((total, part) => total + part.massKg, 0);
    }

    /**
     * Returns the total volume (m^3) contributed by parts matching `materialId`.
     *
     * @param {string} materialId - Material identifier to filter by.
     * @returns {number} Volume in m^3 for the specified material.
     */
    getMaterialVolumeM3(materialId) {
        return this.getParts()
            .filter((part) => part.materialId === materialId)
            .reduce((total, part) => total + part.volumeM3, 0);
    }

    /**
     * Returns the fraction [0, 1] of total mass composed of `materialId`, or 0 when massless.
     *
     * @param {string} materialId - Material identifier to measure.
     * @returns {number} Mass fraction in [0, 1].
     */
    getMassFraction(materialId) {
        const totalMass = this.getTotalMassKg();

        if (totalMass === 0) {
            return 0;
        }

        return this.getMaterialMassKg(materialId) / totalMass;
    }

    /**
     * Returns the fraction [0, 1] of total volume composed of `materialId`, or 0 when empty.
     *
     * @param {string} materialId - Material identifier to measure.
     * @returns {number} Volume fraction in [0, 1].
     */
    getVolumeFraction(materialId) {
        const totalVolume = this.getTotalVolumeM3();

        if (totalVolume === 0) {
            return 0;
        }

        return this.getMaterialVolumeM3(materialId) / totalVolume;
    }

    /**
     * Checks whether any part in the composition uses `materialId`.
     *
     * @param {string} materialId - Material identifier to look up.
     * @returns {boolean} True if at least one part has this materialId.
     */
    containsMaterial(materialId) {
        return this.materialComponent.parts.some(
            (part) => part.materialId === materialId,
        );
    }

    /**
     * Sums the heat capacity (J/K) across all parts (`sum(massKg * specificHeatCapacity)`).
     *
     * @returns {number} Total heat capacity in J/K.
     */
    getTotalHeatCapacityJPerK() {
        return this.getParts().reduce((total, part) => {
            return (
                total +
                part.massKg * part.material.thermal.specificHeatCapacityJPerKgK
            );
        }, 0);
    }

    /**
     * Computes the mass-weighted effective specific heat capacity (J/(kg*K)).
     *
     * @returns {number} Effective specific heat capacity in J/(kg*K), or 0 if total mass is 0.
     */
    getEffectiveSpecificHeatCapacityJPerKgK() {
        const totalMass = this.getTotalMassKg();

        if (totalMass === 0) {
            return 0;
        }

        return this.getTotalHeatCapacityJPerK() / totalMass;
    }
}
