using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Atm.Api.Tests;

public sealed class AtmApiFactory : WebApplicationFactory<Program>
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        // Test binaries live in backend/Atm.Api.Tests/bin/<configuration>/net10.0.
        var apiDirectory = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "../../../../Atm.Api"));
        builder.UseContentRoot(apiDirectory);
    }
}
