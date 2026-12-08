using Atm.Api;
using Microsoft.AspNetCore.Routing;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddSingleton<BankService>();
builder.Services.AddProblemDetails();
builder.Services.AddExceptionHandler<ApiExceptionHandler>();
builder.Services.Configure<RouteHandlerOptions>(options => options.ThrowOnBadRequest = true);

var app = builder.Build();
app.UseExceptionHandler();
app.UseStatusCodePages();
app.Use(async (context, next) =>
{
    context.Response.Headers.CacheControl = "no-store";
    await next(context);
});

app.MapGet("/api/state", (BankService bank) => Results.Ok(bank.GetState()));

app.MapPost("/api/deposits", (AccountOperationRequest request, BankService bank) =>
    Results.Ok(bank.Deposit(request.AccountId, request.Amount)));

app.MapPost("/api/withdrawals", (AccountOperationRequest request, BankService bank) =>
    Results.Ok(bank.Withdraw(request.AccountId, request.Amount)));

app.MapPost("/api/transfers", (TransferRequest request, BankService bank) =>
    Results.Ok(bank.Transfer(request.FromAccountId, request.ToAccountId, request.Amount)));

app.Run();

// Exposes the entry point to WebApplicationFactory integration tests.
public partial class Program { }
