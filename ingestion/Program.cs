using System.Net;
using System.Security.Cryptography;
using System.Text.Json;

if (args.Length != 2)
{
    Console.Error.WriteLine("Usage: Ingestion <catalog.json> <snapshot-directory>");
    return 2;
}

var allowedHosts = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
{
    "leginfo.legislature.ca.gov", "selfhelp.courts.ca.gov", "www.indiacode.nic.in"
};
using var catalog = JsonDocument.Parse(await File.ReadAllTextAsync(args[0]));
using var client = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false })
{
    Timeout = TimeSpan.FromSeconds(25)
};
client.MaxResponseContentBufferSize = 10 * 1024 * 1024;
Directory.CreateDirectory(args[1]);
var failures = 0;
foreach (var entry in catalog.RootElement.EnumerateArray())
{
    var id = entry.GetProperty("id").GetString() ?? "";
    var address = entry.GetProperty("url").GetString();
    if (id.Length == 0 || id.Any(character => !char.IsAsciiLetterOrDigit(character) && character != '-')
        || !Uri.TryCreate(address, UriKind.Absolute, out var url)
        || url.Scheme != Uri.UriSchemeHttps || !url.IsDefaultPort || !allowedHosts.Contains(url.Host))
    {
        failures++;
        Console.Error.WriteLine("Skipped an invalid catalog entry.");
        continue;
    }

    try
    {
        using var response = await client.GetAsync(url);
        if (response.StatusCode != HttpStatusCode.OK)
        {
            throw new HttpRequestException("Official source returned an unexpected status.");
        }
        var bytes = await response.Content.ReadAsByteArrayAsync();
        var hash = Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();
        var snapshot = Path.Combine(args[1], $"{id}-{hash}.snapshot");
        if (!File.Exists(snapshot))
        {
            await File.WriteAllBytesAsync(snapshot, bytes);
            Console.WriteLine($"Staged {id} {hash}");
        }
    }
    catch (Exception failure) when (failure is HttpRequestException or TaskCanceledException or IOException)
    {
        failures++;
        Console.Error.WriteLine($"Could not stage {id}.");
    }
}

return failures == 0 ? 0 : 1;
