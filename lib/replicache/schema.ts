import { z } from "zod";

const id = z.uuid();
const sortKey = z.string().min(1).max(64);
const permission = z.enum(["read", "edit"]);

// One schema per mutator. Shared by the client (optimistic) and server (authoritative) implementations.
export const mutationSchemas = {
  createFolder: z.object({ id, name: z.string().trim().min(1).max(100), parentId: id.nullable(), sortKey }),
  renameFolder: z.object({ id, name: z.string().trim().min(1).max(100) }),
  deleteFolder: z.object({ id }),

  createList: z.object({ id, title: z.string().trim().max(200), folderId: id.nullable(), sortKey }),
  updateList: z.object({
    id,
    title: z.string().trim().max(200).optional(),
    isPrivate: z.boolean().optional(),
    showCheckboxes: z.boolean().optional(),
    showQuantity: z.boolean().optional(),
  }),
  moveList: z.object({ id, folderId: id.nullable(), sortKey }),
  deleteList: z.object({ id }),

  createItem: z.object({ id, listId: id, text: z.string().max(2000), sortKey, quantity: z.number().min(0).optional() }),
  updateItem: z.object({ id, text: z.string().max(2000).optional(), checked: z.boolean().optional(), quantity: z.number().min(0).optional() }),
  moveItem: z.object({ id, sortKey }),
  deleteItem: z.object({ id }),

  setMemberPermission: z.object({ listId: id, userId: id, permission }),
  removeMember: z.object({ listId: id, userId: id }),
  removeInvite: z.object({ listId: id, email: z.string().max(320) }),

  updateProfile: z.object({ name: z.string().trim().min(1).max(80) }),
};

export type MutatorName = keyof typeof mutationSchemas;
export type MutatorArgs = { [K in MutatorName]: z.infer<(typeof mutationSchemas)[K]> };
