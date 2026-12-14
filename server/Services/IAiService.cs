using Server.Dtos;

namespace Server.Services;

public interface IAiService
{
    Task<ServiceResult<TransformResponse>> TransformAsync(int userId, TransformRequest request, CancellationToken ct);
    Task<ServiceResult<SummaryResponse>> SummarizeAsync(int userId, int documentId, CancellationToken ct);
}
