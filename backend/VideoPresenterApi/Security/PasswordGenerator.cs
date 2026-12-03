using System.Security.Cryptography;

namespace VideoPresenterApi.Security;

public static class PasswordGenerator
{
    private const string Lower = "abcdefghijkmnopqrstuvwxyz";
    private const string Upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    private const string Digits = "23456789";
    private const string Special = "!@#$%^&*-_+=?";
    private const string All = Lower + Upper + Digits + Special;

    public static string Generate(int length = 16)
    {
        var chars = new List<char>(length)
        {
            Pick(Lower), Pick(Upper), Pick(Digits), Pick(Special)
        };
        while (chars.Count < length)
        {
            chars.Add(Pick(All));
        }

        RandomNumberGenerator.Shuffle(System.Runtime.InteropServices.CollectionsMarshal.AsSpan(chars));
        return new string(chars.ToArray());
    }

    private static char Pick(string set) => set[RandomNumberGenerator.GetInt32(set.Length)];
}