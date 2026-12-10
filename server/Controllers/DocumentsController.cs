using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Server.Dtos;
using Server.Services;

namespace Server.Controllers;

[ApiController]
[Authorize]
[Route("api/documents")]
public class DocumentsController : ControllerBase
{
    private const int CloseRoleChanged = 4001;
    private const int CloseAccessRevoked = 4403;
    private const int CloseDeleted = 4404;

    private readonly IDocumentService _documents;
    private readonly CollabHub _hub;

    public DocumentsController(IDocumentService documents, CollabHub hub)
    {
        _documents = documents;
        _hub = hub;
    }

    private int UserId => int.Parse(User.FindFirst("uid")!.Value);

    private ActionResult Fail(ResultStatus status, string? error)
    {
        if (status == ResultStatus.NotFound) return NotFound();
        if (status == ResultStatus.Forbidden)
            return StatusCode(StatusCodes.Status403Forbidden, error ?? "Недостаточно прав");
        return BadRequest(error ?? "Некорректный запрос");
    }

    private ActionResult<T> Respond<T>(ServiceResult<T> result)
    {
        if (result.Status == ResultStatus.Ok) return result.Value!;
        return Fail(result.Status, result.Error);
    }

    [HttpGet]
    public async Task<ActionResult<List<DocumentListItem>>> List([FromQuery] string? search)
    {
        return await _documents.GetAllAsync(UserId, search);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<DocumentDetails>> Get(int id)
    {
        return Respond(await _documents.GetAsync(UserId, id));
    }

    [HttpPost]
    public async Task<ActionResult<DocumentListItem>> Create(CreateDocumentRequest request)
    {
        var doc = await _documents.CreateAsync(UserId, request.Title);
        return CreatedAtAction(nameof(Get), new { id = doc.Id }, doc);
    }

    [HttpPut("{id:int}/title")]
    public async Task<ActionResult<DocumentListItem>> Rename(int id, RenameDocumentRequest request)
    {
        return Respond(await _documents.RenameAsync(UserId, id, request.Title));
    }

    [HttpPut("{id:int}/content")]
    public async Task<IActionResult> UpdateContent(int id, UpdateContentRequest request)
    {
        var result = await _documents.UpdateContentAsync(UserId, id, request.Content);
        if (result.Status != ResultStatus.Ok) return Fail(result.Status, result.Error);
        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var result = await _documents.DeleteAsync(UserId, id);
        if (result.Status != ResultStatus.Ok) return Fail(result.Status, result.Error);
        await _hub.CloseDocumentAsync(id, CloseDeleted, "Документ удалён");
        return NoContent();
    }

    [HttpGet("{id:int}/members")]
    public async Task<ActionResult<List<MemberDto>>> Members(int id)
    {
        return Respond(await _documents.GetMembersAsync(UserId, id));
    }

    [HttpPost("{id:int}/members")]
    public async Task<ActionResult<MemberDto>> AddMember(int id, AddMemberRequest request)
    {
        var result = await _documents.AddMemberAsync(UserId, id, request.Email, request.Role);
        if (result.Status == ResultStatus.Ok)
            await _hub.DisconnectUserAsync(id, result.Value!.UserId, CloseRoleChanged, "Роль изменена");
        return Respond(result);
    }

    [HttpPut("{id:int}/members/{memberUserId:int}")]
    public async Task<ActionResult<MemberDto>> UpdateMember(int id, int memberUserId, UpdateMemberRequest request)
    {
        var result = await _documents.UpdateMemberAsync(UserId, id, memberUserId, request.Role);
        if (result.Status == ResultStatus.Ok)
            await _hub.DisconnectUserAsync(id, memberUserId, CloseRoleChanged, "Роль изменена");
        return Respond(result);
    }

    [HttpDelete("{id:int}/members/{memberUserId:int}")]
    public async Task<IActionResult> RemoveMember(int id, int memberUserId)
    {
        var result = await _documents.RemoveMemberAsync(UserId, id, memberUserId);
        if (result.Status != ResultStatus.Ok) return Fail(result.Status, result.Error);
        await _hub.DisconnectUserAsync(id, memberUserId, CloseAccessRevoked, "Доступ закрыт");
        return NoContent();
    }
}
