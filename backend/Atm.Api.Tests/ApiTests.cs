using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;

namespace Atm.Api.Tests;

public sealed class ApiTests
{
    [Fact]
    public async Task HttpWorkflowReturnsUpdatedBalancesAndOneRecordPerOperation()
    {
        await using var factory = new AtmApiFactory();
        using var client = factory.CreateClient();

        var initial = await client.GetFromJsonAsync<BankSnapshot>("/api/state");
        Assert.NotNull(initial);
        Assert.Equal(0, initial.Version);

        using var deposit = await client.PostAsJsonAsync("/api/deposits", new { accountId = "checking", amount = "100.00" });
        using var withdrawal = await client.PostAsJsonAsync("/api/withdrawals", new { accountId = "checking", amount = "25.00" });
        using var transfer = await client.PostAsJsonAsync("/api/transfers", new
        {
            fromAccountId = "checking", toAccountId = "savings", amount = "30.00"
        });

        Assert.Equal(HttpStatusCode.OK, deposit.StatusCode);
        Assert.Equal(HttpStatusCode.OK, withdrawal.StatusCode);
        Assert.Equal(HttpStatusCode.OK, transfer.StatusCode);
        var state = await transfer.Content.ReadFromJsonAsync<BankSnapshot>();
        Assert.NotNull(state);
        Assert.Equal("45.00", state.Accounts[0].Balance);
        Assert.Equal("30.00", state.Accounts[1].Balance);
        Assert.Equal(3, state.Transactions.Count);
        Assert.True(transfer.Headers.CacheControl?.NoStore);
    }

    [Theory]
    [InlineData("/api/deposits", "{\"accountId\":\"checking\",\"amount\":\"0\"}", 400, "invalid_amount")]
    [InlineData("/api/deposits", "{\"accountId\":\"missing\",\"amount\":\"1\"}", 404, "account_not_found")]
    [InlineData("/api/withdrawals", "{\"accountId\":\"checking\",\"amount\":\"1\"}", 409, "insufficient_funds")]
    [InlineData("/api/transfers", "{\"fromAccountId\":\"checking\",\"toAccountId\":\"checking\",\"amount\":\"1\"}", 400, "same_account")]
    [InlineData("/api/transfers", "{\"fromAccountId\":\"checking\",\"toAccountId\":\"missing\",\"amount\":\"1\"}", 404, "account_not_found")]
    [InlineData("/api/deposits", "{\"accountId\":\"checking\",\"amount\":1.50}", 400, "invalid_request")]
    [InlineData("/api/deposits", "{", 400, "invalid_request")]
    public async Task ErrorsUseProblemDetailsAndDoNotChangeState(string path, string json, int status, string code)
    {
        await using var factory = new AtmApiFactory();
        using var client = factory.CreateClient();
        var before = await client.GetStringAsync("/api/state");
        using var response = await client.PostAsync(path, new StringContent(json, Encoding.UTF8, "application/json"));

        Assert.Equal(status, (int)response.StatusCode);
        Assert.Equal("application/problem+json", response.Content.Headers.ContentType?.MediaType);
        using var problem = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        Assert.Equal(status, problem.RootElement.GetProperty("status").GetInt32());
        Assert.Equal(code, problem.RootElement.GetProperty("code").GetString());
        Assert.False(string.IsNullOrWhiteSpace(problem.RootElement.GetProperty("detail").GetString()));
        Assert.Equal(before, await client.GetStringAsync("/api/state"));
    }
}
