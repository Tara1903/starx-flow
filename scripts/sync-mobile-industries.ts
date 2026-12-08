/**
 * Generates mobile/shared Kotlin Multiplatform IndustryRegistry.kt directly from the authoritative
 * web TypeScript registry (`src/lib/industries/registry.ts` + `templates.ts`).
 *
 * Usage: npx tsx scripts/sync-mobile-industries.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import { INDUSTRY_CATEGORIES, INDUSTRY_REGISTRY } from '../src/lib/industries/registry';
import { INDUSTRY_INTELLIGENCE_TEMPLATES } from '../src/lib/industries/templates';

function kStr(value: string): string {
  return JSON.stringify(value).replace(/\$/g, '\\$');
}

function kList(values: string[]): string {
  if (!values || values.length === 0) return 'emptyList()';
  return `listOf(${values.map(kStr).join(', ')})`;
}

const catLines = INDUSTRY_CATEGORIES.map(
  (c) =>
    `        IndustryCategoryModel(id = ${kStr(c.id)}, label = ${kStr(c.label)}, description = ${kStr(c.description)}, order = ${c.order})`
);

const indLines = INDUSTRY_REGISTRY.map((i) => {
  const cat = INDUSTRY_CATEGORIES.find((c) => c.id === i.categoryId)!;
  const tpl =
    INDUSTRY_INTELLIGENCE_TEMPLATES[i.templateId] ||
    INDUSTRY_INTELLIGENCE_TEMPLATES[cat.defaultTemplateId] ||
    INDUSTRY_INTELLIGENCE_TEMPLATES['general-business'];
  const questions =
    i.suggestedQuestions && i.suggestedQuestions.length > 0
      ? i.suggestedQuestions
      : tpl.suggestedSandboxQuestions;

  return `        IndustryPresetModel(
            id = ${kStr(i.id)},
            categoryId = ${kStr(i.categoryId)},
            label = ${kStr(i.label)},
            alternativeNames = ${kList(i.alternativeNames)},
            aliases = ${kList(i.aliases)},
            legacyIds = ${kList(i.legacyIds)},
            templateId = ${kStr(i.templateId)},
            templateVersion = ${kStr(i.templateVersion)},
            suggestedQuestions = ${kList(questions)}
        )`;
});

const kotlinSource = `// AUTO-GENERATED FILE — DO NOT EDIT MANUALLY.
// Source of truth: src/lib/industries/registry.ts & templates.ts
// Regenerate via: npx tsx scripts/sync-mobile-industries.ts

package com.starxflow.shared.domain.model

import kotlin.math.abs
import kotlin.math.min

data class IndustryCategoryModel(
    val id: String,
    val label: String,
    val description: String,
    val order: Int
)

data class IndustryPresetModel(
    val id: String,
    val categoryId: String,
    val label: String,
    val alternativeNames: List<String> = emptyList(),
    val aliases: List<String> = emptyList(),
    val legacyIds: List<String> = emptyList(),
    val templateId: String,
    val templateVersion: String,
    val suggestedQuestions: List<String> = emptyList()
)

object IndustryRegistry {
    val categories: List<IndustryCategoryModel> = listOf(
${catLines.join(',\n')}
    )

    val industries: List<IndustryPresetModel> = listOf(
${indLines.join(',\n')}
    )

    private val categoryMap: Map<String, IndustryCategoryModel> by lazy {
        categories.associateBy { it.id }
    }

    fun categoryFor(categoryId: String): IndustryCategoryModel? = categoryMap[categoryId]

    fun byCategory(categoryId: String): List<IndustryPresetModel> =
        industries.filter { it.categoryId == categoryId }

    private fun normalize(value: String): String {
        val sb = StringBuilder()
        var prevSpace = true
        for (ch in value.lowercase().replace("&", " and ")) {
            val keep = ch in 'a'..'z' || ch in '0'..'9' || ch == '-'
            if (keep) {
                sb.append(ch)
                prevSpace = false
            } else if (!prevSpace) {
                sb.append(' ')
                prevSpace = true
            }
        }
        return sb.toString().trim()
    }

    private fun editDistance(a: String, b: String): Int {
        if (a == b) return 0
        val la = a.length
        val lb = b.length
        if (abs(la - lb) > 3) return 4
        val dp = IntArray(lb + 1) { it }
        for (i in 1..la) {
            var prev = dp[0]
            dp[0] = i
            for (j in 1..lb) {
                val temp = dp[j]
                val cost = if (a[i - 1] == b[j - 1]) 0 else 1
                dp[j] = min(min(dp[j] + 1, dp[j - 1] + 1), prev + cost)
                prev = temp
            }
        }
        return dp[lb]
    }

    private fun scoreField(qNorm: String, qTokens: List<String>, candidate: String): Int {
        val cNorm = normalize(candidate)
        if (cNorm.isEmpty()) return 0
        if (cNorm == qNorm) return 100
        if (cNorm.startsWith(qNorm)) return 85
        if (cNorm.contains(qNorm)) return 72

        val cTokens = cNorm.split(' ', '-').filter { it.length >= 2 }
        if (qTokens.isEmpty() || cTokens.isEmpty()) return 0

        var matched = 0
        var total = 0
        for (qt in qTokens) {
            var best = 0
            for (ct in cTokens) {
                if (ct == qt) {
                    best = maxOf(best, 65)
                } else if (ct.startsWith(qt) || qt.startsWith(ct)) {
                    best = maxOf(best, 52)
                } else {
                    val maxLen = maxOf(qt.length, ct.length)
                    val threshold = when {
                        maxLen <= 3 -> 0
                        maxLen <= 6 -> 1
                        else -> 2
                    }
                    if (threshold > 0) {
                        val d = editDistance(qt, ct)
                        if (d <= threshold) {
                            best = maxOf(best, if (d == 1) 42 else 30)
                        }
                    }
                }
            }
            if (best > 0) {
                matched++
                total += best
            }
        }
        if (matched == 0) return 0
        val coverage = matched.toDouble() / qTokens.size.toDouble()
        if (qTokens.size > 1 && coverage < 0.5) return 0
        return ((total.toDouble() / qTokens.size.toDouble()) * coverage).toInt()
    }

    fun resolveIndustry(input: String?): IndustryPresetModel? {
        if (input.isNullOrBlank()) return null
        val trimmed = input.trim()
        industries.firstOrNull { it.id == trimmed }?.let { return it }

        val norm = normalize(trimmed)
        for (ind in industries) {
            if (normalize(ind.label) == norm) return ind
            if (ind.legacyIds.any { it.equals(trimmed, ignoreCase = true) || normalize(it) == norm }) return ind
            if (ind.alternativeNames.any { normalize(it) == norm }) return ind
        }
        for (ind in industries) {
            if (ind.aliases.any { normalize(it) == norm }) return ind
        }
        return null
    }

    fun search(query: String, categoryId: String? = null, limit: Int = 50): List<IndustryPresetModel> {
        val qNorm = normalize(query)
        val pool = if (categoryId != null) byCategory(categoryId) else industries
        if (qNorm.isEmpty()) return pool.take(limit)

        val qTokens = qNorm.split(' ', '-').filter { it.length >= 2 }
        return pool.mapNotNull { ind ->
            val catLabel = categoryMap[ind.categoryId]?.label ?: ""
            val labelScore = scoreField(qNorm, qTokens, ind.label)
            val idScore = scoreField(qNorm, qTokens, ind.id.replace('-', ' '))
            val altScore = ind.alternativeNames.maxOfOrNull { scoreField(qNorm, qTokens, it) } ?: 0
            val aliasScore = ind.aliases.maxOfOrNull { scoreField(qNorm, qTokens, it) } ?: 0
            val legacyScore = ind.legacyIds.maxOfOrNull { scoreField(qNorm, qTokens, it) } ?: 0
            val catScore = (scoreField(qNorm, qTokens, catLabel) * 0.72).toInt()

            val best = listOf(
                labelScore,
                idScore,
                (altScore * 0.96).toInt(),
                (aliasScore * 0.94).toInt(),
                (legacyScore * 0.90).toInt(),
                catScore
            ).max()

            if (best >= 26) ind to best else null
        }
            .sortedWith(compareByDescending<Pair<IndustryPresetModel, Int>> { it.second }.thenBy { it.first.label })
            .take(limit)
            .map { it.first }
    }
}
`;

const targetPath = path.join(
  process.cwd(),
  'mobile',
  'shared',
  'src',
  'commonMain',
  'kotlin',
  'com',
  'starxflow',
  'shared',
  'domain',
  'model',
  'IndustryRegistry.kt'
);

fs.mkdirSync(path.dirname(targetPath), { recursive: true });
fs.writeFileSync(targetPath, kotlinSource, 'utf8');
console.log(
  `Synchronized ${INDUSTRY_CATEGORIES.length} categories & ${INDUSTRY_REGISTRY.length} industries -> ${targetPath}`
);
