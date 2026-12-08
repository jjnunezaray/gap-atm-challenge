using Microsoft.AspNetCore.Diagnostics;

namespace Atm.Api;

public sealed class ApiExceptionHandler(ILogger<ApiExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(
        HttpContext context,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var (status, title, detail, code) = exception switch
        {
            BankRuleException { Error: BankError.AccountNotFound } error =>
                (404, "Account not found", error.Message, "account_not_found"),
            BankRuleException { Error: BankError.InsufficientFunds } error =>
                (409, "Insufficient funds", error.Message, "insufficient_funds"),
            BankRuleException { Error: BankError.BalanceLimitExceeded } error =>
                (409, "Balance limit exceeded", error.Message, "balance_limit_exceeded"),
            BankRuleException { Error: BankError.SameAccount } error =>
                (400, "Invalid transfer", error.Message, "same_account"),
            BankRuleException error =>
                (400, "Invalid amount", error.Message, "invalid_amount"),
            BadHttpRequestException =>
                (400, "Invalid request", "Send a valid JSON request with amounts represented as strings.", "invalid_request"),
            _ =>
                (500, "Unexpected error", "The request could not be completed.", "unexpected_error")
        };

        if (status == 500)
            logger.LogError(exception, "An unexpected error occurred while processing {Path}.", context.Request.Path);

        await Results.Problem(
            statusCode: status,
            title: title,
            detail: detail,
            extensions: new Dictionary<string, object?> { ["code"] = code })
            .ExecuteAsync(context);

        return true;
    }
}
