using System.Net;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using TaskManagement.Api.Infrastructure;

namespace TaskManagement.Api.Tests;

public class HubAuthenticationTests
{
    private static MessageReceivedContext CreateContext(string path, string query)
    {
        var http = new DefaultHttpContext();
        http.Request.Path = path;
        http.Request.QueryString = new QueryString(query);

        var scheme = new AuthenticationScheme(
            JwtBearerDefaults.AuthenticationScheme, null, typeof(JwtBearerHandler));

        return new MessageReceivedContext(http, scheme, new JwtBearerOptions());
    }

    [Theory]
    [InlineData("/hubs/tasks")]
    [InlineData("/hubs/tasks/negotiate")]
    public async Task ReadTokenFromQuery_AcceptsTheTokenOnTheHubPath(string path)
    {
        var context = CreateContext(path, "?access_token=abc");

        await HubAuthentication.ReadTokenFromQuery(context);

        Assert.Equal("abc", context.Token);
    }

    [Fact]
    public async Task ReadTokenFromQuery_IgnoresTheTokenOnOtherPaths()
    {
        var context = CreateContext("/api/tasks", "?access_token=abc");

        await HubAuthentication.ReadTokenFromQuery(context);

        Assert.Null(context.Token);
    }

    [Fact]
    public async Task ReadTokenFromQuery_DoesNothingWithoutAToken()
    {
        var context = CreateContext("/hubs/tasks", "");

        await HubAuthentication.ReadTokenFromQuery(context);

        Assert.Null(context.Token);
    }

    [Fact]
    public async Task ReadTokenFromQuery_RejectsAMissingContext()
    {
        await Assert.ThrowsAsync<ArgumentNullException>(
            () => HubAuthentication.ReadTokenFromQuery(null!));
    }
}

public class ForwardedHeadersSetupTests
{
    [Fact]
    public void AddKnownProxies_AddsValidAddressesAndIgnoresTheRest()
    {
        var options = new ForwardedHeadersOptions();
        var before = options.KnownProxies.Count;

        ForwardedHeadersSetup.AddKnownProxies(options, ["10.0.0.1", "not-an-ip"]);

        Assert.Equal(before + 1, options.KnownProxies.Count);
        Assert.Contains(IPAddress.Parse("10.0.0.1"), options.KnownProxies);
    }

    [Fact]
    public void AddKnownProxies_RejectsMissingArguments()
    {
        Assert.Throws<ArgumentNullException>(
            () => ForwardedHeadersSetup.AddKnownProxies(null!, ["10.0.0.1"]));

        Assert.Throws<ArgumentNullException>(
            () => ForwardedHeadersSetup.AddKnownProxies(new ForwardedHeadersOptions(), null!));
    }
}