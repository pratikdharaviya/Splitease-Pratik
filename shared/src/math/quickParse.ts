import type { ExpenseCategory } from '../types/domain.js';
import { parseMoneyToPaise } from './money.js';

export interface QuickParseMember {
  userId: string;
  name: string;
}

export interface ParsedQuickExpense {
  description: string;
  amountPaise: number | null;
  category: ExpenseCategory;
  paidByUserId: string;
  participantIds: string[];
  raw: string;
}

const CATEGORY_KEYWORDS: Array<{ category: ExpenseCategory; words: string[] }> = [
  { category: 'rent', words: ['rent', 'lease', 'deposit', 'maintenance', 'flat rent'] },
  {
    category: 'utilities',
    words: [
      'wifi',
      'wi-fi',
      'internet',
      'broadband',
      'electricity',
      'electric',
      'water',
      'gas',
      'cylinder',
      'bill',
      'recharge',
    ],
  },
  {
    category: 'groceries',
    words: [
      'grocery',
      'groceries',
      'milk',
      'veggies',
      'vegetables',
      'fruits',
      'zepto',
      'blinkit',
      'instamart',
      'bigbasket',
      'dmart',
      'ration',
    ],
  },
  {
    category: 'food',
    words: [
      'dinner',
      'lunch',
      'breakfast',
      'coffee',
      'chai',
      'tea',
      'pizza',
      'burger',
      'swiggy',
      'zomato',
      'restaurant',
      'cafe',
      'mess',
      'food',
      'snacks',
      'drinks',
      'biryani',
    ],
  },
  {
    category: 'travel',
    words: [
      'cab',
      'auto',
      'uber',
      'ola',
      'rapido',
      'fuel',
      'petrol',
      'diesel',
      'bus',
      'train',
      'flight',
      'toll',
      'metro',
      'parking',
      'trip',
      'hotel',
      'stay',
    ],
  },
  {
    category: 'household',
    words: [
      'maid',
      'cook',
      'cleaning',
      'detergent',
      'soap',
      'tissue',
      'trash',
      'plumber',
      'electrician',
      'supplies',
      'laundry',
    ],
  },
];

function inferCategory(text: string): ExpenseCategory {
  const lower = text.toLowerCase();
  for (const entry of CATEGORY_KEYWORDS) {
    for (const word of entry.words) {
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`\\b${escaped}\\b`, 'i').test(lower)) {
        return entry.category;
      }
    }
  }
  return 'other';
}

function matchMemberByToken(
  token: string,
  members: QuickParseMember[],
  currentUserId: string,
): string | null {
  const clean = token.trim().toLowerCase();
  if (!clean) return null;
  if (clean === 'me' || clean === 'i' || clean === 'myself') return currentUserId;

  const exact = members.find((m) => m.name.toLowerCase() === clean);
  if (exact) return exact.userId;

  const firstName = members.find((m) => m.name.toLowerCase().split(/\s+/)[0] === clean);
  if (firstName) return firstName.userId;

  const prefix = members.find((m) => m.name.toLowerCase().startsWith(clean));
  return prefix?.userId ?? null;
}

/**
 * Deterministic, offline natural-language parser for quick expense entry.
 * Examples:
 *   "Dinner at MTR 1240 paid by Ananya"
 *   "Auto ₹280.50 split with Rohan, Meera"
 *   "Wifi bill 999 paid by me"
 */
export function parseNaturalExpense(
  input: string,
  members: QuickParseMember[],
  currentUserId: string,
): ParsedQuickExpense {
  let working = input.trim();
  let paidByUserId = currentUserId;
  let participantIds = members.map((m) => m.userId);
  let amountPaise: number | null = null;

  // 1. Extract "paid by <name>"
  const paidByMatch = working.match(/\b(?:paid\s+by|by)\s+([a-zA-Z]+(?:\s+[a-zA-Z]+)?)/i);
  if (paidByMatch && paidByMatch[1]) {
    const matched = matchMemberByToken(paidByMatch[1], members, currentUserId);
    if (matched) {
      paidByUserId = matched;
      working = working.replace(paidByMatch[0], ' ');
    } else {
      const singleToken = paidByMatch[1].split(/\s+/)[0] ?? '';
      const firstMatched = matchMemberByToken(singleToken, members, currentUserId);
      if (firstMatched) {
        paidByUserId = firstMatched;
        const singleRegex = new RegExp(`\\b(?:paid\\s+by|by)\\s+${singleToken}\\b`, 'i');
        working = working.replace(singleRegex, ' ');
      }
    }
  }

  // 2. Extract "split with/between <names>"
  const splitMatch = working.match(/\bsplit\s+(?:with|between)\s+([a-zA-Z,\s&]+)$/i);
  if (splitMatch && splitMatch[1]) {
    const tokens = splitMatch[1]
      .split(/,|&|\band\b/i)
      .map((t) => t.trim())
      .filter(Boolean);
    const resolved = new Set<string>();
    for (const token of tokens) {
      const id = matchMemberByToken(token, members, currentUserId);
      if (id) resolved.add(id);
    }
    if (resolved.size > 0) {
      resolved.add(paidByUserId);
      participantIds = [...resolved];
      working = working.replace(splitMatch[0], ' ');
    }
  }

  // Strip trailing "split equal(ly)" noise
  working = working.replace(/\bsplit\s+equal(?:ly)?\b/gi, ' ');

  // 3. Extract monetary amount (supports ₹, Rs., INR, $, €, £ prefixes and commas)
  const amountRegex =
    /(?:₹|rs\.?|inr|\$|€|£)?\s*(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)\b/i;
  const amountMatch = working.match(amountRegex);
  if (amountMatch && amountMatch[1]) {
    const normalized = amountMatch[1].replace(/,/g, '');
    const parsed = parseMoneyToPaise(normalized);
    if (parsed !== null && parsed > 0) {
      amountPaise = parsed;
      working = working.replace(amountMatch[0], ' ');
    }
  }

  const description = working
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–,]+|[\s\-–,]+$/g, '')
    .trim();
  const category = inferCategory(description || input);

  return {
    description: description || 'Shared expense',
    amountPaise,
    category,
    paidByUserId,
    participantIds,
    raw: input,
  };
}
