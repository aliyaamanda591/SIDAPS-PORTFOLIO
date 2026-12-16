import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const projectIdPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export async function loadProject<T>(root: string, id: string): Promise<T | null> {
  if (!projectIdPattern.test(id)) return null;
  try {
    return JSON.parse(await readFile(join(root, id, 'project.json'), 'utf8')) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
}

export async function saveProject(root: string, project: { id: string }) {
  const folder = join(root, project.id);
  await mkdir(folder, { recursive: true });
  const temporary = join(folder, randomUUID() + '.tmp');
  await writeFile(temporary, JSON.stringify(project, null, 2), { flag: 'wx' });
  await rename(temporary, join(folder, 'project.json'));
}

export async function projectIds(root: string) {
  await mkdir(root, { recursive: true });
  const entries = await readdir(root, { withFileTypes: true });
  return entries.filter(entry => entry.isDirectory() && projectIdPattern.test(entry.name)).map(entry => entry.name);
}
