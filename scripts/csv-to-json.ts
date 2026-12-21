/**
 * Commercial Character Data Pipeline:
 * Reads `src/data/characters/characters.csv`, validates every row against
 * Zod `CharacterSchema`, and emits individual JSON files + `index.json` manifest.
 *
 * Usage: npx tsx scripts/csv-to-json.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { CharacterSchema, type CharacterDef } from '../src/schemas/character';

const ROOT = process.cwd();
const CSV_PATH = path.join(ROOT, 'src/data/characters/characters.csv');
const OUT_DIR = path.join(ROOT, 'src/data/characters');

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function main(): void {
  const raw = fs.readFileSync(CSV_PATH, 'utf8').trim();
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('characters.csv must contain a header and at least one character row');
  }

  const headers = parseCsvLine(lines[0]);
  const generated: CharacterDef[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvLine(lines[i]);
    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? '';
    });

    // Preserve any hand-tuned `parts` overrides from existing JSON if present!
    const targetPath = path.join(OUT_DIR, `${row.id}.json`);
    let existingParts: CharacterDef['visual']['parts'] = {};
    if (fs.existsSync(targetPath)) {
      try {
        const prev = JSON.parse(fs.readFileSync(targetPath, 'utf8')) as Partial<CharacterDef>;
        if (prev.visual?.parts) existingParts = prev.visual.parts;
      } catch {
        // ignore invalid prior JSON
      }
    }

    const candidate = {
      id: row.id,
      name: row.name,
      title: row.title,
      faction: row.faction,
      rarity: row.rarity || 'SSR',
      archetypeId: row.archetypeId,
      roleTag: row.roleTag,
      styleTag: row.styleTag,
      basicSkillId: row.basicSkillId,
      ultimateSkillId: row.ultimateSkillId,
      stats: {
        maxHp: Number(row.maxHp),
        attack: Number(row.attack),
        attackSpeed: Number(row.attackSpeed),
        range: Number(row.range),
        critChance: Number(row.critChance),
        critMultiplier: Number(row.critMultiplier),
        armorPen: Number(row.armorPen),
        deployCost: Number(row.deployCost),
        upgradeCosts: [Number(row.upgradeCost1), Number(row.upgradeCost2)],
      },
      visual: {
        renderer: row.renderer || 'cutout',
        atlasPath: row.atlasPath,
        spritesheetAtlasPath: row.spritesheetAtlasPath || undefined,
        portraitPath: row.portraitPath || undefined,
        scale: Number(row.scale || 1),
        accentColor: row.accentColor,
        parts: existingParts,
        tierWeaponTints:
          row.tierTint1 && row.tierTint2 && row.tierTint3
            ? [row.tierTint1, row.tierTint2, row.tierTint3]
            : undefined,
      },
      audio: {
        attackSfx: row.attackSfx || 'clash',
        ultimateSfx: row.ultimateSfx || 'horn',
        deploySfx: row.deploySfx || 'horn',
      },
    };

    const parsed = CharacterSchema.parse(candidate);
    fs.writeFileSync(targetPath, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8');
    generated.push(parsed);
    console.log(`✓ Validated & wrote ${path.relative(ROOT, targetPath)}`);
  }

  const manifestPath = path.join(OUT_DIR, 'manifest.json');
  fs.writeFileSync(manifestPath, `${JSON.stringify(generated, null, 2)}\n`, 'utf8');
  console.log(`✓ Wrote manifest (${generated.length} characters) -> ${path.relative(ROOT, manifestPath)}`);
}

main();
