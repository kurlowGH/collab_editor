namespace Server.Services;

public interface ILlmClient
{
    Task<string> CompleteAsync(string system, string user, CancellationToken ct);
}
