using Microsoft.AspNetCore.Authentication.JwtBearer;

namespace TaskManagement.Api.Infrastructure;

public static class HubAuthentication
{
    public const string HubPath = "/hubs/tasks";

    // A browser cannot send an Authorization header on a WebSocket, so SignalR sends the
    // token in the query string. Accept it for the hub path only.
    public static Task ReadTokenFromQuery(MessageReceivedContext context)
    {
        ArgumentNullException.ThrowIfNull(context);

        var accessToken = context.Request.Query["access_token"];

        if (!string.IsNullOrEmpty(accessToken) && context.Request.Path.StartsWithSegments(HubPath))
        {
            context.Token = accessToken;
        }

        return Task.CompletedTask;
    }
}