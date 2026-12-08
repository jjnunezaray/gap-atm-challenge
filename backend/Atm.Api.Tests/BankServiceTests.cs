using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;

namespace Atm.Api.Tests;

public sealed class BankServiceTests
{
    [Fact]
    public void StartsWithTwoEmptyAccountsAndAnEmptyLedger()
    {
        var state = new BankService().GetState();

        Assert.Equal(0, state.Version);
        Assert.Equal(["checking", "savings"], state.Accounts.Select(account => account.Id).ToArray());
        Assert.All(state.Accounts, account =>
        {
            Assert.Equal("USD", account.Currency);
            Assert.Equal("0.00", account.Balance);
        });
        Assert.Empty(state.Transactions);
    }

    [Fact]
    public void DepositWithdrawalAndTransferProduceTheExpectedBalancesAndLedger()
    {
        var bank = new BankService();
        bank.Deposit("checking", "100.00");
        bank.Withdraw("checking", "25");
        var state = bank.Transfer("checking", "savings", "30.00");

        Assert.Equal("45.00", Balance(state, "checking"));
        Assert.Equal("30.00", Balance(state, "savings"));
        Assert.Equal(3, state.Version);
        Assert.Equal(["transfer", "withdrawal", "deposit"], state.Transactions.Select(item => item.Type).ToArray());
        Assert.Equal([3L, 2L, 1L], state.Transactions.Select(item => item.Sequence).ToArray());
        Assert.Equal(3, state.Transactions.Select(item => item.Id).Distinct().Count());
        var transfer = state.Transactions[0];
        Assert.Equal("checking", transfer.FromAccountId);
        Assert.Equal("savings", transfer.ToAccountId);
        Assert.Equal("30.00", transfer.Amount);
        Assert.Equal(TimeSpan.Zero, transfer.CreatedAtUtc.Offset);
    }

    [Fact]
    public void DecimalAmountsAreAddedExactly()
    {
        var bank = new BankService();
        bank.Deposit("checking", "0.10");
        bank.Deposit("checking", "0.20");

        Assert.Equal("0.30", Balance(bank.GetState(), "checking"));
    }

    [Fact]
    public void TheFullBalanceCanBeWithdrawn()
    {
        var bank = new BankService();
        bank.Deposit("savings", "0.01");

        Assert.Equal("0.00", Balance(bank.Withdraw("savings", "0.01"), "savings"));
    }

    [Fact]
    public void TheFullBalanceCanBeTransferred()
    {
        var bank = new BankService();
        bank.Deposit("checking", "10.01");
        var state = bank.Transfer("checking", "savings", "10.01");

        Assert.Equal("0.00", Balance(state, "checking"));
        Assert.Equal("10.01", Balance(state, "savings"));
        Assert.Equal(2, state.Transactions.Count);
    }

    [Fact]
    public void TheLedgerReconstructsBothBalancesAfterOperationsInBothDirections()
    {
        var bank = new BankService();
        bank.Deposit("checking", "200.15");
        bank.Deposit("savings", "10.00");
        bank.Withdraw("savings", "0.10");
        bank.Transfer("checking", "savings", "40.05");
        bank.Transfer("savings", "checking", "5.01");
        bank.Withdraw("checking", "0.01");
        var state = bank.GetState();
        var reconstructed = new Dictionary<string, decimal> { ["checking"] = 0m, ["savings"] = 0m };

        foreach (var transaction in state.Transactions.Reverse())
        {
            var amount = decimal.Parse(transaction.Amount, CultureInfo.InvariantCulture);
            if (transaction.FromAccountId is not null) reconstructed[transaction.FromAccountId] -= amount;
            if (transaction.ToAccountId is not null) reconstructed[transaction.ToAccountId] += amount;
        }

        Assert.All(state.Accounts, account =>
            Assert.Equal(reconstructed[account.Id], decimal.Parse(account.Balance, CultureInfo.InvariantCulture)));
        Assert.Equal(6, state.Transactions.Count);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("0")]
    [InlineData("-1")]
    [InlineData("1.001")]
    [InlineData("1.000")]
    [InlineData("1,00")]
    [InlineData("1,000.00")]
    [InlineData("1e2")]
    [InlineData(" 1.00 ")]
    [InlineData("NaN")]
    [InlineData("1000000000")]
    [InlineData("1\n")]
    public void InvalidAmountsAreRejectedWithoutChangingAnyState(string? amount)
    {
        var bank = new BankService();
        bank.Deposit("checking", "100");
        Action[] operations =
        [
            () => bank.Deposit("checking", amount),
            () => bank.Withdraw("checking", amount),
            () => bank.Transfer("checking", "savings", amount)
        ];

        foreach (var operation in operations)
            AssertRejectedWithoutChanges(bank, operation, BankError.InvalidAmount);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("unknown")]
    [InlineData("Checking")]
    public void InvalidAccountsAreRejectedForEveryOperation(string? accountId)
    {
        var bank = new BankService();
        bank.Deposit("checking", "100");
        Action[] operations =
        [
            () => bank.Deposit(accountId, "1"),
            () => bank.Withdraw(accountId, "1"),
            () => bank.Transfer(accountId, "savings", "1"),
            () => bank.Transfer("checking", accountId, "1")
        ];

        foreach (var operation in operations)
            AssertRejectedWithoutChanges(bank, operation, BankError.AccountNotFound);
    }

    [Fact]
    public void TransfersToTheSameAccountAreRejected()
    {
        var bank = new BankService();
        bank.Deposit("checking", "100");

        AssertRejectedWithoutChanges(bank,
            () => bank.Transfer("checking", "checking", "1"), BankError.SameAccount);
    }

    [Fact]
    public void InsufficientFundsDoNotChangeBalancesOrHistory()
    {
        var bank = new BankService();
        bank.Deposit("checking", "100");

        AssertRejectedWithoutChanges(bank,
            () => bank.Withdraw("checking", "100.01"), BankError.InsufficientFunds);
        AssertRejectedWithoutChanges(bank,
            () => bank.Transfer("checking", "savings", "100.01"), BankError.InsufficientFunds);
    }

    [Fact]
    public void DestinationLimitFailureDoesNotDebitTheSource()
    {
        var bank = new BankService();
        bank.Deposit("checking", "10");
        bank.Deposit("savings", "999999999.99");

        AssertRejectedWithoutChanges(bank,
            () => bank.Transfer("checking", "savings", "0.01"), BankError.BalanceLimitExceeded);
        AssertRejectedWithoutChanges(bank,
            () => bank.Deposit("savings", "0.01"), BankError.BalanceLimitExceeded);
    }

    [Fact]
    public void ReturnedSnapshotsCannotMutateStoredBalancesOrHistory()
    {
        var bank = new BankService();
        var state = bank.Deposit("checking", "10");
        ((AccountSnapshot[])state.Accounts)[0] = new("checking", "Changed", "USD", "999.00");
        ((TransactionSnapshot[])state.Transactions)[0] = state.Transactions[0] with { Amount = "999.00" };

        Assert.Equal("10.00", Balance(bank.GetState(), "checking"));
        Assert.Equal("10.00", bank.GetState().Transactions[0].Amount);
    }

    [Fact]
    public void ConcurrentWithdrawalsCannotSpendTheSameFundsTwice()
    {
        var bank = new BankService();
        bank.Deposit("checking", "50");
        var failures = new ConcurrentBag<BankError>();

        Parallel.For(0, 100, _ =>
        {
            try { bank.Withdraw("checking", "1"); }
            catch (BankRuleException error) { failures.Add(error.Error); }
        });

        Assert.Equal("0.00", Balance(bank.GetState(), "checking"));
        Assert.Equal(50, failures.Count);
        Assert.All(failures, error => Assert.Equal(BankError.InsufficientFunds, error));
        Assert.Equal(51, bank.GetState().Transactions.Count);
    }

    [Fact]
    public void ConcurrentTransfersAndReadsKeepTheTotalAndHistoryConsistent()
    {
        var bank = new BankService();
        bank.Deposit("checking", "1000");
        bank.Deposit("savings", "1000");
        var snapshots = new ConcurrentBag<BankSnapshot>();

        Parallel.For(0, 200, index =>
        {
            snapshots.Add(index % 2 == 0
                ? bank.Transfer("checking", "savings", "1")
                : bank.Transfer("savings", "checking", "1"));
            snapshots.Add(bank.GetState());
        });

        Assert.All(snapshots, state =>
        {
            Assert.Equal(2000m, state.Accounts.Sum(account => decimal.Parse(account.Balance, CultureInfo.InvariantCulture)));
            Assert.Equal(state.Version, state.Transactions.Count);
            Assert.Equal(state.Version, state.Transactions[0].Sequence);
        });
        Assert.Equal("1000.00", Balance(bank.GetState(), "checking"));
        Assert.Equal("1000.00", Balance(bank.GetState(), "savings"));
        Assert.Equal(202, bank.GetState().Transactions.Count);
    }

    private static string Balance(BankSnapshot state, string accountId) =>
        state.Accounts.Single(account => account.Id == accountId).Balance;

    private static void AssertRejectedWithoutChanges(BankService bank, Action operation, BankError expectedError)
    {
        var before = JsonSerializer.Serialize(bank.GetState());
        var error = Assert.Throws<BankRuleException>(operation);

        Assert.Equal(expectedError, error.Error);
        Assert.Equal(before, JsonSerializer.Serialize(bank.GetState()));
    }
}
