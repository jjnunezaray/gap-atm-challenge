import type { AccountId, BankState } from './types.ts';

export class ApiError extends Error {
  readonly outcomeUnknown: boolean;

  constructor(message: string, outcomeUnknown = false) {
    super(message);
    this.name = 'ApiError';
    this.outcomeUnknown = outcomeUnknown;
  }
}

async function request(path: string, body?: object): Promise<BankState> {
  const isMutation = body !== undefined;
  let response: Response;

  try {
    response = await fetch(path, {
      method: isMutation ? 'POST' : 'GET',
      cache: 'no-store',
      ...(isMutation ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(
      isMutation
        ? 'We could not confirm this operation. Refresh balances and history before trying again.'
        : 'Unable to load your accounts. Check that the API is running and try again.',
      isMutation,
    );
  }

  if (!response.ok) {
    let detail = 'The request could not be completed. Please try again.';
    try {
      const problem: { detail?: unknown } = await response.json();
      if (typeof problem.detail === 'string') detail = problem.detail;
    } catch {
      // An error response from a proxy may not contain JSON.
    }

    const outcomeUnknown = isMutation && response.status >= 500;
    if (outcomeUnknown) detail += ' Refresh balances and history before trying again.';
    throw new ApiError(detail, outcomeUnknown);
  }

  try {
    return (await response.json()) as BankState;
  } catch {
    throw new ApiError('Unable to read the server response. Refresh balances and history.', isMutation);
  }
}

export const api = {
  getState: () => request('/api/state'),
  deposit: (accountId: AccountId, amount: string) => request('/api/deposits', { accountId, amount }),
  withdraw: (accountId: AccountId, amount: string) => request('/api/withdrawals', { accountId, amount }),
  transfer: (fromAccountId: AccountId, toAccountId: AccountId, amount: string) =>
    request('/api/transfers', { fromAccountId, toAccountId, amount }),
};
