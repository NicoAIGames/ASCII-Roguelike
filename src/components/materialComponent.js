import { Component } from "../ecs/component.js";
import { requireNonEmptyString, requirePositive } from "./validation.js";

/**
 * Describes the physical material composition of an entity as one or more
 * named structural parts measured by mass or volume.
 */
export class MaterialComponent extends Component {
    /**
     * Validates and stores the material parts making up an entity.
     *
     * @param {Array<{id: string, materialId: string, quantity: number, unit: ("mass"|"volume"), role?: string}>} parts - Non-empty list of material parts with unique `id`s.
     */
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

    /**
     * Filters composition parts matching a specific material identifier.
     *
     * @param {string} materialId - Material identifier to match.
     * @returns {Array<Object>} Matching material part entries.
     */
    getPartsByMaterial(materialId) {
        return this.parts.filter((part) => part.materialId === materialId);
    }
}
