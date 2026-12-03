namespace VideoPresenterApi.Models;

public enum Permission
{
    /// <summary>Wyświetlanie mediów (wymagane do zarządzania mediami i playlistami).</summary>
    MediaView,
    /// <summary>Dodawanie i usuwanie mediów.</summary>
    MediaManage,
    /// <summary>Zarządzanie playlistami i harmonogramami.</summary>
    PlaylistsManage,
    /// <summary>Wyświetlanie urządzeń.</summary>
    DevicesView,
    /// <summary>Dodawanie i usuwanie urządzeń.</summary>
    DevicesManage
}

public static class PermissionRules
{
    /// <summary>Uprawnienia, które muszą być nadane razem z danym uprawnieniem.</summary>
    public static IReadOnlyCollection<Permission> Requires(Permission permission) => permission switch
    {
        Permission.MediaManage or Permission.PlaylistsManage => [Permission.MediaView],
        Permission.DevicesManage => [Permission.DevicesView],
        _ => []
    };
}