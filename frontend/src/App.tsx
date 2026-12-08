import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError } from './api.ts';
import { formatMoney, validateAmount } from './money.ts';
import type { AccountId, BankState, Operation, Transaction } from './types.ts';

const operationLabels: Record<Operation, string> = {
  deposit: 'Deposit',
  withdrawal: 'Withdraw',
  transfer: 'Transfer',
};

function accountName(id: AccountId | null): string {
  return id === 'checking' ? 'Checking' : id === 'savings' ? 'Savings' : '';
}

function transactionDescription(transaction: Transaction): string {
  if (transaction.type === 'deposit') return `Deposit to ${accountName(transaction.toAccountId)}`;
  if (transaction.type === 'withdrawal') return `Withdrawal from ${accountName(transaction.fromAccountId)}`;
  return `${accountName(transaction.fromAccountId)} to ${accountName(transaction.toAccountId)}`;
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit',
});

export function App() {
  const [bank, setBank] = useState<BankState | null>(null);
  const [operation, setOperation] = useState<Operation>('deposit');
  const [accountId, setAccountId] = useState<AccountId>('checking');
  const [toAccountId, setToAccountId] = useState<AccountId>('savings');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [refreshing, setRefreshing] = useState(true);
  const [mustRefresh, setMustRefresh] = useState(false);
  const requestInFlight = useRef(false);

  useEffect(() => {
    let active = true;
    api.getState()
      .then((state) => { if (active) setBank(state); })
      .catch((cause: unknown) => { if (active) setError(errorMessage(cause)); })
      .finally(() => { if (active) setRefreshing(false); });
    return () => { active = false; };
  }, []);

  async function refresh() {
    if (requestInFlight.current) return;
    requestInFlight.current = true;
    setRefreshing(true);
    setError(null);
    setSuccess(null);

    try {
      setBank(await api.getState());
      setMustRefresh(false);
      setSuccess('Balances and history refreshed. Review recent transactions before submitting another operation.');
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setRefreshing(false);
      requestInFlight.current = false;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (requestInFlight.current || mustRefresh || !bank || refreshing) return;
    setError(null);
    setSuccess(null);

    const validationError = validateAmount(amount);
    if (validationError) { setError(validationError); return; }
    if (operation === 'transfer' && accountId === toAccountId) {
      setError('Choose two different accounts.');
      return;
    }

    requestInFlight.current = true;
    setPending(true);
    try {
      const state = operation === 'deposit'
        ? await api.deposit(accountId, amount)
        : operation === 'withdrawal'
          ? await api.withdraw(accountId, amount)
          : await api.transfer(accountId, toAccountId, amount);
      setBank(state);
      setAmount('');
      setSuccess(`${operation === 'withdrawal' ? 'Withdrawal' : operationLabels[operation]} completed.`);
    } catch (cause) {
      setError(errorMessage(cause));
      if (cause instanceof ApiError && cause.outcomeUnknown) setMustRefresh(true);
    } finally {
      setPending(false);
      requestInFlight.current = false;
    }
  }

  const busy = pending || refreshing;

  return (
    <main className="shell">
      <header className="page-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">e.</span>
          <span>everyday<span className="brand-light"> / atm</span></span>
        </div>
        <span className="demo-badge"><span aria-hidden="true" /> Single-user demo</span>
      </header>

      <section className="intro" aria-labelledby="page-title">
        <p className="eyebrow">YOUR MONEY, AT A GLANCE</p>
        <h1 id="page-title">A little more everyday ease.</h1>
        <p>Manage your two accounts and keep every move in view.</p>
      </section>

      <section aria-labelledby="accounts-heading">
        <div className="section-heading">
          <h2 id="accounts-heading">Your accounts</h2>
          <button className="text-button" type="button" onClick={() => void refresh()} disabled={busy}>
            {refreshing ? 'Refreshing…' : 'Refresh balances & history'}
          </button>
        </div>
        <div className="accounts" aria-busy={refreshing}>
          {(bank?.accounts ?? [
            { id: 'checking', name: 'Checking', currency: 'USD', balance: null },
            { id: 'savings', name: 'Savings', currency: 'USD', balance: null },
          ]).map((account) => (
            <article key={account.id} className={`account-card ${account.id}`} aria-label={`${account.name} account`}>
              <div className="account-top"><h3>{account.name}</h3><span>USD</span></div>
              <p className="balance" data-testid={`${account.id}-balance`}>
                {account.balance === null ? '—' : formatMoney(account.balance)}
              </p>
              <p className="account-caption">Available balance</p>
              <span className="card-decoration" aria-hidden="true" />
            </article>
          ))}
        </div>
      </section>

      <div className="workspace">
        <section className="panel operation-panel" aria-labelledby="operation-heading">
          <p className="eyebrow">MAKE A MOVE</p>
          <h2 id="operation-heading">What would you like to do?</h2>
          <form onSubmit={(event) => void submit(event)} noValidate aria-busy={pending}>
            <fieldset disabled={busy || !bank || mustRefresh}>
              <legend className="sr-only">Banking operation</legend>
              <div className="operation-switch" aria-label="Operation">
                {(Object.keys(operationLabels) as Operation[]).map((value) => (
                  <button key={value} type="button" aria-pressed={operation === value}
                    onClick={() => { setOperation(value); setError(null); setSuccess(null); }}>
                    {operationLabels[value]}
                  </button>
                ))}
              </div>

              <label htmlFor="account">{operation === 'transfer' ? 'From account' : 'Account'}</label>
              <select id="account" value={accountId} onChange={(event) => setAccountId(event.target.value as AccountId)}>
                <option value="checking">Checking</option><option value="savings">Savings</option>
              </select>

              {operation === 'transfer' && <>
                <label htmlFor="destination">To account</label>
                <select id="destination" value={toAccountId} onChange={(event) => setToAccountId(event.target.value as AccountId)}>
                  <option value="checking">Checking</option><option value="savings">Savings</option>
                </select>
              </>}

              <label htmlFor="amount">Amount <span className="muted">(USD)</span></label>
              <div className="amount-input"><span aria-hidden="true">$</span>
                <input id="amount" name="amount" type="text" inputMode="decimal" placeholder="0.00" autoComplete="off"
                  maxLength={12} value={amount} onChange={(event) => setAmount(event.target.value)}
                  aria-describedby="amount-hint" required />
              </div>
              <p id="amount-hint" className="field-hint">Use a decimal point and up to two decimal places.</p>
              <button className="primary-button" type="submit">
                {pending ? 'Processing…' : `${operationLabels[operation]} money`}<span aria-hidden="true">↗</span>
              </button>
            </fieldset>
          </form>
          <div className="feedback">
            {error && <p className="message error" role="alert">{error}</p>}
            {success && <p className="message success" role="status">{success}</p>}
          </div>
          <p className="demo-note">In-memory demo. Restarting the API resets both accounts and transaction history.</p>
        </section>

        <section className="panel history-panel" aria-labelledby="history-heading">
          <div className="section-heading history-heading">
            <div><p className="eyebrow">THE FULL PICTURE</p><h2 id="history-heading">Recent activity</h2></div>
            <span className="count-badge" aria-label={`${bank?.transactions.length ?? 0} transactions`}>{bank?.transactions.length ?? 0}</span>
          </div>
          <p className="history-caption">Newest first · Times shown in your local timezone</p>
          {!bank ? <p className="empty-state">{refreshing ? 'Loading your activity…' : 'Refresh to load your activity.'}</p>
            : bank.transactions.length === 0 ? <div className="empty-state">
              <span className="empty-icon" aria-hidden="true">↗</span><h3>A fresh start.</h3>
              <p>Your deposits, withdrawals, and transfers will appear here.</p>
            </div> : <ol className="transaction-list" aria-label="Transaction history">
              {bank.transactions.map((transaction) => (
                <li key={transaction.id} className="transaction" data-testid="transaction">
                  <span className={`transaction-icon ${transaction.type}`} aria-hidden="true">
                    {transaction.type === 'deposit' ? '↓' : transaction.type === 'withdrawal' ? '↑' : '⇄'}
                  </span>
                  <div className="transaction-detail">
                    <h3>{transactionDescription(transaction)}</h3>
                    <time dateTime={transaction.createdAtUtc}>{dateFormatter.format(new Date(transaction.createdAtUtc))}</time>
                    <p className="transaction-reference">Ref. {transaction.id.slice(0, 8)}</p>
                  </div>
                  <p className={`transaction-amount ${transaction.type}`}>
                    {transaction.type === 'deposit' ? '+' : transaction.type === 'withdrawal' ? '−' : ''}{formatMoney(transaction.amount)}
                    <span>USD</span>
                  </p>
                </li>
              ))}
            </ol>}
        </section>
      </div>
      <footer>Everyday ATM <span aria-hidden="true">·</span> Built for a simpler banking demo.</footer>
    </main>
  );
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : 'Something went wrong. Please try again.';
}
