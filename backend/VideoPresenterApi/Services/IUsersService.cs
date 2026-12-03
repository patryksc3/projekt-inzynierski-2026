using VideoPresenterApi.Contracts;
using VideoPresenterApi.Models;

namespace VideoPresenterApi.Services;

public interface IUsersService
{
    Task<List<UserResponse>> GetAllAsync(CancellationToken ct);

    Task<UserResponse?> GetAsync(Guid id, CancellationToken ct);

    /// <summary>Tworzy użytkownika z losowym hasłem tymczasowym. Invalid: błędne uprawnienia, Conflict: login zajęty.</summary>
    Task<ServiceResult<CreatedUserResponse>> CreateAsync(string login, IEnumerable<Permission>? permissions, CancellationToken ct);

    Task<ServiceResult<UserResponse>> SetPermissionsAsync(Guid id, IEnumerable<Permission> permissions, CancellationToken ct);

    /// <summary>Zwraca nowe hasło tymczasowe. Invalid dla konta root.</summary>
    Task<ServiceResult<string>> ResetPasswordAsync(Guid id, CancellationToken ct);

    /// <summary>Invalid dla konta root, Conflict gdy użytkownik dodał media.</summary>
    Task<ServiceResult<bool>> DeleteAsync(Guid id, CancellationToken ct);
}