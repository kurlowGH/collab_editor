using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.Dtos;
using Server.Models;

namespace Server.Services;

public class AiService : IAiService
{
    private const int MaxTextLength = 12000;
    private const int MaxContextLength = 6000;
    private const int MaxSummaryLength = 30000;

    private const string BaseSystem =
        "Ты встроенный помощник текстового редактора. Отвечай только итоговым текстом, без вступлений, " +
        "пояснений, комментариев и markdown-разметки. Абзацы разделяй пустой строкой. " +
        "Язык ответа совпадает с языком исходного текста, если не указано иное.";

    private readonly IDocumentService _documents;
    private readonly ILlmClient _llm;
    private readonly AppDbContext _db;

    public AiService(IDocumentService documents, ILlmClient llm, AppDbContext db)
    {
        _documents = documents;
        _llm = llm;
        _db = db;
    }

    public async Task<ServiceResult<TransformResponse>> TransformAsync(
        int userId,
        TransformRequest request,
        CancellationToken ct)
    {
        var role = await _documents.GetRoleAsync(userId, request.DocumentId);
        if (role == null) return ServiceResult<TransformResponse>.NotFound();
        if (role < DocumentRole.Editor)
            return ServiceResult<TransformResponse>.Forbidden("Наблюдатель не может использовать AI-действия");

        var text = (request.Text ?? "").Trim();
        if (text.Length > MaxTextLength)
            return ServiceResult<TransformResponse>.Invalid("Фрагмент слишком большой, максимум 12000 символов");

        var context = request.Context ?? "";
        if (context.Length > MaxContextLength) context = context[^MaxContextLength..];

        var prompt = BuildPrompt(request, text, context.Trim());
        if (prompt.Error != null) return ServiceResult<TransformResponse>.Invalid(prompt.Error);

        var answer = await AskAsync(prompt.System, prompt.User, ct);
        if (answer.Status != ResultStatus.Ok) return ServiceResult<TransformResponse>.FromFailure(answer);

        var cleaned = Clean(answer.Value!);
        if (cleaned.Length == 0) return ServiceResult<TransformResponse>.Failed("AI вернул пустой ответ");
        return ServiceResult<TransformResponse>.Ok(new TransformResponse(cleaned));
    }

    public async Task<ServiceResult<SummaryResponse>> SummarizeAsync(int userId, int documentId, CancellationToken ct)
    {
        var role = await _documents.GetRoleAsync(userId, documentId);
        if (role == null) return ServiceResult<SummaryResponse>.NotFound();

        var html = await _db.Documents.Where(d => d.Id == documentId).Select(d => d.Content).FirstAsync(ct);
        var text = HtmlToText(html);
        if (text.Length < 40)
            return ServiceResult<SummaryResponse>.Invalid("В документе слишком мало текста для саммари");
        if (text.Length > MaxSummaryLength) text = text[..MaxSummaryLength];

        const string system =
            "Ты помощник, который составляет краткое содержание документов. " +
            "Отвечай строго в формате JSON без markdown и без пояснений: " +
            "{\"summary\": \"...\", \"keyPoints\": [\"...\", \"...\"]}. " +
            "В summary напиши от двух до четырёх предложений. " +
            "В keyPoints дай от трёх до семи коротких ключевых мыслей. " +
            "Язык ответа совпадает с языком документа.";

        var answer = await AskAsync(system, text, ct);
        if (answer.Status != ResultStatus.Ok) return ServiceResult<SummaryResponse>.FromFailure(answer);

        return ServiceResult<SummaryResponse>.Ok(ParseSummary(answer.Value!));
    }

    private async Task<ServiceResult<string>> AskAsync(string system, string user, CancellationToken ct)
    {
        try
        {
            var result = await _llm.CompleteAsync(system, user, ct);
            return ServiceResult<string>.Ok(result);
        }
        catch (AiNotConfiguredException)
        {
            return ServiceResult<string>.Unavailable("AI не настроен: добавь ключ в server/appsettings.Local.json");
        }
        catch (AiRequestException ex)
        {
            return ServiceResult<string>.Failed(ex.Message);
        }
        catch (HttpRequestException)
        {
            return ServiceResult<string>.Failed("Не удалось связаться с AI-сервисом");
        }
        catch (TaskCanceledException) when (!ct.IsCancellationRequested)
        {
            return ServiceResult<string>.Failed("AI-сервис не ответил вовремя");
        }
    }

    private static (string System, string User, string? Error) BuildPrompt(
        TransformRequest request,
        string text,
        string context)
    {
        var action = request.Action.Trim().ToLowerInvariant();
        var instruction = (request.Instruction ?? "").Trim();
        var language = string.IsNullOrWhiteSpace(request.Language) ? "английский" : request.Language.Trim();
        var tone = string.IsNullOrWhiteSpace(request.Tone) ? "деловой" : request.Tone.Trim();

        switch (action)
        {
            case "continue":
            {
                var source = text.Length > 0 ? text : context;
                if (source.Length == 0) return ("", "", "Нет текста, который нужно продолжить");
                return (
                    BaseSystem + " Задача: продолжить текст в том же стиле, тоне и от того же лица. " +
                    "Напиши от одного до трёх абзацев продолжения. Исходный текст не повторяй.",
                    source,
                    null);
            }
            case "shorten":
                if (text.Length == 0) return ("", "", "Выдели текст, который нужно сократить");
                return (
                    BaseSystem + " Задача: сократить текст примерно вдвое, сохранив смысл и ключевые факты.",
                    text,
                    null);
            case "translate":
                if (text.Length == 0) return ("", "", "Выдели текст, который нужно перевести");
                return (
                    BaseSystem + $" Задача: перевести текст на язык: {language}. " +
                    "Сохрани смысл, стиль и разбивку на абзацы. Ответ должен быть на указанном языке.",
                    text,
                    null);
            case "tone":
                if (text.Length == 0) return ("", "", "Выдели текст, у которого нужно изменить тон");
                return (
                    BaseSystem + $" Задача: переписать текст в тоне: {tone}. Смысл и факты не меняй.",
                    text,
                    null);
            case "fix":
                if (text.Length == 0) return ("", "", "Выдели текст, который нужно исправить");
                return (
                    BaseSystem + " Задача: исправить орфографические, грамматические, пунктуационные и " +
                    "стилистические ошибки. Смысл, структуру и авторский стиль без необходимости не меняй.",
                    text,
                    null);
            case "rewrite":
                if (text.Length == 0) return ("", "", "Выдели текст, который нужно переписать");
                if (instruction.Length == 0) return ("", "", "Напиши, как именно переписать текст");
                return (
                    BaseSystem + $" Задача: переписать текст по инструкции пользователя: {instruction}",
                    text,
                    null);
            case "generate":
            {
                if (instruction.Length == 0) return ("", "", "Напиши, какой текст нужно сгенерировать");
                var user = $"Запрос: {instruction}";
                if (context.Length > 0) user += $"\n\nКонтекст документа:\n{context}";
                return (
                    BaseSystem + " Задача: написать текст по запросу пользователя. " +
                    "Если дан контекст документа, учитывай его тему и стиль, но не повторяй его.",
                    user,
                    null);
            }
            default:
                return ("", "", "Неизвестное действие");
        }
    }

    private static string Clean(string value)
    {
        var result = value.Trim();
        if (result.StartsWith("```"))
        {
            var firstBreak = result.IndexOf('\n');
            if (firstBreak >= 0) result = result[(firstBreak + 1)..];
            if (result.EndsWith("```")) result = result[..^3];
        }
        return result.Trim();
    }

    private static SummaryResponse ParseSummary(string raw)
    {
        var json = Clean(raw);
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            var summary = root.TryGetProperty("summary", out var s) ? s.GetString() ?? "" : "";
            var points = new List<string>();
            if (root.TryGetProperty("keyPoints", out var k) && k.ValueKind == JsonValueKind.Array)
            {
                foreach (var item in k.EnumerateArray())
                {
                    var point = item.GetString();
                    if (!string.IsNullOrWhiteSpace(point)) points.Add(point.Trim());
                }
            }
            if (summary.Length > 0 || points.Count > 0)
                return new SummaryResponse(summary.Trim(), points);
        }
        catch (JsonException)
        {
        }
        return new SummaryResponse(json, new List<string>());
    }

    private static string HtmlToText(string html)
    {
        if (string.IsNullOrWhiteSpace(html)) return "";
        var text = Regex.Replace(html, @"</(p|h[1-6]|li|tr|blockquote)>", "\n", RegexOptions.IgnoreCase);
        text = Regex.Replace(text, @"<br\s*/?>", "\n", RegexOptions.IgnoreCase);
        text = Regex.Replace(text, @"</t[dh]>", " ", RegexOptions.IgnoreCase);
        text = Regex.Replace(text, "<[^>]+>", "");
        text = WebUtility.HtmlDecode(text);
        text = Regex.Replace(text, @"[ \t]+", " ");
        text = Regex.Replace(text, @"\n\s*\n+", "\n\n");
        return text.Trim();
    }
}
