export type ItemKind = 'board' | 'pieces' | 'avatar';
export type ItemSlot = 'board' | 'pieces' | 'avatar';

export interface ShopItem {
  id: string;
  kind: ItemKind;
  slot: ItemSlot;
  price: number;
  free?: boolean;
  preview?: string[];
  frame?: string;
  emoji?: string;
}

export const CATALOGUE: ShopItem[] = [
  // boards
  { id: 'board-classic', kind: 'board', slot: 'board', price: 0, free: true, preview: ['#ecdab9', '#7fa87f'], frame: '#7c5731' },
  { id: 'board-forest', kind: 'board', slot: 'board', price: 180, preview: ['#e3e9d2', '#6f9a6b'], frame: '#3f5537' },
  { id: 'board-midnight', kind: 'board', slot: 'board', price: 240, preview: ['#8a97b8', '#39435f'], frame: '#1d2438' },
  { id: 'board-sand', kind: 'board', slot: 'board', price: 260, preview: ['#f2e6cc', '#c9a97a'], frame: '#7a5a34' },
  { id: 'board-coral', kind: 'board', slot: 'board', price: 300, preview: ['#f7dfd2', '#c97a6b'], frame: '#6f3a31' },
  { id: 'board-neon', kind: 'board', slot: 'board', price: 360, preview: ['#cdf7e6', '#2d7d6b'], frame: '#123a33' },

  // pieces
  { id: 'pieces-classic', kind: 'pieces', slot: 'pieces', price: 0, free: true, preview: ['#f8f8f4', '#2f2f2b'] },
  { id: 'pieces-outline', kind: 'pieces', slot: 'pieces', price: 220, preview: ['#1b2028', '#e5e7eb'] },
  { id: 'pieces-gold', kind: 'pieces', slot: 'pieces', price: 320, preview: ['#f6e7c1', '#3a2a12'] },
  { id: 'pieces-emerald', kind: 'pieces', slot: 'pieces', price: 380, preview: ['#d7f5e6', '#0f4c3a'] },

  // avatars
  { id: 'avatar-pawn', kind: 'avatar', slot: 'avatar', price: 0, free: true, emoji: '♟' },
  { id: 'avatar-knight', kind: 'avatar', slot: 'avatar', price: 60, emoji: '♞' },
  { id: 'avatar-queen', kind: 'avatar', slot: 'avatar', price: 90, emoji: '♛' },
  { id: 'avatar-king', kind: 'avatar', slot: 'avatar', price: 120, emoji: '♚' },
  { id: 'avatar-robot', kind: 'avatar', slot: 'avatar', price: 140, emoji: '🤖' },
  { id: 'avatar-brain', kind: 'avatar', slot: 'avatar', price: 180, emoji: '🧠' },
];

export const DEFAULT_LOADOUT = {
  board: 'board-classic',
  pieces: 'pieces-classic',
  avatar: 'avatar-pawn',
};

export const FREE_ITEMS = CATALOGUE.filter(item => item.free || item.price === 0).map(item => item.id);

export const STARTER_COINS = 120;

export function itemById(id: string): ShopItem | null {
  return CATALOGUE.find(item => item.id === id) || null;
}
