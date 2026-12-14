using System.Buffers.Binary;
using System.Net.WebSockets;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Models;

namespace Server.Services;

public class CollabHub
{
    private const byte MsgUpdate = 0;
    private const byte MsgAwareness = 1;
    private const byte MsgSynced = 4;
    private const byte MsgSeed = 6;
    private const byte MsgSnapshot = 7;
    private const byte MsgPeer = 9;
    private const byte MsgRole = 10;
    private const int MaxMessageSize = 8 * 1024 * 1024;

    private readonly IServiceScopeFactory _scopeFactory;
    private readonly ILogger<CollabHub> _logger;
    private readonly object _gate = new();
    private readonly Dictionary<int, Room> _rooms = new();

    public CollabHub(IServiceScopeFactory scopeFactory, ILogger<CollabHub> logger)
    {
        _scopeFactory = scopeFactory;
        _logger = logger;
    }

    private sealed class Client
    {
        public required WebSocket Socket { get; init; }
        public required int UserId { get; init; }
        public required DocumentRole Role { get; init; }
        public SemaphoreSlim SendLock { get; } = new(1, 1);
        public Dictionary<ulong, ulong> AwarenessClocks { get; } = new();
        public bool CanEdit => Role >= DocumentRole.Editor;
        public bool Closing { get; set; }
    }

    private sealed class Room
    {
        public List<Client> Clients { get; } = new();
        public SemaphoreSlim DbLock { get; } = new(1, 1);
        public Client? SeedClient { get; set; }
    }

    public async Task HandleAsync(WebSocket socket, int documentId, int userId, DocumentRole role, CancellationToken ct)
    {
        var client = new Client { Socket = socket, UserId = userId, Role = role };
        Room room;
        List<Client> others;

        lock (_gate)
        {
            if (!_rooms.TryGetValue(documentId, out room!))
            {
                room = new Room();
                _rooms[documentId] = room;
            }
            others = room.Clients.ToList();
            room.Clients.Add(client);
        }

        try
        {
            await SendAsync(client, new byte[] { MsgRole, (byte)role });
            foreach (var other in others)
                await SendAsync(other, new byte[] { MsgPeer });

            await SendStoredStateAsync(room, client, documentId);
            await ReceiveLoopAsync(room, client, documentId, ct);
        }
        catch (OperationCanceledException)
        {
        }
        catch (WebSocketException)
        {
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Ошибка в соединении документа {DocumentId}", documentId);
        }
        finally
        {
            await RemoveClientAsync(room, client, documentId);
        }
    }

    public async Task DisconnectUserAsync(int documentId, int userId, int code, string reason)
    {
        List<Client> targets;
        lock (_gate)
        {
            targets = _rooms.TryGetValue(documentId, out var room)
                ? room.Clients.Where(c => c.UserId == userId).ToList()
                : new List<Client>();
        }
        foreach (var client in targets)
            await CloseAsync(client, code, reason);
    }

    public async Task CloseDocumentAsync(int documentId, int code, string reason)
    {
        List<Client> targets;
        lock (_gate)
        {
            targets = _rooms.TryGetValue(documentId, out var room) ? room.Clients.ToList() : new List<Client>();
        }
        foreach (var client in targets)
            await CloseAsync(client, code, reason);
    }

    public async Task<T> ResetDocumentAsync<T>(
        int documentId,
        Func<Task<T>> action,
        Func<T, bool> succeeded,
        int code,
        string reason)
    {
        Room? room;
        List<Client> clients;
        lock (_gate)
        {
            _rooms.TryGetValue(documentId, out room);
            clients = room?.Clients.ToList() ?? new List<Client>();
        }

        foreach (var client in clients) client.Closing = true;
        if (room != null) await room.DbLock.WaitAsync();

        try
        {
            var result = await action();

            if (succeeded(result))
            {
                List<Client> toClose;
                lock (_gate)
                {
                    toClose = room?.Clients.ToList() ?? new List<Client>();
                }
                foreach (var client in toClose) await CloseAsync(client, code, reason);
            }
            else
            {
                foreach (var client in clients) client.Closing = false;
            }

            return result;
        }
        finally
        {
            room?.DbLock.Release();
        }
    }

    private async Task SendStoredStateAsync(Room room, Client client, int documentId)
    {
        using var scope = _scopeFactory.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var rows = await db.DocumentUpdates
            .Where(u => u.DocumentId == documentId)
            .OrderBy(u => u.Id)
            .Select(u => new { u.Id, u.Data })
            .ToListAsync();

        long maxId = 0;
        foreach (var row in rows)
        {
            maxId = row.Id;
            await SendAsync(client, Prefix(MsgUpdate, row.Data));
        }

        var synced = new byte[13];
        synced[0] = MsgSynced;
        BinaryPrimitives.WriteInt32BigEndian(synced.AsSpan(1, 4), rows.Count);
        BinaryPrimitives.WriteInt64BigEndian(synced.AsSpan(5, 8), maxId);
        await SendAsync(client, synced);

        if (rows.Count == 0 && client.CanEdit)
        {
            bool seed;
            lock (_gate)
            {
                seed = room.SeedClient == null;
                if (seed) room.SeedClient = client;
            }
            if (seed) await SendAsync(client, new byte[] { MsgSeed });
        }
    }

    private async Task ReceiveLoopAsync(Room room, Client client, int documentId, CancellationToken ct)
    {
        var socket = client.Socket;
        var buffer = new byte[16 * 1024];

        while (socket.State == WebSocketState.Open && !ct.IsCancellationRequested)
        {
            using var message = new MemoryStream();
            WebSocketReceiveResult result;
            do
            {
                result = await socket.ReceiveAsync(new ArraySegment<byte>(buffer), ct);
                if (result.MessageType == WebSocketMessageType.Close) return;
                message.Write(buffer, 0, result.Count);
                if (message.Length > MaxMessageSize)
                {
                    await socket.CloseAsync(WebSocketCloseStatus.MessageTooBig, "Слишком большое сообщение", CancellationToken.None);
                    return;
                }
            } while (!result.EndOfMessage);

            if (result.MessageType != WebSocketMessageType.Binary) continue;

            var data = message.ToArray();
            if (data.Length == 0) continue;
            await HandleMessageAsync(room, client, documentId, data);
        }
    }

    private async Task HandleMessageAsync(Room room, Client sender, int documentId, byte[] data)
    {
        switch (data[0])
        {
            case MsgUpdate:
                if (!sender.CanEdit || sender.Closing || data.Length < 2) return;
                await BroadcastAsync(room, sender, data);
                await PersistUpdateAsync(room, documentId, data.AsSpan(1).ToArray());
                break;

            case MsgAwareness:
                TrackAwareness(sender, data);
                await BroadcastAsync(room, sender, data);
                break;

            case MsgSnapshot:
                if (!sender.CanEdit || sender.Closing || data.Length <= 9) return;
                await ApplySnapshotAsync(room, documentId, data);
                break;
        }
    }

    private async Task BroadcastAsync(Room room, Client sender, byte[] data)
    {
        List<Client> targets;
        lock (_gate)
        {
            targets = room.Clients.Where(c => c != sender).ToList();
        }
        if (targets.Count == 0) return;
        await Task.WhenAll(targets.Select(c => SendAsync(c, data)));
    }

    private async Task PersistUpdateAsync(Room room, int documentId, byte[] payload)
    {
        await room.DbLock.WaitAsync();
        try
        {
            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.DocumentUpdates.Add(new DocumentUpdate
            {
                DocumentId = documentId,
                Data = payload,
                CreatedAt = DateTime.UtcNow
            });
            await db.SaveChangesAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Не удалось сохранить изменение документа {DocumentId}", documentId);
        }
        finally
        {
            room.DbLock.Release();
        }
    }

    private async Task ApplySnapshotAsync(Room room, int documentId, byte[] data)
    {
        var maxId = BinaryPrimitives.ReadInt64BigEndian(data.AsSpan(1, 8));
        var state = data.AsSpan(9).ToArray();

        await room.DbLock.WaitAsync();
        try
        {
            using var scope = _scopeFactory.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await using var transaction = await db.Database.BeginTransactionAsync();
            await db.DocumentUpdates
                .Where(u => u.DocumentId == documentId && u.Id <= maxId)
                .ExecuteDeleteAsync();
            db.DocumentUpdates.Add(new DocumentUpdate
            {
                DocumentId = documentId,
                Data = state,
                CreatedAt = DateTime.UtcNow
            });
            await db.SaveChangesAsync();
            await transaction.CommitAsync();
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Не удалось сжать историю изменений документа {DocumentId}", documentId);
        }
        finally
        {
            room.DbLock.Release();
        }
    }

    private static void TrackAwareness(Client client, byte[] data)
    {
        try
        {
            var pos = 1;
            var count = Lib0.ReadVarUint(data, ref pos);
            for (ulong i = 0; i < count && i < 1000; i++)
            {
                var clientId = Lib0.ReadVarUint(data, ref pos);
                var clock = Lib0.ReadVarUint(data, ref pos);
                var length = Lib0.ReadVarUint(data, ref pos);
                pos += (int)length;
                client.AwarenessClocks[clientId] = clock;
            }
        }
        catch
        {
        }
    }

    private static byte[] BuildAwarenessRemoval(Dictionary<ulong, ulong> clocks)
    {
        using var stream = new MemoryStream();
        stream.WriteByte(MsgAwareness);
        Lib0.WriteVarUint(stream, (ulong)clocks.Count);
        var nullState = Encoding.UTF8.GetBytes("null");
        foreach (var (clientId, clock) in clocks)
        {
            Lib0.WriteVarUint(stream, clientId);
            Lib0.WriteVarUint(stream, clock + 1);
            Lib0.WriteVarUint(stream, (ulong)nullState.Length);
            stream.Write(nullState, 0, nullState.Length);
        }
        return stream.ToArray();
    }

    private async Task RemoveClientAsync(Room room, Client client, int documentId)
    {
        List<Client> remaining;
        lock (_gate)
        {
            room.Clients.Remove(client);
            if (room.SeedClient == client) room.SeedClient = null;
            remaining = room.Clients.ToList();
            if (remaining.Count == 0 && _rooms.TryGetValue(documentId, out var current) && current == room)
                _rooms.Remove(documentId);
        }

        if (remaining.Count > 0 && client.AwarenessClocks.Count > 0)
        {
            var removal = BuildAwarenessRemoval(client.AwarenessClocks);
            await Task.WhenAll(remaining.Select(c => SendAsync(c, removal)));
        }

        try
        {
            if (client.Socket.State == WebSocketState.Open || client.Socket.State == WebSocketState.CloseReceived)
                await client.Socket.CloseAsync(WebSocketCloseStatus.NormalClosure, "", CancellationToken.None);
        }
        catch
        {
        }
    }

    private static byte[] Prefix(byte type, byte[] payload)
    {
        var result = new byte[payload.Length + 1];
        result[0] = type;
        Buffer.BlockCopy(payload, 0, result, 1, payload.Length);
        return result;
    }

    private static async Task SendAsync(Client client, byte[] data)
    {
        try
        {
            await client.SendLock.WaitAsync();
            try
            {
                if (client.Socket.State == WebSocketState.Open)
                {
                    await client.Socket.SendAsync(
                        new ArraySegment<byte>(data),
                        WebSocketMessageType.Binary,
                        true,
                        CancellationToken.None);
                }
            }
            finally
            {
                client.SendLock.Release();
            }
        }
        catch
        {
        }
    }

    private static async Task CloseAsync(Client client, int code, string reason)
    {
        try
        {
            await client.SendLock.WaitAsync();
            try
            {
                if (client.Socket.State == WebSocketState.Open)
                    await client.Socket.CloseOutputAsync((WebSocketCloseStatus)code, reason, CancellationToken.None);
            }
            finally
            {
                client.SendLock.Release();
            }
        }
        catch
        {
        }
    }
}
