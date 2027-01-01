using System.Security.Claims;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.SignalR;
using Microsoft.Extensions.Logging.Abstractions;
using TaskManagement.Api.Hubs;
using TaskManagement.Api.Services;

namespace TaskManagement.Api.Tests;

public class TasksHubTests
{
    private sealed class FakeProxy : IClientProxy
    {
        public List<(string Method, object?[] Args)> Calls { get; } = [];

        public Task SendCoreAsync(string method, object?[] args, CancellationToken cancellationToken = default)
        {
            Calls.Add((method, args));
            return Task.CompletedTask;
        }
    }

    private sealed class ThrowingProxy : IClientProxy
    {
        public Task SendCoreAsync(string method, object?[] args, CancellationToken cancellationToken = default) =>
            throw new InvalidOperationException("The connection is gone.");
    }

    private sealed class FakeClients : IHubClients
    {
        public FakeProxy Proxy { get; } = new();
        public bool Throw { get; set; }
        public IReadOnlyList<string>? LastGroups { get; private set; }

        public IClientProxy All => Proxy;
        public IClientProxy AllExcept(IReadOnlyList<string> excludedConnectionIds) => Proxy;
        public IClientProxy Client(string connectionId) => Proxy;
        public IClientProxy Clients(IReadOnlyList<string> connectionIds) => Proxy;
        public IClientProxy Group(string groupName) => Proxy;
        public IClientProxy GroupExcept(string groupName, IReadOnlyList<string> excludedConnectionIds) => Proxy;
        public IClientProxy User(string userId) => Proxy;
        public IClientProxy Users(IReadOnlyList<string> userIds) => Proxy;

        public IClientProxy Groups(IReadOnlyList<string> groupNames)
        {
            LastGroups = groupNames;
            return Throw ? new ThrowingProxy() : Proxy;
        }
    }

    private sealed class FakeGroups : IGroupManager
    {
        public List<string> Joined { get; } = [];

        public Task AddToGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default)
        {
            Joined.Add(groupName);
            return Task.CompletedTask;
        }

        public Task RemoveFromGroupAsync(string connectionId, string groupName, CancellationToken cancellationToken = default) =>
            Task.CompletedTask;
    }

    private sealed class FakeHubContext : IHubContext<TasksHub>
    {
        public FakeHubContext(FakeClients clients)
        {
            Clients = clients;
        }

        public IHubClients Clients { get; }
        public IGroupManager Groups { get; } = new FakeGroups();
    }

    private sealed class FakeCallerContext : HubCallerContext
    {
        private readonly ClaimsPrincipal? _user;

        public FakeCallerContext(ClaimsPrincipal? user)
        {
            _user = user;
        }

        public override string ConnectionId => "connection-1";
        public override string? UserIdentifier => null;
        public override ClaimsPrincipal? User => _user;
        public override IDictionary<object, object?> Items { get; } = new Dictionary<object, object?>();
        public override IFeatureCollection Features { get; } = new FeatureCollection();
        public override CancellationToken ConnectionAborted => CancellationToken.None;

        public override void Abort()
        {
        }
    }

    private static ClaimsPrincipal PrincipalFor(string? userId, string? role)
    {
        var claims = new List<Claim>();

        if (userId is not null)
        {
            claims.Add(new Claim(ClaimTypes.NameIdentifier, userId));
        }

        if (role is not null)
        {
            claims.Add(new Claim(ClaimTypes.Role, role));
        }

        return new ClaimsPrincipal(new ClaimsIdentity(claims, "test"));
    }

    private static async Task<List<string>> ConnectAsync(ClaimsPrincipal? user)
    {
        var groups = new FakeGroups();
        using var hub = new TasksHub
        {
            Context = new FakeCallerContext(user),
            Groups = groups
        };

        await hub.OnConnectedAsync();

        return groups.Joined;
    }

    [Fact]
    public async Task OnConnected_PutsTheUserInTheirOwnGroup()
    {
        var joined = await ConnectAsync(PrincipalFor("7", "User"));

            Assert.Equal("user-7", Assert.Single(joined));
    }

    [Fact]
    public async Task OnConnected_PutsAnAdminInTheAdminsGroupToo()
    {
        var joined = await ConnectAsync(PrincipalFor("1", "Admin"));

        Assert.Contains("user-1", joined);
        Assert.Contains("admins", joined);
    }

    [Fact]
    public async Task OnConnected_WithoutAUserId_JoinsNoUserGroup()
    {
        var joined = await ConnectAsync(PrincipalFor(null, "User"));

        Assert.Empty(joined);
    }

    [Fact]
    public async Task OnConnected_WithoutAUser_JoinsNothing()
    {
        var joined = await ConnectAsync(null);

        Assert.Empty(joined);
    }

    [Fact]
    public async Task Notifier_SendsToTheAssigneesAndAdminsOnce()
    {
        var clients = new FakeClients();
        var notifier = new SignalRTaskNotifier(new FakeHubContext(clients), NullLogger<SignalRTaskNotifier>.Instance);

        await notifier.TaskChangedAsync(TaskChangeKind.Updated, 5, [3, 4, 3, null]);

        var groups = clients.LastGroups!;
        Assert.Equal(3, groups.Count);
        Assert.Contains("admins", groups);
        Assert.Contains("user-3", groups);
        Assert.Contains("user-4", groups);

        var call = Assert.Single(clients.Proxy.Calls);
        Assert.Equal("TaskChanged", call.Method);
        Assert.Equal(new TaskChangedMessage("Updated", 5), call.Args[0]);
    }

    [Fact]
    public async Task Notifier_SendsToAdminsWhenThereIsNoAssignee()
    {
        var clients = new FakeClients();
        var notifier = new SignalRTaskNotifier(new FakeHubContext(clients), NullLogger<SignalRTaskNotifier>.Instance);

        await notifier.TaskChangedAsync(TaskChangeKind.Deleted, 9, [null]);

        Assert.Equal("admins", Assert.Single(clients.LastGroups!));
    }

    [Fact]
    public async Task Notifier_DoesNotFailWhenSendingFails()
    {
        var clients = new FakeClients { Throw = true };
        var notifier = new SignalRTaskNotifier(new FakeHubContext(clients), NullLogger<SignalRTaskNotifier>.Instance);

        var exception = await Record.ExceptionAsync(
            () => notifier.TaskChangedAsync(TaskChangeKind.Created, 1, [1]));

        Assert.Null(exception);
    }
}