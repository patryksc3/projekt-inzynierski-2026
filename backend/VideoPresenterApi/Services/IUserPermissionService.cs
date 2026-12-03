using VideoPresenterApi.Models;

namespace VideoPresenterApi.Services;

public interface IUserPermissionService
{
    /// <summary>Czy użytkownik ma wszystkie wskazane uprawnienia (root ma zawsze). Odczyt z bazy przy każdym wywołaniu.</summary>
    Task<bool> HasAllAsync(Guid userId, IReadOnlyCollection<Permission> permissions, CancellationToken ct = default);

    Task<bool> IsRootAsync(Guid userId, CancellationToken ct = default);

    /// <summary>Efektywne uprawnienia (dla root: wszystkie).</summary>
    Task<List<Permission>?> GetEffectiveAsync(Guid userId, CancellationToken ct = default);
}