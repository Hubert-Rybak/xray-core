# Xray for .NET

Explore a C# application from an entry point down to individual decisions and calls. This .NET 10 tool includes Xray Core, the offline viewer and the C# provider for **Linux x86-64** with Bash and glibc. It also runs on Ubuntu under WSL2.

Run `xray map` in a repository and open `xray.html`. No need to restore, build or execute the application.

```bash
xray providers
xray map ./app report.html
xray map ./app changes.html ./base
```

Reports contain source excerpts from both revisions. Share them only with people allowed to read the code.

[CLI guide](https://github.com/Hubert-Rybak/xray-core) · [C# analysis](https://github.com/Hubert-Rybak/xray-csharp)
