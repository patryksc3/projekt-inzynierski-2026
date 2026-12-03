namespace VideoPresenterApi.Models;

public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();

    public string Login { get; set; } = string.Empty;

    public string PasswordHash { get; set; } = string.Empty;

    public bool IsRoot { get; set; }

    /// <summary>True, gdy hasło wygenerował system (nowe konto / reset) i użytkownik nie zmienił go jeszcze.</summary>
    public bool TemporaryPassword { get; set; }
}