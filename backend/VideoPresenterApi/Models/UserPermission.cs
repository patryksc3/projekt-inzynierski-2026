namespace VideoPresenterApi.Models;

public class UserPermission
{
    public Guid UserId { get; set; }

    public Permission Permission { get; set; }
}