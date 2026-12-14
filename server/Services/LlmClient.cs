using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;

namespace Server.Services;

public class LlmClient : ILlmClient
{
    private readonly HttpClient _http;
    private readonly AiOptions _options;

    public LlmClient(HttpClient http, IOptions<AiOptions> options)
    {
        _http = http;
        _options = options.Value;
    }

    public async Task<string> CompleteAsync(string system, string user, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(_options.ApiKey) || _options.ApiKey.StartsWith("ВСТАВЬ"))
            throw new AiNotConfiguredException();

        var provider = _options.Provider.Trim().ToLowerInvariant();
        return provider == "anthropic"
            ? await CallAnthropicAsync(system, user, ct)
            : await CallOpenAiCompatibleAsync(system, user, ct);
    }

    private async Task<string> CallOpenAiCompatibleAsync(string system, string user, CancellationToken ct)
    {
        var url = _options.BaseUrl.TrimEnd('/') + "/chat/completions";
        var payload = new
        {
            model = _options.Model,
            messages = new object[]
            {
                new { role = "system", content = system },
                new { role = "user", content = user }
            }
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, url)
        {
            Content = JsonContent.Create(payload)
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _options.ApiKey);

        var body = await SendAsync(request, ct);
        try
        {
            using var doc = JsonDocument.Parse(body);
            var text = doc.RootElement
                .GetProperty("choices")[0]
                .GetProperty("message")
                .GetProperty("content")
                .GetString();
            return text ?? "";
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException)
        {
            throw new AiRequestException("AI-сервис вернул ответ в неожиданном формате");
        }
    }

    private async Task<string> CallAnthropicAsync(string system, string user, CancellationToken ct)
    {
        var payload = new
        {
            model = _options.Model,
            max_tokens = _options.MaxTokens,
            system,
            messages = new[] { new { role = "user", content = user } }
        };

        using var request = new HttpRequestMessage(HttpMethod.Post, "https://api.anthropic.com/v1/messages")
        {
            Content = JsonContent.Create(payload)
        };
        request.Headers.Add("x-api-key", _options.ApiKey);
        request.Headers.Add("anthropic-version", "2023-06-01");

        var body = await SendAsync(request, ct);
        try
        {
            using var doc = JsonDocument.Parse(body);
            var builder = new StringBuilder();
            foreach (var block in doc.RootElement.GetProperty("content").EnumerateArray())
            {
                if (block.TryGetProperty("type", out var type) && type.GetString() == "text")
                    builder.Append(block.GetProperty("text").GetString());
            }
            return builder.ToString();
        }
        catch (Exception ex) when (ex is JsonException or KeyNotFoundException or InvalidOperationException)
        {
            throw new AiRequestException("AI-сервис вернул ответ в неожиданном формате");
        }
    }

    private async Task<string> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        using var response = await _http.SendAsync(request, ct);
        var body = await response.Content.ReadAsStringAsync(ct);
        if (response.IsSuccessStatusCode) return body;
        throw new AiRequestException(Describe((int)response.StatusCode, body));
    }

    private static string Describe(int status, string body)
    {
        string? detail = null;
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (doc.RootElement.TryGetProperty("error", out var error))
            {
                detail = error.ValueKind == JsonValueKind.String
                    ? error.GetString()
                    : error.TryGetProperty("message", out var message) ? message.GetString() : null;
            }
        }
        catch (JsonException)
        {
        }

        if (string.IsNullOrWhiteSpace(detail))
            detail = body.Length > 200 ? body[..200] : body;

        return $"AI-сервис вернул ошибку {status}: {detail}";
    }
}
