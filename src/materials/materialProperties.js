import { MaterialComponent } from "../components/materialComponent.js";
import { MaterialRegistry } from "./materialRegistry.js";

export class MaterialProperties {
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

    getParts() {
        return this.materialComponent.parts.map((part) => {
            const material = this.registry.get(part.materialId);

            if (!material) {
                throw new Error(`Unknown material: ${part.materialId}`);
            }

            let massKg;
            let volumeM3;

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

    getTotalMassKg() {
        return this.getParts().reduce((total, part) => total + part.massKg, 0);
    }

    getTotalVolumeM3() {
        return this.getParts().reduce(
            (total, part) => total + part.volumeM3,
            0,
        );
    }

    getMaterialMassKg(materialId) {
        return this.getParts()
            .filter((part) => part.materialId === materialId)
            .reduce((total, part) => total + part.massKg, 0);
    }

    getMaterialVolumeM3(materialId) {
        return this.getParts()
            .filter((part) => part.materialId === materialId)
            .reduce((total, part) => total + part.volumeM3, 0);
    }

    getMassFraction(materialId) {
        const totalMass = this.getTotalMassKg();

        if (totalMass === 0) {
            return 0;
        }

        return this.getMaterialMassKg(materialId) / totalMass;
    }

    getVolumeFraction(materialId) {
        const totalVolume = this.getTotalVolumeM3();

        if (totalVolume === 0) {
            return 0;
        }

        return this.getMaterialVolumeM3(materialId) / totalVolume;
    }

    containsMaterial(materialId) {
        return this.materialComponent.parts.some(
            (part) => part.materialId === materialId,
        );
    }

    getTotalHeatCapacityJPerK() {
        return this.getParts().reduce((total, part) => {
            return (
                total +
                part.massKg * part.material.thermal.specificHeatCapacityJPerKgK
            );
        }, 0);
    }

    getEffectiveSpecificHeatCapacityJPerKgK() {
        const totalMass = this.getTotalMassKg();

        if (totalMass === 0) {
            return 0;
        }

        return this.getTotalHeatCapacityJPerK() / totalMass;
    }
}
