import { Component } from "../ecs/component.js";
import { requireNonEmptyString, requirePositive } from "./validation.js";

export class MaterialComponent extends Component {
    constructor(parts) {
        super();

        if (!Array.isArray(parts) || parts.length === 0) {
            throw new TypeError(
                "Material composition must contain at least one part.",
            );
        }

        const ids = new Set();

        this.parts = parts.map((part) => {
            requireNonEmptyString(part.id, "part.id");
            requireNonEmptyString(part.materialId, "part.materialId");
            requirePositive(part.quantity, "part.quantity");

            if (ids.has(part.id)) {
                throw new Error(`Duplicate material part ID: ${part.id}`);
            }

            ids.add(part.id);

            if (!["mass", "volume"].includes(part.unit)) {
                throw new TypeError(
                    'Material part unit must be "mass" or "volume".',
                );
            }

            if (part.role !== undefined && typeof part.role !== "string") {
                throw new TypeError("part.role must be a string.");
            }

            return {
                id: part.id,
                materialId: part.materialId,
                quantity: part.quantity,
                unit: part.unit,
                role: part.role ?? "",
            };
        });
    }

    getPartsByMaterial(materialId) {
        return this.parts.filter((part) => part.materialId === materialId);
    }
}
