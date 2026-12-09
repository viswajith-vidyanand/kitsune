/**
 * Skills — the Agent-Skills pattern (ui-spec §13, decisions D10).
 * skills/*.md with YAML-ish frontmatter (name/description) + body. The body is
 * injected into agent system prompts; users can edit without touching code.
 */

import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface Skill {
  id: string;
  name: string;
  description: string;
  body: string;
  file: string;
}

const SKILLS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../skills");

export class SkillError extends Error {}

/** Minimal frontmatter parser: `---\\nname: x\\ndescription: y\\n---\\nbody`. */
export function parseSkillFile(id: string, raw: string, file = ""): Skill {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw);
  if (!m) throw new SkillError(`${id}: missing frontmatter (--- name: … description: … ---)`);
  const fields: Record<string, string> = {};
  for (const line of (m[1] ?? "").split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line.trim());
    if (kv?.[1] !== undefined) fields[kv[1]] = (kv[2] ?? "").trim().replace(/^["']|["']$/g, "");
  }
  if (!fields.name) throw new SkillError(`${id}: frontmatter needs 'name'`);
  if (!fields.description) throw new SkillError(`${id}: frontmatter needs 'description'`);
  return { id, name: fields.name, description: fields.description, body: (m[2] ?? "").trim(), file };
}

export async function loadSkills(dir = SKILLS_DIR): Promise<{ skills: Skill[]; errors: string[] }> {
  const skills: Skill[] = [];
  const errors: string[] = [];
  let entries: string[] = [];
  try {
    entries = await readdir(dir);
  } catch {
    return { skills, errors: [`skills dir not found: ${dir}`] };
  }
  for (const entry of entries.sort()) {
    const sd = path.join(dir, entry);
    try {
      if (!(await stat(sd)).isDirectory()) continue; // README.md etc. are not skills
      const raw = await readFile(path.join(sd, "SKILL.md"), "utf8");
      skills.push(parseSkillFile(entry, raw, path.join(sd, "SKILL.md")));
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
    }
  }
  return { skills, errors };
}

/** System-prompt section for a set of skills (documented format for agents). */
export function skillSection(skills: Skill[]): string {
  if (skills.length === 0) return "";
  return [
    "## Teaching skills (follow the ones relevant to the task)",
    ...skills.map((s) => `### ${s.name}\n${s.description}\n${s.body}`)
  ].join("\n\n");
}