/**
 * Canonical equipment anatomy inspired by ADOM and Caves of Qud:
 * body armor layers, primary/off-hand melee, missile & ammunition, thrown,
 * utility tool slot, gloves, and 10 individual finger slots for rings.
 */

export const RING_SLOT_DEFINITIONS = Object.freeze([
    { id: "ringLeftThumb", label: "Left Thumb", labelKey: "slot.ringLeftThumb", slotType: "ring" },
    { id: "ringLeftIndex", label: "Left Index", labelKey: "slot.ringLeftIndex", slotType: "ring" },
    { id: "ringLeftMiddle", label: "Left Middle", labelKey: "slot.ringLeftMiddle", slotType: "ring" },
    { id: "ringLeftRing", label: "Left Ring Finger", labelKey: "slot.ringLeftRing", slotType: "ring" },
    { id: "ringLeftPinky", label: "Left Pinky", labelKey: "slot.ringLeftPinky", slotType: "ring" },
    { id: "ringRightThumb", label: "Right Thumb", labelKey: "slot.ringRightThumb", slotType: "ring" },
    { id: "ringRightIndex", label: "Right Index", labelKey: "slot.ringRightIndex", slotType: "ring" },
    { id: "ringRightMiddle", label: "Right Middle", labelKey: "slot.ringRightMiddle", slotType: "ring" },
    { id: "ringRightRing", label: "Right Ring Finger", labelKey: "slot.ringRightRing", slotType: "ring" },
    { id: "ringRightPinky", label: "Right Pinky", labelKey: "slot.ringRightPinky", slotType: "ring" },
]);

export const RING_SLOT_IDS = Object.freeze(
    RING_SLOT_DEFINITIONS.map((slot) => slot.id),
);

export const CORE_EQUIPMENT_SLOTS = Object.freeze([
    { id: "mainHand", label: "Main Hand", labelKey: "slot.mainHand", slotType: "mainHand" },
    { id: "offHand", label: "Off Hand", labelKey: "slot.offHand", slotType: "offHand" },
    { id: "missileWeapon", label: "Missile Weapon", labelKey: "slot.missileWeapon", slotType: "missileWeapon" },
    { id: "ammunition", label: "Ammunition", labelKey: "slot.ammunition", slotType: "ammunition" },
    { id: "thrownWeapon", label: "Thrown Weapon", labelKey: "slot.thrownWeapon", slotType: "thrownWeapon" },
    { id: "tool", label: "Tool", labelKey: "slot.tool", slotType: "tool" },
    { id: "head", label: "Head", labelKey: "slot.head", slotType: "head" },
    { id: "face", label: "Face", labelKey: "slot.face", slotType: "face" },
    { id: "neck", label: "Neck", labelKey: "slot.neck", slotType: "neck" },
    { id: "back", label: "Back", labelKey: "slot.back", slotType: "back" },
    { id: "body", label: "Body", labelKey: "slot.body", slotType: "body" },
    { id: "girdle", label: "Girdle", labelKey: "slot.girdle", slotType: "girdle" },
    { id: "bracers", label: "Bracers", labelKey: "slot.bracers", slotType: "bracers" },
    { id: "gloves", label: "Gloves", labelKey: "slot.gloves", slotType: "gloves" },
    { id: "legs", label: "Legs", labelKey: "slot.legs", slotType: "legs" },
    { id: "boots", label: "Boots", labelKey: "slot.boots", slotType: "boots" },
]);

export const ALL_EQUIPMENT_SLOTS = Object.freeze([
    ...CORE_EQUIPMENT_SLOTS,
    ...RING_SLOT_DEFINITIONS,
]);

export const EQUIPMENT_SLOT_MAP = Object.freeze(
    Object.fromEntries(ALL_EQUIPMENT_SLOTS.map((slot) => [slot.id, slot])),
);

/** Returns true if an item of `itemSlotType` can be equipped into `targetSlotId`. */
export function isItemCompatibleWithSlot(itemSlotType, targetSlotId) {
    const slotDef = EQUIPMENT_SLOT_MAP[targetSlotId];
    if (!slotDef) return false;
    return slotDef.slotType === itemSlotType;
}

/** Returns all slot IDs compatible with `itemSlotType`. */
export function getCompatibleSlotIds(itemSlotType) {
    return ALL_EQUIPMENT_SLOTS.filter((slot) => slot.slotType === itemSlotType).map(
        (slot) => slot.id,
    );
}
