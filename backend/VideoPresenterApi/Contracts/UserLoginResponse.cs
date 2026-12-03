using System.Text.Json.Serialization;

namespace VideoPresenterApi.Contracts;

public sealed record UserLoginResponse(
    [property: JsonPropertyName("access_token")] string AccessToken,
    [property: JsonPropertyName("token_type")] string TokenType,
    [property: JsonPropertyName("expires_at")] DateTimeOffset ExpiresAt,
    [property: JsonPropertyName("temporary_password")] bool TemporaryPassword);