import { Component } from "../ecs/component.js";
import {
    LEVEL_UP_ATTRIBUTE_POINTS,
    LEVEL_UP_SKILL_INTERVAL,
    getXpRequiredForNextLevel,
} from "../systems/attributeRules.js";

/**
 * Tracks character level, accumulated experience points, unspent level-up
 * attribute/skill points, and unlocked placeholder skills.
 */
export class ExperienceComponent extends Component {
    constructor({
        level = 1,
        xp = 0,
        totalXpEarned = 0,
        unspentAttributePoints = 0,
        unspentSkillPoints = 0,
        purchasedSkills = [],
    } = {}) {
        super();
        if (!Number.isInteger(level) || level < 1) {
            throw new RangeError("Level must be an integer >= 1.");
        }
        if (!Number.isFinite(xp) || xp < 0) {
            throw new RangeError("XP must be a non-negative finite number.");
        }

        this.level = level;
        this.xp = xp;
        this.totalXpEarned = totalXpEarned;
        this.unspentAttributePoints = unspentAttributePoints;
        this.unspentSkillPoints = unspentSkillPoints;
        this.purchasedSkills = [...purchasedSkills];
    }

    /** Returns XP needed to advance from the current level to the next. */
    getXpToNextLevel() {
        return getXpRequiredForNextLevel(this.level);
    }

    /**
     * Awards `amount` XP and advances levels cleanly (granting `1` attribute
     * point per level and `1` skill point on every 5th level).
     */
    grantXp(amount) {
        if (typeof amount !== "number" || !Number.isFinite(amount) || amount < 0) {
            throw new RangeError("XP amount must be a non-negative number.");
        }

        const wholeXp = Math.floor(amount);
        this.xp += wholeXp;
        this.totalXpEarned += wholeXp;

        let levelsGained = 0;
        let attributePointsGained = 0;
        let skillPointsGained = 0;

        while (this.xp >= this.getXpToNextLevel()) {
            this.xp -= this.getXpToNextLevel();
            this.level += 1;
            levelsGained += 1;

            this.unspentAttributePoints += LEVEL_UP_ATTRIBUTE_POINTS;
            attributePointsGained += LEVEL_UP_ATTRIBUTE_POINTS;

            if (this.level % LEVEL_UP_SKILL_INTERVAL === 0) {
                this.unspentSkillPoints += 1;
                skillPointsGained += 1;
            }
        }

        return {
            xpGained: wholeXp,
            levelsGained,
            newLevel: this.level,
            attributePointsGained,
            skillPointsGained,
        };
    }

    /** Consumes 1 unspent attribute point if available. */
    spendAttributePoint() {
        if (this.unspentAttributePoints <= 0) return false;
        this.unspentAttributePoints -= 1;
        return true;
    }

    /** Returns how many stacks (`0..maxStacks`) of `skillId` have been learned. */
    getSkillRank(skillId) {
        let count = 0;
        for (const id of this.purchasedSkills) {
            if (id === skillId) count += 1;
        }
        return count;
    }

    /** Returns true if at least 1 rank of `skillId` is learned. */
    hasSkill(skillId) {
        return this.getSkillRank(skillId) > 0;
    }

    /** Consumes 1 unspent skill point and records `skillId` up to `maxStacks`. */
    spendSkillPoint(skillId, { maxStacks = 1 } = {}) {
        if (this.unspentSkillPoints <= 0) return false;
        if (this.getSkillRank(skillId) >= maxStacks) return false;
        this.unspentSkillPoints -= 1;
        this.purchasedSkills.push(skillId);
        return true;
    }

    /** Returns a plain UI/snapshot summary of current level and XP progress. */
    getSummary() {
        const skillRanks = {};
        for (const id of this.purchasedSkills) {
            skillRanks[id] = (skillRanks[id] ?? 0) + 1;
        }
        return {
            level: this.level,
            xp: this.xp,
            xpToNext: this.getXpToNextLevel(),
            totalXpEarned: this.totalXpEarned,
            unspentAttributePoints: this.unspentAttributePoints,
            unspentSkillPoints: this.unspentSkillPoints,
            purchasedSkills: [...this.purchasedSkills],
            skillRanks,
        };
    }
}
