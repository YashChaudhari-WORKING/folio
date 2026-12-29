export type UserId = 'maya' | 'leo' | 'nina';
export type Role = 'owner' | 'editor' | 'viewer';
export interface User {
  id: UserId;
  name: string;
  email: string;
  initials: string;
  color: string;
  title: string;
}
export const USERS: User[] = [
  {
    id: 'maya',
    name: 'Maya Chen',
    email: 'maya@ajaia.demo',
    initials: 'MC',
    color: 'coral',
    title: 'Product designer',
  },
  {
    id: 'leo',
    name: 'Leo Martin',
    email: 'leo@ajaia.demo',
    initials: 'LM',
    color: 'blue',
    title: 'Product engineer',
  },
  {
    id: 'nina',
    name: 'Nina Patel',
    email: 'nina@ajaia.demo',
    initials: 'NP',
    color: 'purple',
    title: 'Team lead',
  },
];
export interface RichNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: { type: string; attrs?: Record<string, unknown> }[];
  content?: RichNode[];
}
export interface DocumentSummary {
  id: string;
  title: string;
  ownerId: UserId;
  role: Role;
  preview: string;
  createdAt: string;
  updatedAt: string;
  revision: number;
  memberCount: number;
  wordCount: number;
}
export interface Document extends DocumentSummary {
  content: RichNode;
}
export interface Share {
  userId: UserId;
  role: 'editor' | 'viewer';
}
export interface Access {
  ownerId: UserId;
  shares: Share[];
}
