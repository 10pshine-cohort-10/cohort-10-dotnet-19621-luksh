using System.Net;
using Microsoft.AspNetCore.Builder;

namespace TaskManagement.Api.Infrastructure;

public static class ForwardedHeadersSetup
{
    public static void AddKnownProxies(ForwardedHeadersOptions options, IEnumerable<string> proxies)
    {
        ArgumentNullException.ThrowIfNull(options);
        ArgumentNullException.ThrowIfNull(proxies);

        foreach (var proxy in proxies)
        {
            if (IPAddress.TryParse(proxy, out var address))
            {
                options.KnownProxies.Add(address);
            }
        }
    }
}