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

const operationIconPaths: Record<Operation, string> = {
  deposit: 'M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4',
  withdrawal: 'M12 16V4m-5 5 5-5 5 5M4 17v4h16v-4',
  transfer: 'M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4',
};

function OperationIcon({ operation }: { operation: Operation }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={operationIconPaths[operation]} />
    </svg>
  );
}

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
          <span className="brand-mark" aria-hidden="true">e/</span>
          <span>everyday<span className="brand-light">THE PERSONAL ATM</span></span>
        </div>
        <span className="demo-badge">Single-user demo <span aria-hidden="true">/</span> USD</span>
      </header>

      <section className="intro" aria-labelledby="page-title">
        <div>
          <p className="eyebrow">DEPOSIT / WITHDRAW / TRANSFER</p>
          <h1 id="page-title">Your money. <em>Your move.</em></h1>
          <p className="intro-description">Deposit, withdraw, or move money between your accounts.</p>
        </div>
        <div className="intro-note" aria-label="Two accounts, one place">
          <span aria-hidden="true">02</span>
          <p>Two accounts.<br />One place.</p>
        </div>
      </section>

      <section aria-labelledby="accounts-heading">
        <div className="section-heading">
          <h2 id="accounts-heading"><span className="section-number" aria-hidden="true">01 /</span> Your accounts</h2>
          <button className="text-button" type="button" onClick={() => void refresh()} disabled={busy}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1" /></svg>
            {refreshing ? 'Refreshing…' : 'Refresh balances & history'}
          </button>
        </div>
        <div className="accounts" aria-busy={refreshing}>
          {(bank?.accounts ?? [
            { id: 'checking', name: 'Checking', currency: 'USD', balance: null },
            { id: 'savings', name: 'Savings', currency: 'USD', balance: null },
          ]).map((account) => (
            <article key={account.id} className={`account-card ${account.id}`} aria-label={`${account.name} account`}>
              <div className="account-top">
                <h3>{account.name}</h3>
                <span><span className="account-number" aria-hidden="true">{account.id === 'checking' ? '01' : '02'} / </span>USD</span>
              </div>
              <p className="balance" data-testid={`${account.id}-balance`}>
                {account.balance === null ? '—' : formatMoney(account.balance)}
              </p>
              <div className="account-bottom">
                <p className="account-caption">Available balance</p>
                <span className="account-symbol" aria-hidden="true">{account.id === 'checking' ? 'C' : 'S'}</span>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="workspace">
        <section className="panel operation-panel" aria-labelledby="operation-heading">
          <p className="eyebrow"><span aria-hidden="true">02 /</span> THE CASH DESK</p>
          <h2 id="operation-heading">Make a move.</h2>
          <form onSubmit={(event) => void submit(event)} noValidate aria-busy={pending}>
            <fieldset disabled={busy || !bank || mustRefresh}>
              <legend className="sr-only">Banking operation</legend>
              <div className="operation-switch" aria-label="Operation">
                {(Object.keys(operationLabels) as Operation[]).map((value) => (
                  <button key={value} type="button" aria-pressed={operation === value}
                    onClick={() => { setOperation(value); setError(null); setSuccess(null); }}>
                    <OperationIcon operation={value} />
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
          <p className="demo-note"><strong>A note about this demo</strong>Restarting the API resets both accounts and transaction history.</p>
        </section>

        <section className="panel history-panel" aria-labelledby="history-heading">
          <div className="section-heading history-heading">
            <div><p className="eyebrow"><span aria-hidden="true">03 /</span> THE PAPER TRAIL</p><h2 id="history-heading">Recent activity</h2></div>
            <span className="count-badge" aria-label={`${bank?.transactions.length ?? 0} transactions`}>{bank?.transactions.length ?? 0}</span>
          </div>
          <p className="history-caption">Newest first · Times shown in your local timezone</p>
          <div className="ledger-heading" aria-hidden="true"><span>TRANSACTION / DETAILS</span><span>AMOUNT</span></div>
          {!bank ? <p className="empty-state">{refreshing ? 'Loading your activity…' : 'Refresh to load your activity.'}</p>
            : bank.transactions.length === 0 ? <div className="empty-state">
              <span className="empty-icon" aria-hidden="true"><svg viewBox="0 0 64 72" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 4h40v62l-5-4-5 4-5-4-5 4-5-4-5 4-5-4-5 4V4Z" /><path d="M22 20h20M22 29h20M22 38h8M36 38h6M22 48h20" /></svg></span><h3>A fresh start.</h3>
              <p>Your deposits, withdrawals, and transfers will appear here.</p>
            </div> : <ol className="transaction-list" aria-label="Transaction history">
              {bank.transactions.map((transaction) => (
                <li key={transaction.id} className="transaction" data-testid="transaction">
                  <span className={`transaction-icon ${transaction.type}`} aria-hidden="true">
                    <OperationIcon operation={transaction.type} />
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
      <footer><span>EVERYDAY / ATM</span><p>Two accounts. Every move accounted for.</p><span>END OF STATEMENT <span aria-hidden="true">↗</span></span></footer>
    </main>
  );
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : 'Something went wrong. Please try again.';
}
