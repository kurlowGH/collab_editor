using Microsoft.AspNetCore.Mvc;
using Server.Dtos;
using Server.Services;

namespace Server.Controllers;

[Route("api/documents/{documentId:int}/versions")]
public class VersionsController : ApiControllerBase
{
    private const int CloseRestored = 4002;

    private readonly IVersionService _versions;
    private readonly CollabHub _hub;

    public VersionsController(IVersionService versions, CollabHub hub)
    {
        _versions = versions;
        _hub = hub;
    }

    [HttpGet]
    public async Task<ActionResult<List<VersionListItem>>> List(int documentId)
    {
        return Respond(await _versions.ListAsync(UserId, documentId));
    }

    [HttpGet("{versionId:int}")]
    public async Task<ActionResult<VersionDetails>> Get(int documentId, int versionId)
    {
        return Respond(await _versions.GetAsync(UserId, documentId, versionId));
    }

    [HttpPost]
    public async Task<ActionResult<VersionListItem>> Create(int documentId, CreateVersionRequest request)
    {
        return Respond(await _versions.CreateAsync(UserId, documentId, request.Label));
    }

    [HttpPost("{versionId:int}/restore")]
    public async Task<ActionResult<DocumentDetails>> Restore(int documentId, int versionId)
    {
        var userId = UserId;
        var result = await _hub.ResetDocumentAsync(
            documentId,
            () => _versions.RestoreAsync(userId, documentId, versionId),
            r => r.Status == ResultStatus.Ok,
            CloseRestored,
            "Версия восстановлена");
        return Respond(result);
    }
}
