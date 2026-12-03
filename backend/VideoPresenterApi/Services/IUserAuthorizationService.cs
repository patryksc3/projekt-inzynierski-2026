using VideoPresenterApi.Models;

namespace VideoPresenterApi.Services;

public interface IUserAuthorizationService
{
    Task<bool> HasAnyUsersAsync(CancellationToken cancellationToken = default);

    Task<User?> RegisterFirstUserAsync(
        string login,
        string password,
        CancellationToken cancellationToken = default);

    /// <summary>False, gdy użytkownik nie istnieje lub stare hasło jest błędne.</summary>
    Task<bool> ChangePasswordAsync(Guid userId, string oldPassword, string newPassword, CancellationToken cancellationToken = default);

    Task<User?> AuthenticateAsync(
        string login,
        string password,
        CancellationToken cancellationToken = default);
}
