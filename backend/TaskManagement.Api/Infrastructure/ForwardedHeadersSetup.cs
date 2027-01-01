using System.Net;
using Microsoft.AspNetCore.HttpOverrides;

namespace TaskManagement.Api.Infrastructure;

public static class ForwardedHeadersSetup
{
    public static void AddKnownProxies(ForwardedHeadersOptions options, IEnumerable<string> proxies)
    {
        foreach (var proxy in proxies)
        {
            if (IPAddress.TryParse(proxy, out var address))
            {
                options.KnownProxies.Add(address);
            }
        }
    }
}