using System.ComponentModel.DataAnnotations;
using VideoPresenterApi.Models;

namespace VideoPresenterApi.Contracts;

public sealed record CreateUserRequest(
    [Required]
    [StringLength(128, MinimumLength = 3)]
    string Login,
    List<Permission>? Permissions);

public sealed record SetPermissionsRequest([Required] List<Permission> Permissions);

public sealed record UserResponse(Guid Id, string Login, bool IsRoot, bool TemporaryPassword, List<string> Permissions);

public sealed record CreatedUserResponse(UserResponse User, string TemporaryPassword);

public sealed record ResetPasswordResponse(string TemporaryPassword);