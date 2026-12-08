namespace Atm.Api;

public sealed record AccountSnapshot(string Id, string Name, string Currency, string Balance);

public sealed record TransactionSnapshot(
    Guid Id,
    long Sequence,
    string Type,
    string Amount,
    string? FromAccountId,
    string? ToAccountId,
    DateTimeOffset CreatedAtUtc);

public sealed record BankSnapshot(
    long Version,
    IReadOnlyList<AccountSnapshot> Accounts,
    IReadOnlyList<TransactionSnapshot> Transactions);

public sealed record AccountOperationRequest(string? AccountId, string? Amount);

public sealed record TransferRequest(string? FromAccountId, string? ToAccountId, string? Amount);

public enum BankError
{
    InvalidAmount,
    AccountNotFound,
    SameAccount,
    InsufficientFunds,
    BalanceLimitExceeded
}

public sealed class BankRuleException(BankError error, string message) : Exception(message)
{
    public BankError Error { get; } = error;
}
