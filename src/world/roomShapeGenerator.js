/**
 * Selects a room shape using weighted random probabilities:
 * 25% rectangle, 20% rounded, 15% oval, 15% cross, 25% irregular.
 */
export function chooseRoomShape(randomInt) {
    const roll = randomInt(0, 99);

    if (roll < 25) return "rectangle";
    if (roll < 45) return "rounded";
    if (roll < 60) return "oval";
    if (roll < 75) return "cross";

    return "irregular";
}

/**
 * Carves an organic, single-component irregular room by expanding a random
 * frontier outward from `(centerX, centerY)` up to 60%–80% of the bounding box.
 */
export function createIrregularRoomTiles(
    room,
    addTile,
    centerX,
    centerY,
    { random, randomInt },
) {
    // Grow a connected organic shape from the room center.
    const targetSize = Math.max(
        1,
        Math.floor(room.width * room.height * (0.6 + random() * 0.2)),
    );

    const selected = new Set();
    const frontier = [];
    const frontierKeys = new Set();

    const addFrontier = (x, y) => {
        const key = `${x},${y}`;

        if (
            x < 0 ||
            x >= room.width ||
            y < 0 ||
            y >= room.height ||
            selected.has(key) ||
            frontierKeys.has(key)
        ) {
            return;
        }

        frontier.push({ x, y });
        frontierKeys.add(key);
    };

    const addSelected = (x, y) => {
        const key = `${x},${y}`;

        if (selected.has(key)) return;

        selected.add(key);
        addTile(x, y);

        addFrontier(x + 1, y);
        addFrontier(x - 1, y);
        addFrontier(x, y + 1);
        addFrontier(x, y - 1);
    };

    addSelected(centerX, centerY);

    while (selected.size < targetSize && frontier.length > 0) {
        const index = randomInt(0, frontier.length - 1);

        const next = frontier.splice(index, 1)[0];
        frontierKeys.delete(`${next.x},${next.y}`);

        addSelected(next.x, next.y);
    }
}

/**
 * Generates the list of world `{ x, y }` floor tile coordinates for `room`
 * based on `room.shape`.
 */
export function createRoomFloorTiles(room, { random, randomInt }) {
    const tiles = [];
    const centerX = Math.floor(room.width / 2);
    const centerY = Math.floor(room.height / 2);

    const addTile = (x, y) => {
        if (x < 0 || x >= room.width || y < 0 || y >= room.height) {
            return;
        }

        tiles.push({
            x: room.x + x,
            y: room.y + y,
        });
    };

    if (room.shape === "rectangle") {
        for (let y = 0; y < room.height; y++) {
            for (let x = 0; x < room.width; x++) {
                addTile(x, y);
            }
        }
    } else if (room.shape === "rounded") {
        for (let y = 0; y < room.height; y++) {
            for (let x = 0; x < room.width; x++) {
                const isCorner =
                    (x === 0 || x === room.width - 1) &&
                    (y === 0 || y === room.height - 1);

                if (!isCorner) {
                    addTile(x, y);
                }
            }
        }
    } else if (room.shape === "oval") {
        const radiusX = Math.max(1, room.width / 2);
        const radiusY = Math.max(1, room.height / 2);

        for (let y = 0; y < room.height; y++) {
            for (let x = 0; x < room.width; x++) {
                const dx = (x - centerX) / radiusX;
                const dy = (y - centerY) / radiusY;

                // Slight 1.05 threshold tolerance avoids overly clipped edge tiles on small grids.
                if (dx * dx + dy * dy <= 1.05) {
                    addTile(x, y);
                }
            }
        }
    } else if (room.shape === "cross") {
        const horizontalThickness = Math.max(
            2,
            Math.floor(room.height * 0.45),
        );

        const verticalThickness = Math.max(2, Math.floor(room.width * 0.45));

        for (let y = 0; y < room.height; y++) {
            for (let x = 0; x < room.width; x++) {
                const horizontal =
                    Math.abs(y - centerY) <= horizontalThickness / 2;

                const vertical =
                    Math.abs(x - centerX) <= verticalThickness / 2;

                if (horizontal || vertical) {
                    addTile(x, y);
                }
            }
        }
    } else if (room.shape === "irregular") {
        createIrregularRoomTiles(room, addTile, centerX, centerY, {
            random,
            randomInt,
        });
    }

    return tiles;
}
