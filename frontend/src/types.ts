export type AccountId = 'checking' | 'savings';
export type Operation = 'deposit' | 'withdrawal' | 'transfer';

export interface Account {
  id: AccountId;
  name: string;
  currency: 'USD';
  balance: string;
}

export interface Transaction {
  id: string;
  sequence: number;
  type: Operation;
  amount: string;
  fromAccountId: AccountId | null;
  toAccountId: AccountId | null;
  createdAtUtc: string;
}

export interface BankState {
  version: number;
  accounts: Account[];
  transactions: Transaction[];
}
