using Microsoft.AspNetCore.Mvc;
using Server.Dtos;
using Server.Services;

namespace Server.Controllers;

[Route("api/ai")]
public class AiController : ApiControllerBase
{
    private readonly IAiService _ai;

    public AiController(IAiService ai)
    {
        _ai = ai;
    }

    [HttpPost("transform")]
    public async Task<ActionResult<TransformResponse>> Transform(TransformRequest request, CancellationToken ct)
    {
        return Respond(await _ai.TransformAsync(UserId, request, ct));
    }

    [HttpPost("summary")]
    public async Task<ActionResult<SummaryResponse>> Summary(SummaryRequest request, CancellationToken ct)
    {
        return Respond(await _ai.SummarizeAsync(UserId, request.DocumentId, ct));
    }
}
