using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Server.Services;

namespace Server.Controllers;

[ApiController]
[Authorize]
public abstract class ApiControllerBase : ControllerBase
{
    protected int UserId => int.Parse(User.FindFirst("uid")!.Value);

    protected ActionResult Fail(ResultStatus status, string? error)
    {
        switch (status)
        {
            case ResultStatus.NotFound:
                return NotFound();
            case ResultStatus.Forbidden:
                return StatusCode(StatusCodes.Status403Forbidden, error ?? "Недостаточно прав");
            case ResultStatus.Unavailable:
                return StatusCode(StatusCodes.Status503ServiceUnavailable, error ?? "Сервис недоступен");
            case ResultStatus.Failed:
                return StatusCode(StatusCodes.Status502BadGateway, error ?? "Ошибка внешнего сервиса");
            default:
                return BadRequest(error ?? "Некорректный запрос");
        }
    }

    protected ActionResult<T> Respond<T>(ServiceResult<T> result)
    {
        if (result.Status == ResultStatus.Ok) return result.Value!;
        return Fail(result.Status, result.Error);
    }
}
