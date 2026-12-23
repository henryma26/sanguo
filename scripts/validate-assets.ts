/**
 * Commercial Asset & Data Integrity Validator:
 * 1. Validates all archetypes, skills, enemies, stages, and character JSONs via Zod schemas.
 * 2. Verifies every referenced texture atlas JSON, PNG/WebP image, and audio file exists under `public/`.
 * 3. Verifies naming conventions, atlas image references, and non-empty dimensions.
 *
 * Usage: npx tsx scripts/validate-assets.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  ArchetypeSchema,
  CharacterSchema,
  EnemyArchetypeSchema,
  SkillSchema,
  StageSchema,
} from '../src/schemas';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');

let errors = 0;
let checks = 0;

function ok(msg: string): void {
  checks++;
  console.log(`  ✓ ${msg}`);
}

function fail(msg: string): void {
  checks++;
  errors++;
  console.error(`  ✗ ${msg}`);
}

function readJson(filePath: string): unknown {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function assertPublicAsset(relPath: string, owner: string): string | null {
  const full = path.join(PUBLIC_DIR, relPath);
  if (!fs.existsSync(full)) {
    fail(`${owner}: missing asset public/${relPath}`);
    return null;
  }
  const stat = fs.statSync(full);
  if (stat.size <= 0) {
    fail(`${owner}: empty asset public/${relPath}`);
    return null;
  }
  ok(`${owner}: public/${relPath} (${Math.round(stat.size / 1024)} KB)`);
  return full;
}

function validateAtlas(relJsonPath: string, owner: string): void {
  const fullJson = assertPublicAsset(relJsonPath, owner);
  if (!fullJson) return;
  const parsed = readJson(fullJson) as {
    meta?: { image?: string; size?: { w?: number; h?: number } };
    frames?: Record<string, unknown>;
    animations?: Record<string, unknown[]>;
  };
  if (!parsed.meta?.image) {
    fail(`${owner}: atlas ${relJsonPath} missing meta.image`);
    return;
  }
  if (!parsed.meta.size?.w || !parsed.meta.size?.h) {
    fail(`${owner}: atlas ${relJsonPath} invalid meta.size`);
  }
  const dir = path.dirname(relJsonPath);
  const imgRel = parsed.meta.image.includes('/') ? parsed.meta.image : path.join(dir, parsed.meta.image);
  assertPublicAsset(imgRel, `${owner} atlas image`);
}

function main(): void {
  console.log('=== Validating Archetypes ===');
  const archDir = path.join(ROOT, 'src/data/archetypes');
  const archIds = new Set<string>();
  for (const file of fs.readdirSync(archDir).filter((f) => f.endsWith('.json'))) {
    const data = ArchetypeSchema.parse(readJson(path.join(archDir, file)));
    archIds.add(data.id);
    ok(`archetype/${file} -> id="${data.id}" (${data.bones.length} bones)`);
  }

  console.log('\n=== Validating Skills ===');
  const skillsRaw = readJson(path.join(ROOT, 'src/data/skills/skills.json')) as unknown[];
  const skillIds = new Set<string>();
  for (const s of skillsRaw) {
    const parsed = SkillSchema.parse(s);
    skillIds.add(parsed.id);
    ok(`skill "${parsed.id}" (${parsed.delivery})`);
  }

  console.log('\n=== Validating Enemies ===');
  const enemiesRaw = readJson(path.join(ROOT, 'src/data/stages/enemies.json')) as unknown[];
  const enemyIds = new Set<string>();
  for (const e of enemiesRaw) {
    const parsed = EnemyArchetypeSchema.parse(e);
    enemyIds.add(parsed.id);
    ok(`enemy "${parsed.id}" (HP=${parsed.hp})`);
  }
  validateAtlas('assets/enemies/yellow_turban_enemies.json', 'yellow_turban_enemies');

  console.log('\n=== Validating Characters & Texture Atlases ===');
  const charDir = path.join(ROOT, 'src/data/characters');
  const charIds = new Set<string>();
  for (const file of fs.readdirSync(charDir).filter((f) => f.endsWith('.json') && f !== 'manifest.json')) {
    if (!/^[a-z0-9_]+\.json$/.test(file)) {
      fail(`Character filename "${file}" must be snake_case`);
    }
    const ch = CharacterSchema.parse(readJson(path.join(charDir, file)));
    charIds.add(ch.id);
    if (!archIds.has(ch.archetypeId)) fail(`${ch.id}: unknown archetypeId "${ch.archetypeId}"`);
    if (!skillIds.has(ch.basicSkillId)) fail(`${ch.id}: unknown basicSkillId "${ch.basicSkillId}"`);
    if (!skillIds.has(ch.ultimateSkillId)) fail(`${ch.id}: unknown ultimateSkillId "${ch.ultimateSkillId}"`);

    validateAtlas(ch.visual.atlasPath, ch.id);
    if (ch.visual.spritesheetAtlasPath) {
      validateAtlas(ch.visual.spritesheetAtlasPath, `${ch.id} (spritesheet)`);
    }
    if (ch.visual.portraitPath) {
      assertPublicAsset(ch.visual.portraitPath, `${ch.id} portrait`);
    }
  }

  console.log('\n=== Validating Stages ===');
  for (const stageFile of ['stage1_shu.json', 'stage2_altar.json', 'stage3_wheat.json', 'stage4_chibi.json', 'stage5_changban.json']) {
    const stage = StageSchema.parse(readJson(path.join(ROOT, `src/data/stages/${stageFile}`)));
    assertPublicAsset(stage.mapTexturePath, stage.id);
    assertPublicAsset(stage.bgmPath, stage.id);
    for (const hid of stage.allowedHeroIds) {
      if (!charIds.has(hid)) fail(`${stage.id}: unknown hero "${hid}"`);
    }
    for (const wave of stage.waves) {
      for (const grp of wave.groups) {
        if (!enemyIds.has(grp.enemyId)) fail(`${stage.id} wave ${wave.id}: unknown enemy "${grp.enemyId}"`);
      }
    }
    ok(`stage "${stage.id}" (${stage.waves.length} waves, ${stage.pedestals.length} pedestals)`);
  }

  console.log(`\nValidation finished: ${checks} checks, ${errors} errors.`);
  if (errors > 0) process.exit(1);
}

main();
