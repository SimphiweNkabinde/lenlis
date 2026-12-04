import type { Folder } from "./types";

/** Depth-first flatten of the folder tree, in sort order. */
export function flattenFolders(folders: Folder[], parentId: string | null = null, depth = 0): { folder: Folder; depth: number }[] {
  return folders
    .filter((f) => f.parentId === parentId)
    .flatMap((f) => [{ folder: f, depth }, ...flattenFolders(folders, f.id, depth + 1)]);
}

export function folderPath(folders: Folder[], id: string | null): Folder[] {
  const path: Folder[] = [];
  let cur = id ? folders.find((f) => f.id === id) : undefined;
  while (cur) {
    path.unshift(cur);
    cur = cur.parentId ? folders.find((f) => f.id === cur!.parentId) : undefined;
  }
  return path;
}

export function descendantIds(folders: Folder[], id: string) {
  const out = new Set([id]);
  for (let grew = true; grew; ) {
    grew = false;
    for (const f of folders) if (f.parentId && out.has(f.parentId) && !out.has(f.id)) (out.add(f.id), (grew = true));
  }
  return out;
}
