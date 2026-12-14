using Server.Dtos;

namespace Server.Services;

public interface IVersionService
{
    Task<ServiceResult<List<VersionListItem>>> ListAsync(int userId, int documentId);
    Task<ServiceResult<VersionDetails>> GetAsync(int userId, int documentId, int versionId);
    Task<ServiceResult<VersionListItem>> CreateAsync(int userId, int documentId, string? label);
    Task<ServiceResult<DocumentDetails>> RestoreAsync(int userId, int documentId, int versionId);
}
