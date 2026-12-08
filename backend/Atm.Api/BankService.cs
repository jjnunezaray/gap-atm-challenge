using System.Globalization;
using System.Text.RegularExpressions;

namespace Atm.Api;

public sealed class BankService
{
    public const decimal MaximumBalance = 999_999_999.99m;
    private readonly Lock _gate = new();
    private BankState _state = new(0m, 0m, []);

    public BankSnapshot GetState()
    {
        lock (_gate)
        {
            return CreateSnapshot(_state);
        }
    }

    public BankSnapshot Deposit(string? accountId, string? amount) =>
        Execute("deposit", null, accountId, amount);

    public BankSnapshot Withdraw(string? accountId, string? amount) =>
        Execute("withdrawal", accountId, null, amount);

    public BankSnapshot Transfer(string? fromAccountId, string? toAccountId, string? amount) =>
        Execute("transfer", fromAccountId, toAccountId, amount);

    private BankSnapshot Execute(string type, string? fromAccountId, string? toAccountId, string? rawAmount)
    {
        var amount = ParseAmount(rawAmount);

        lock (_gate)
        {
            if (type != "deposit") ValidateAccount(fromAccountId);
            if (type != "withdrawal") ValidateAccount(toAccountId);

            if (type == "transfer" && fromAccountId == toAccountId)
                throw new BankRuleException(BankError.SameAccount, "Choose two different accounts.");

            var checking = _state.Checking;
            var savings = _state.Savings;

            if (fromAccountId is not null)
            {
                var balance = fromAccountId == "checking" ? checking : savings;
                if (balance < amount)
                    throw new BankRuleException(BankError.InsufficientFunds, "The source account has insufficient funds.");

                if (fromAccountId == "checking") checking -= amount;
                else savings -= amount;
            }

            if (toAccountId is not null)
            {
                var balance = toAccountId == "checking" ? checking : savings;
                if (balance + amount > MaximumBalance)
                    throw new BankRuleException(BankError.BalanceLimitExceeded, "The destination account would exceed the balance limit of 999999999.99 USD.");

                if (toAccountId == "checking") checking += amount;
                else savings += amount;
            }

            var transaction = new BankTransaction(
                Guid.NewGuid(),
                _state.Transactions.LongLength + 1,
                type,
                amount,
                fromAccountId,
                toAccountId,
                DateTimeOffset.UtcNow);

            // Prepare both balances, the ledger, and the response before publishing anything.
            // A rejected operation or an exception during preparation leaves the old state intact.
            var nextState = new BankState(checking, savings, [.. _state.Transactions, transaction]);
            var snapshot = CreateSnapshot(nextState);
            _state = nextState;
            return snapshot;
        }
    }

    private static decimal ParseAmount(string? amount)
    {
        if (amount is null || amount.Length > 12 ||
            !Regex.IsMatch(amount, @"\A[0-9]{1,9}(\.[0-9]{1,2})?\z", RegexOptions.CultureInvariant) ||
            !decimal.TryParse(amount, NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var value) ||
            value <= 0m)
        {
            throw new BankRuleException(
                BankError.InvalidAmount,
                "Enter an amount from 0.01 to 999999999.99 with at most two decimal places. Use a decimal point and no separators.");
        }

        return value;
    }

    private static void ValidateAccount(string? accountId)
    {
        if (accountId is not ("checking" or "savings"))
            throw new BankRuleException(BankError.AccountNotFound, "The account does not exist. Use checking or savings.");
    }

    private static string Format(decimal amount) => amount.ToString("0.00", CultureInfo.InvariantCulture);

    private static BankSnapshot CreateSnapshot(BankState state) => new(
        state.Transactions.LongLength,
        new AccountSnapshot[]
        {
            new("checking", "Checking", "USD", Format(state.Checking)),
            new("savings", "Savings", "USD", Format(state.Savings))
        },
        state.Transactions.Reverse().Select(transaction => new TransactionSnapshot(
            transaction.Id,
            transaction.Sequence,
            transaction.Type,
            Format(transaction.Amount),
            transaction.FromAccountId,
            transaction.ToAccountId,
            transaction.CreatedAtUtc)).ToArray());

    private sealed record BankState(decimal Checking, decimal Savings, BankTransaction[] Transactions);

    private sealed record BankTransaction(
        Guid Id,
        long Sequence,
        string Type,
        decimal Amount,
        string? FromAccountId,
        string? ToAccountId,
        DateTimeOffset CreatedAtUtc);
}
