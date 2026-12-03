using System.ComponentModel.DataAnnotations;

namespace VideoPresenterApi.Contracts;

public sealed record ChangePasswordRequest(
    [Required]
    string OldPassword,
    [Required]
    [StringLength(256, MinimumLength = 12)]
    string NewPassword);