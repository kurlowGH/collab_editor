namespace Server.Services;

public enum ResultStatus
{
    Ok,
    NotFound,
    Forbidden,
    Invalid
}

public class ServiceResult<T>
{
    public ResultStatus Status { get; private init; }
    public T? Value { get; private init; }
    public string? Error { get; private init; }

    public static ServiceResult<T> Ok(T value) => new() { Status = ResultStatus.Ok, Value = value };

    public static ServiceResult<T> NotFound() => new() { Status = ResultStatus.NotFound };

    public static ServiceResult<T> Forbidden(string? error = null) =>
        new() { Status = ResultStatus.Forbidden, Error = error };

    public static ServiceResult<T> Invalid(string error) =>
        new() { Status = ResultStatus.Invalid, Error = error };
}
