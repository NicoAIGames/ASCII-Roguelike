import { ExperienceComponent } from "../components/experienceComponent.js";
import { StatModifierComponent } from "../components/statModifierComponent.js";
import { HealthComponent } from "../components/healthComponent.js";
import { ResourcePoolComponent } from "../components/resourcePoolComponent.js";
import {
    getMinLevelForTier,
    getSkillDefinition,
} from "../skills/skillDefinitions.js";

const SKILL_MODIFIER_PREFIX = "skill:";

/**
 * Handles skill tier unlock validation, stackable/subskill learning,
 * and synchronization of passive skill modifiers into `StatModifierComponent`.
 */
export class SkillSystem {
    constructor(statResolver) {
        this.statResolver = statResolver;
    }

    /** Rebuilds all passive `skill:` stat modifiers from `ExperienceComponent`. */
    syncSkillModifiers(entity) {
        const exp = entity.getComponent(ExperienceComponent);
        const modComp = entity.getComponent(StatModifierComponent);
        if (!modComp) return;

        for (const existing of modComp.getAllModifiers()) {
            if (existing.id.startsWith(SKILL_MODIFIER_PREFIX)) {
                modComp.removeModifier(existing.id);
            }
        }

        if (exp) {
            if (exp.hasSkill("iron_skin")) {
                modComp.addModifier({
                    id: `${SKILL_MODIFIER_PREFIX}iron_skin:minDamageOnHit`,
                    stat: "minDamageOnHit",
                    mode: "add",
                    value: -1,
                });
            }

            if (exp.hasSkill("reinforced_plating")) {
                modComp.addModifier({
                    id: `${SKILL_MODIFIER_PREFIX}reinforced_plating:flatArmor`,
                    stat: "flatArmor",
                    mode: "add",
                    value: 2,
                });
            }

            const reflexRank = exp.getSkillRank("quick_reflexes");
            if (reflexRank > 0) {
                modComp.addModifier({
                    id: `${SKILL_MODIFIER_PREFIX}quick_reflexes:maximumAP`,
                    stat: "maximumAP",
                    mode: "add",
                    value: 5 * Math.min(4, reflexRank),
                });
            }
        }

        if (this.statResolver) {
            const derived = this.statResolver.getDerivedCombatStats(entity);
            const health = entity.getComponent(HealthComponent);
            if (health) {
                health.maximum = derived.maxHealth;
                health.current = Math.min(health.current, health.maximum);
            }
            const resources = entity.getComponent(ResourcePoolComponent);
            if (resources) {
                resources.syncMaxima(derived.maxStamina, derived.maxMana);
            }
        }
    }

    /**
     * Validates whether `entity` can learn/upgrade `skillId` right now.
     */
    canLearnSkill(entity, skillId) {
        const skill = getSkillDefinition(skillId);
        if (!skill) {
            return { allowed: false, reason: "unknown_skill" };
        }

        const exp = entity.getComponent(ExperienceComponent);
        if (!exp) {
            return { allowed: false, reason: "missing_experience" };
        }

        if (exp.unspentSkillPoints <= 0) {
            return { allowed: false, reason: "no_skill_points" };
        }

        const minLevel = getMinLevelForTier(skill.tier);
        if (exp.level < minLevel) {
            return {
                allowed: false,
                reason: "tier_locked",
                requiredLevel: minLevel,
            };
        }

        if (skill.parentSkillId && !exp.hasSkill(skill.parentSkillId)) {
            return {
                allowed: false,
                reason: "missing_parent_skill",
                parentSkillId: skill.parentSkillId,
            };
        }

        const currentRank = exp.getSkillRank(skillId);
        const maxStacks = skill.maxStacks ?? 1;
        if (currentRank >= maxStacks) {
            return { allowed: false, reason: "max_rank_reached" };
        }

        return { allowed: true, skill, nextRank: currentRank + 1 };
    }

    /** Consumes 1 skill point, learns `skillId`, and updates passive modifiers. */
    learnSkill(entity, skillId) {
        const check = this.canLearnSkill(entity, skillId);
        if (!check.allowed) {
            return { success: false, ...check };
        }

        const exp = entity.getComponent(ExperienceComponent);
        const maxStacks = check.skill.maxStacks ?? 1;
        if (!exp.spendSkillPoint(skillId, { maxStacks })) {
            return { success: false, reason: "spend_failed" };
        }

        this.syncSkillModifiers(entity);
        return {
            success: true,
            skill: check.skill,
            rank: exp.getSkillRank(skillId),
        };
    }
}
