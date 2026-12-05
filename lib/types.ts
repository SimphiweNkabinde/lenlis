export type Permission = "read" | "edit";
export type Role = "owner" | Permission;

export type Profile = { id: string; name: string; email: string };
export type Folder = { id: string; name: string; parentId: string | null; sortKey: string };
export type List = {
  id: string;
  ownerId: string;
  folderId: string | null; // only meaningful for the owner; null for shared lists
  title: string;
  isPrivate: boolean;
  showCheckboxes: boolean;
  sortKey: string;
  myRole: Role;
  showQuantity: boolean;
};
export type Item = { id: string; listId: string; text: string; checked: boolean; sortKey: string, quantity: number | null };
export type Member = {
  listId: string;
  userId: string;
  name: string;
  email: string | null; // only visible to the list owner (and yourself)
  permission: Role;
};
export type Invite = { listId: string; email: string; permission: Permission };

// Replicache key layout
export const keys = {
  profile: "profile",
  folder: (id: string) => `folder/${id}`,
  list: (id: string) => `list/${id}`,
  item: (listId: string, id: string) => `item/${listId}/${id}`,
  itemsOf: (listId: string) => `item/${listId}/`,
  member: (listId: string, userId: string) => `member/${listId}/${userId}`,
  membersOf: (listId: string) => `member/${listId}/`,
  invite: (listId: string, email: string) => `invite/${listId}/${email}`,
  invitesOf: (listId: string) => `invite/${listId}/`,
};
