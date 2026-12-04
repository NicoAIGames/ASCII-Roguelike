function requirePositiveEntityId(entityId) {
    if (!Number.isInteger(entityId) || entityId <= 0) {
        throw new TypeError("Entity ID must be a positive integer.");
    }
}

function requireNonNegativeTick(tick, name = "tick") {
    if (!Number.isSafeInteger(tick) || tick < 0) {
        throw new RangeError(`${name} must be a non-negative safe integer.`);
    }
}

/**
 * Priority event scheduler tracking when active actors get their next turn
 * or resolve a delayed/charged windup action on the integer tick clock.
 *
 * Tie-breaking on identical ticks prefers higher effective `maximumAP`,
 * falling back to lower `entityId` for strict determinism.
 */
export class TurnScheduler {
    constructor() {
        this.entries = new Map();
    }

    /** Schedules `entityId` to take its next turn at `nextTurnTime`. */
    scheduleActor(entityId, nextTurnTime) {
        requirePositiveEntityId(entityId);
        requireNonNegativeTick(nextTurnTime, "nextTurnTime");

        this.entries.set(entityId, {
            entityId,
            nextTurnTime,
            pendingAction: null,
        });
    }

    /**
     * Schedules a pre-resolution windup action to resolve at `resolveAtTime`,
     * followed by `recoveryTime` ticks before the actor's next turn.
     */
    schedulePendingAction(
        entityId,
        resolveAtTime,
        recoveryTime,
        payload = null,
    ) {
        requirePositiveEntityId(entityId);
        requireNonNegativeTick(resolveAtTime, "resolveAtTime");
        requireNonNegativeTick(recoveryTime, "recoveryTime");

        this.entries.set(entityId, {
            entityId,
            nextTurnTime: null,
            pendingAction: {
                resolveAtTime,
                recoveryTime,
                payload,
            },
        });
    }

    /** Returns true if `entityId` has a scheduled entry. */
    hasActor(entityId) {
        return this.entries.has(entityId);
    }

    /** Returns a shallow clone of `entityId`'s schedule record, or `null`. */
    getActor(entityId) {
        const entry = this.entries.get(entityId);
        if (!entry) return null;

        return {
            entityId: entry.entityId,
            nextTurnTime: entry.nextTurnTime,
            pendingAction: entry.pendingAction
                ? { ...entry.pendingAction }
                : null,
        };
    }

    /** Cancels all future scheduled turns/windups for `entityId` (e.g. on death or floor change). */
    removeActor(entityId) {
        return this.entries.delete(entityId);
    }

    /** Returns all currently scheduled entity IDs. */
    getActorIds() {
        return [...this.entries.keys()];
    }

    /**
     * Aligns any scheduled turn times for `entityIds` that fell behind `minTime`
     * up to `minTime` (used when returning to a paused floor).
     */
    alignActorsToTime(entityIds, minTime) {
        requireNonNegativeTick(minTime, "minTime");

        for (const entityId of entityIds) {
            const entry = this.entries.get(entityId);
            if (!entry) continue;

            if (entry.nextTurnTime !== null && entry.nextTurnTime < minTime) {
                entry.nextTurnTime = minTime;
            }

            if (
                entry.pendingAction &&
                entry.pendingAction.resolveAtTime < minTime
            ) {
                entry.pendingAction.resolveAtTime = minTime;
            }
        }
    }

    /** Returns the scheduled time for an entry (pending action takes precedence). */
    getEntryEventTime(entry) {
        if (entry.pendingAction) {
            return entry.pendingAction.resolveAtTime;
        }
        return entry.nextTurnTime;
    }

    /** Returns the earliest scheduled tick across all actors, or `null`. */
    peekNextDueTime() {
        let earliest = null;

        for (const entry of this.entries.values()) {
            const time = this.getEntryEventTime(entry);
            if (time === null) continue;

            if (earliest === null || time < earliest) {
                earliest = time;
            }
        }

        return earliest;
    }

    /** Returns the player's next scheduled event tick, or `null`. */
    getNextPlayerTime(playerId) {
        const entry = this.entries.get(playerId);
        return entry ? this.getEntryEventTime(entry) : null;
    }

    /**
     * Pops and returns the earliest due event at or before `upToTime`,
     * breaking equal-tick ties via higher `getTieBreakScore(entityId)` (`maximumAP`).
     *
     * @param {number} upToTime - Maximum tick threshold to pop.
     * @param {(entityId: number) => number} [getTieBreakScore] - Initiative tie-breaker.
     * @returns {object|null} Due event descriptor, or `null` if nothing is due.
     */
    popNextDueEvent(upToTime, getTieBreakScore = () => 100) {
        requireNonNegativeTick(upToTime, "upToTime");

        let bestEntry = null;
        let bestTime = Infinity;
        let bestTieScore = -Infinity;

        for (const entry of this.entries.values()) {
            const eventTime = this.getEntryEventTime(entry);
            if (eventTime === null || eventTime > upToTime) continue;

            const tieScore = getTieBreakScore(entry.entityId);

            if (
                eventTime < bestTime ||
                (eventTime === bestTime &&
                    (tieScore > bestTieScore ||
                        (tieScore === bestTieScore &&
                            entry.entityId < bestEntry.entityId)))
            ) {
                bestEntry = entry;
                bestTime = eventTime;
                bestTieScore = tieScore;
            }
        }

        if (!bestEntry) return null;

        if (bestEntry.pendingAction) {
            const pending = bestEntry.pendingAction;
            bestEntry.pendingAction = null;
            return {
                kind: "pending_action",
                entityId: bestEntry.entityId,
                time: bestTime,
                recoveryTime: pending.recoveryTime,
                payload: pending.payload,
            };
        }

        bestEntry.nextTurnTime = null;
        return {
            kind: "turn",
            entityId: bestEntry.entityId,
            time: bestTime,
        };
    }

    /** Serializes scheduler entries for snapshots/save states. */
    toJSON() {
        return [...this.entries.values()].map((entry) => ({
            entityId: entry.entityId,
            nextTurnTime: entry.nextTurnTime,
            pendingAction: entry.pendingAction
                ? { ...entry.pendingAction }
                : null,
        }));
    }

    /** Restores scheduler state from serialized entries. */
    restore(entries = []) {
        this.entries.clear();
        for (const entry of entries) {
            this.entries.set(entry.entityId, {
                entityId: entry.entityId,
                nextTurnTime: entry.nextTurnTime ?? null,
                pendingAction: entry.pendingAction
                    ? { ...entry.pendingAction }
                    : null,
            });
        }
    }
}
