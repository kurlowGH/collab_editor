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
    private readonly IDocumentService _documents;

    public DocumentsController(IDocumentService documents)
    {
        _documents = documents;
    }

    private int UserId => int.Parse(User.FindFirst("uid")!.Value);

    [HttpGet]
    public async Task<ActionResult<List<DocumentListItem>>> List([FromQuery] string? search)
    {
        return await _documents.GetAllAsync(UserId, search);
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<DocumentDetails>> Get(int id)
    {
        var doc = await _documents.GetAsync(UserId, id);
        if (doc == null) return NotFound();
        return doc;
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
        var doc = await _documents.RenameAsync(UserId, id, request.Title);
        if (doc == null) return NotFound();
        return doc;
    }

    [HttpPut("{id:int}/content")]
    public async Task<IActionResult> UpdateContent(int id, UpdateContentRequest request)
    {
        var updated = await _documents.UpdateContentAsync(UserId, id, request.Content);
        if (!updated) return NotFound();
        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        var deleted = await _documents.DeleteAsync(UserId, id);
        if (!deleted) return NotFound();
        return NoContent();
    }
}
