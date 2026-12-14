namespace Server.Services;

public class AiOptions
{
    public string Provider { get; set; } = "openai";
    public string BaseUrl { get; set; } = "https://api.openai.com/v1";
    public string ApiKey { get; set; } = "";
    public string Model { get; set; } = "gpt-4o-mini";
    public int MaxTokens { get; set; } = 1500;
}

public class AiNotConfiguredException : Exception
{
    public AiNotConfiguredException() : base("AI не настроен") { }
}

public class AiRequestException : Exception
{
    public AiRequestException(string message) : base(message) { }
}
