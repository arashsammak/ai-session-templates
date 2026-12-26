/** Dates are Jalali "YYYY-MM-DD". Money is toman. Spending is negative. */
export interface Account { id: string; name: string; bank?: string; type: 'cash' | 'savings'; balance: number; balanceDate: string | null }
export interface Holding { id: string; name: string; unit: string; quantity: number; price: number; priceDate: string }
export interface Tx { id: string; account: string; date: string; time?: string | null; amount: number; balance?: number | null; description: string; ref?: string | null; category: string; sub?: string | null; note?: string | null }
export interface Bill { name: string; amount: number; category: string; essential: boolean; day: number; account: string; match: string; startDate?: string | null; endDate?: string | null }
export interface Income { name: string; amount: number; day: number }
export interface Goal { id: string; name: string; target: number; targetDate?: string | null; current: number; note?: string }
export interface Vault { id: string; group: 'safety' | 'invest' | 'life'; label: string; sub?: string; color: string; monthly: number; match: string; holdingId?: string; accountId?: string; target?: number }
export interface Question { id: string; txIds: string[]; text: string; guess?: string }
export interface Review { verdict: 'good' | 'watch' | 'high'; take: string; suggestion: string }
export interface Advice { tone: 'action' | 'decide' | 'plan'; title: string; body: string }
export interface Ledger {
  meta: { demo?: boolean; today?: string; updatedAt: string | null }
  profile: { name: string | null; emergencyMonths: number }
  accounts: Account[]; holdings: Holding[]; transactions: Tx[]
  recurring: { income: Income[]; expenses: Bill[] }
  goals: Goal[]; snapshots: { date: string; netWorth: number }[]
  vaults: Vault[]; milestones: number[]; review: Record<string, Review>; advice: Advice[]; questions: Question[]
  rules: { match: string; category: string; sub?: string; only?: 'income' | 'expense' }[]
}
